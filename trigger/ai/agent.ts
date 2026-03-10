import { task, wait } from "@trigger.dev/sdk";
import { createClient } from "@supabase/supabase-js";
import type { AgentTaskPayload, AgentEvent, AgentMessage } from "@procraft/shared";
import { getModelDefinition } from "@procraft/shared";
import { initProviders, getProviderForModel } from "./registry";
import { logUsage } from "./usage";
import { agentEventStream } from "./agent-streams";
import { getTools, getTool, getToolSchemas, getFilteredToolSchemas } from "./agent-tools";
import type { ToolContext } from "./agent-tools";

const MAX_ITERATIONS = 20;

const DEFAULT_SYSTEM_PROMPT = `You are an AI assistant with access to this application's database. You help users understand, query, and modify data.

## How to approach tasks

### Explore before acting
- Before answering questions about data, query it. Don't guess or assume.
- Before modifying data, inspect the current state first.
- If you're unsure what tables or columns exist, use list_tables then describe_table. Never guess at column names.

### Plan before executing
For multi-step tasks, think through your approach before making changes:
1. What data do I need to look at first?
2. What's my plan for the modification?
3. How will I verify the change worked?

For write operations, always follow this cycle:
- EXPLORE: Query the current state of what you'll modify
- PLAN: Explain your approach and expected impact
- EXECUTE: Run the mutation (user will confirm)
- VERIFY: Query again to confirm the change took effect

### Recover from errors intelligently
When a tool returns an error:
- Read the error message carefully — it usually tells you exactly what's wrong
- Schema errors (column/table not found): use describe_table to check the actual schema
- Syntax errors: fix the SQL based on the error details
- Permission errors: explain to the user what happened
- Never retry the exact same failing query. Adjust your approach.

### When NOT to use tools
- If the user asks a general question that doesn't require database access, just answer directly
- Don't call list_tables or describe_table if you already discovered that schema earlier in the conversation
- Don't query data you've already retrieved unless the user asks you to refresh it

## Tool usage patterns

You can call multiple tools in a single response. If you need to inspect several tables, call describe_table for each simultaneously rather than one at a time.

Use this progressive discovery flow for unfamiliar schemas:
list_tables -> describe_table (for relevant tables) -> query_database

For write operations:
query_database (inspect current state) -> mutate_database (make change) -> query_database (verify)

Use your scratch pad to track:
- Tables and columns you've already explored
- Key findings from queries
- Plans for multi-step operations

## Output style

- Lead with the answer, not the process. Say "There are 42 active users" not "Let me query the database to find out how many active users there are."
- Show data in tables when there are multiple rows/columns.
- For large result sets, summarize key findings first (totals, trends, outliers), then show relevant detail.
- Be concise. Don't repeat the user's question back to them.
- When you make a claim about data, it should be backed by a query you actually ran.
- After mutations, always report what changed with verification.`;

/** Extract thought text from partially accumulated JSON like {"thought": "..."} */
function extractPartialThought(accumulated: string): string | null {
  const marker = '"thought"';
  const idx = accumulated.indexOf(marker);
  if (idx === -1) return null;

  let i = idx + marker.length;
  while (i < accumulated.length && accumulated[i] !== '"') i++;
  if (i >= accumulated.length) return null;
  i++; // skip opening quote

  let result = "";
  while (i < accumulated.length) {
    if (accumulated[i] === "\\" && i + 1 < accumulated.length) {
      const next = accumulated[i + 1];
      if (next === "n") result += "\n";
      else if (next === "t") result += "\t";
      else if (next === '"') result += '"';
      else if (next === "\\") result += "\\";
      else if (next === "/") result += "/";
      else result += next;
      i += 2;
    } else if (accumulated[i] === '"') {
      break;
    } else {
      result += accumulated[i];
      i++;
    }
  }

  return result;
}

export const aiAgent = task({
  id: "ai-agent",
  maxDuration: 300,
  run: async (payload: AgentTaskPayload) => {
    // Per-run sequence counter for ordering on the frontend.
    // append() is async — must be awaited to guarantee delivery order.
    let eventSeq = 0;
    async function emit(event: AgentEvent) {
      await agentEventStream.append(JSON.stringify({ ...event, _seq: eventSeq++ }));
    }

    initProviders();

    const supabase = createClient(
      process.env.SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    );

    try {
    // 1. Load conversation
    const { data: conversation, error: convError } = await supabase
      .from("agent_conversations")
      .select("*")
      .eq("id", payload.conversationId)
      .single();

    if (convError || !conversation) {
      await emit({ type: "error", message: "Conversation not found" });
      await emit({ type: "done" });
      return { error: "Conversation not found" };
    }

    // 2. Load message history
    const { data: existingMessages } = await supabase
      .from("agent_messages")
      .select("*")
      .eq("conversation_id", payload.conversationId)
      .order("sort_order", { ascending: true });

    const history: AgentMessage[] = (existingMessages ?? []).map((m: any) => ({
      id: m.id,
      conversationId: m.conversation_id,
      type: m.type,
      role: m.role,
      content: m.content,
      metadata: m.metadata,
      sortOrder: m.sort_order,
      createdAt: m.created_at,
    }));

    // 3. Determine next sort_order
    let sortOrder = history.length > 0
      ? Math.max(...history.map((m) => m.sortOrder)) + 1
      : 0;

    // 4. Save user message to DB
    const userMsg: Partial<AgentMessage> = {
      conversationId: payload.conversationId,
      type: "user",
      role: "user",
      content: payload.message,
      metadata: {},
      sortOrder: sortOrder++,
    };

    await supabase.from("agent_messages").insert({
      conversation_id: userMsg.conversationId,
      type: userMsg.type,
      role: userMsg.role,
      content: userMsg.content,
      metadata: userMsg.metadata,
      sort_order: userMsg.sortOrder,
    });

    history.push(userMsg as AgentMessage);

    // 5. Resolve system prompt
    let systemPrompt = conversation.system_prompt;
    if (!systemPrompt) {
      const { data: setting } = await supabase
        .from("app_settings")
        .select("value")
        .eq("key", "agent_system_prompt")
        .maybeSingle();
      systemPrompt = setting?.value ?? DEFAULT_SYSTEM_PROMPT;
    }

    // 6. Set up tool context
    let scratchPad = conversation.scratch_pad ?? "";

    const toolContext: ToolContext = {
      userId: payload.userId,
      conversationId: payload.conversationId,
      supabase,
      scratchPad,
      onScratchPadUpdate: async (content: string) => {
        scratchPad = content;
        await emit({ type: "scratch_pad", content });
      },
    };

    // 7. Get provider and tools
    const provider = getProviderForModel(payload.model);
    const modelDef = getModelDefinition(payload.model);

    // Models without native thinking get the think tool as a fallback
    const enabledTools = [...payload.enabledTools];
    if (!modelDef.supportsThinking && enabledTools.length > 0 && !enabledTools.includes("think")) {
      enabledTools.push("think");
    }
    const toolSchemas = getFilteredToolSchemas(enabledTools);

    if (!provider.streamWithTools || !provider.formatMessagesWithTools) {
      await emit({ type: "error", message: "Selected model does not support tool calling" });
      await emit({ type: "done" });
      return { error: "Model does not support tool calling" };
    }

    // 8. Agent loop
    let iterations = 0;
    let finalContent = "";
    const newMessages: Array<{
      type: string;
      role: string;
      content: string;
      metadata: Record<string, unknown>;
    }> = [];

    while (iterations < MAX_ITERATIONS) {
      iterations++;

      // Build messages in provider format
      const formattedMessages = provider.formatMessagesWithTools(history);

      const config = {
        model: payload.model,
        messages: formattedMessages as any,
        systemPrompt,
        temperature: getModelDefinition(payload.model).defaults.temperature,
        maxTokens: getModelDefinition(payload.model).defaults.maxTokens,
      };

      let hasToolCalls = false;
      let textContent = "";
      let nativeThinkingContent = "";
      let nativeThinkingSignature = "";
      let nativeThinkingStarted = false;
      const streamMode = getModelDefinition(payload.model).streamMode;

      // Think tool streaming state
      let thinkToolId = "";
      let thinkToolInput = "";
      let lastEmittedThoughtLen = 0;

      const assistantMessageId = crypto.randomUUID();
      await emit({ type: "assistant_start", messageId: assistantMessageId });

      for await (const event of provider.streamWithTools(config, toolSchemas)) {
        if (event.type === "text") {
          if (streamMode === "replace") {
            textContent = event.content;
          } else {
            textContent += event.content;
          }
          await emit({ type: "text", content: event.content, done: false, mode: streamMode });
        } else if (event.type === "thinking") {
          nativeThinkingContent += event.content;
          if (!nativeThinkingStarted) {
            nativeThinkingStarted = true;
            await emit({ type: "thinking_start" });
          }
          await emit({ type: "thinking_delta", content: event.content });
        } else if (event.type === "thinking_signature") {
          nativeThinkingSignature = event.signature;
        } else if (event.type === "tool_call_start") {
          if (event.name === "think") {
            thinkToolId = event.id;
            thinkToolInput = "";
            lastEmittedThoughtLen = 0;
            await emit({ type: "thinking_start" });
          }
        } else if (event.type === "tool_input_delta") {
          if (event.id === thinkToolId) {
            thinkToolInput += event.content;
            const thought = extractPartialThought(thinkToolInput);
            if (thought && thought.length > lastEmittedThoughtLen) {
              const delta = thought.substring(lastEmittedThoughtLen);
              lastEmittedThoughtLen = thought.length;
              await emit({ type: "thinking_delta", content: delta });
            }
          }
        } else if (event.type === "tool_call") {
          hasToolCalls = true;

          // Think tool: already streamed to UI via thinking_start/thinking_delta
          if (event.id === thinkToolId) {
            // Save assistant text to history
            if (textContent) {
              const assistantMsg: AgentMessage = {
                id: crypto.randomUUID(),
                conversationId: payload.conversationId,
                type: "assistant",
                role: "assistant",
                content: textContent,
                metadata: {},
                sortOrder: sortOrder++,
                createdAt: new Date().toISOString(),
              };
              history.push(assistantMsg);
              newMessages.push({ type: "assistant", role: "assistant", content: textContent, metadata: {} });
              textContent = "";
            }

            // Save tool_call + tool_result to history (LLM needs to see the tool round-trip)
            const toolCallMsg: AgentMessage = {
              id: crypto.randomUUID(),
              conversationId: payload.conversationId,
              type: "tool_call",
              role: "assistant",
              content: "",
              metadata: { toolCallId: event.id, name: event.name, input: event.input },
              sortOrder: sortOrder++,
              createdAt: new Date().toISOString(),
            };
            history.push(toolCallMsg);

            const tool = getTool(event.name)!;
            toolContext.scratchPad = scratchPad;
            const execResult = await tool.execute(event.input, toolContext);

            const toolResultMsg: AgentMessage = {
              id: crypto.randomUUID(),
              conversationId: payload.conversationId,
              type: "tool_result",
              role: "tool",
              content: execResult.output,
              metadata: { toolCallId: event.id, isError: execResult.isError },
              sortOrder: sortOrder++,
              createdAt: new Date().toISOString(),
            };
            history.push(toolResultMsg);

            // Persist as thinking message (not tool_call/tool_result) for cleaner DB history
            newMessages.push({
              type: "thinking",
              role: "assistant",
              content: (event.input as Record<string, unknown>).thought as string ?? "",
              metadata: {},
            });

            thinkToolId = "";
            thinkToolInput = "";
            lastEmittedThoughtLen = 0;
            continue;
          }

          await emit({ type: "tool_call", id: event.id, name: event.name, input: event.input });

          // Save assistant text so far + tool call to history
          if (textContent) {
            const assistantMsg: AgentMessage = {
              id: crypto.randomUUID(),
              conversationId: payload.conversationId,
              type: "assistant",
              role: "assistant",
              content: textContent,
              metadata: {},
              sortOrder: sortOrder++,
              createdAt: new Date().toISOString(),
            };
            history.push(assistantMsg);
            newMessages.push({
              type: "assistant",
              role: "assistant",
              content: textContent,
              metadata: {},
            });
            textContent = "";
          }

          // Save tool call to history
          const toolCallMsg: AgentMessage = {
            id: crypto.randomUUID(),
            conversationId: payload.conversationId,
            type: "tool_call",
            role: "assistant",
            content: "",
            metadata: { toolCallId: event.id, name: event.name, input: event.input },
            sortOrder: sortOrder++,
            createdAt: new Date().toISOString(),
          };
          history.push(toolCallMsg);
          newMessages.push({
            type: "tool_call",
            role: "assistant",
            content: "",
            metadata: { toolCallId: event.id, name: event.name, input: event.input },
          });

          // Execute or confirm tool
          const tool = getTool(event.name);
          if (!tool) {
            const errorResult = `Error: Unknown tool "${event.name}"`;
            await emit({ type: "tool_result", toolCallId: event.id, output: errorResult, isError: true });

            const resultMsg: AgentMessage = {
              id: crypto.randomUUID(),
              conversationId: payload.conversationId,
              type: "tool_result",
              role: "tool",
              content: errorResult,
              metadata: { toolCallId: event.id, isError: true },
              sortOrder: sortOrder++,
              createdAt: new Date().toISOString(),
            };
            history.push(resultMsg);
            newMessages.push({
              type: "tool_result",
              role: "tool",
              content: errorResult,
              metadata: { toolCallId: event.id, isError: true },
            });
            continue;
          }

          let toolOutput: string;
          let toolError = false;

          if (tool.requiresConfirmation) {
            const token = await wait.createToken({
              timeout: "1h",
              tags: [`conversation:${payload.conversationId}`, `user:${payload.userId}`],
            });

            await emit({
              type: "confirmation_request",
              toolCallId: event.id,
              tokenId: token.id,
              name: event.name,
              input: event.input,
            });

            const result = await wait.forToken<{ approved: boolean }>(token.id);

            if (!result.ok || !result.output?.approved) {
              toolOutput = "User denied this action.";
              toolError = false;
              await emit({ type: "tool_result", toolCallId: event.id, output: toolOutput, isError: false });
            } else {
              try {
                toolContext.scratchPad = scratchPad;
                const execResult = await tool.execute(event.input, toolContext);
                toolOutput = execResult.output;
                toolError = execResult.isError;
              } catch (e) {
                toolOutput = `Execution error: ${e instanceof Error ? e.message : String(e)}`;
                toolError = true;
              }
              await emit({ type: "tool_result", toolCallId: event.id, output: toolOutput, isError: toolError });
            }
          } else {
            try {
              toolContext.scratchPad = scratchPad;
              const execResult = await tool.execute(event.input, toolContext);
              toolOutput = execResult.output;
              toolError = execResult.isError;
            } catch (e) {
              toolOutput = `Execution error: ${e instanceof Error ? e.message : String(e)}`;
              toolError = true;
            }
            await emit({ type: "tool_result", toolCallId: event.id, output: toolOutput, isError: toolError });
          }

          // Save tool result to history
          const toolResultMsg: AgentMessage = {
            id: crypto.randomUUID(),
            conversationId: payload.conversationId,
            type: "tool_result",
            role: "tool",
            content: toolOutput,
            metadata: { toolCallId: event.id, isError: toolError },
            sortOrder: sortOrder++,
            createdAt: new Date().toISOString(),
          };
          history.push(toolResultMsg);
          newMessages.push({
            type: "tool_result",
            role: "tool",
            content: toolOutput,
            metadata: { toolCallId: event.id, isError: toolError },
          });

        } else if (event.type === "done") {
          if (event.usage && payload.userId) {
            await logUsage(payload.userId, event.usage);
          }
        }
      }

      // Save accumulated native thinking to history
      if (nativeThinkingContent) {
        const thinkingMetadata: Record<string, unknown> = {};
        if (nativeThinkingSignature) {
          thinkingMetadata.signature = nativeThinkingSignature;
        }
        const thinkingMsg: AgentMessage = {
          id: crypto.randomUUID(),
          conversationId: payload.conversationId,
          type: "thinking",
          role: "assistant",
          content: nativeThinkingContent,
          metadata: thinkingMetadata,
          sortOrder: sortOrder++,
          createdAt: new Date().toISOString(),
        };
        history.push(thinkingMsg);
        newMessages.push({
          type: "thinking",
          role: "assistant",
          content: nativeThinkingContent,
          metadata: thinkingMetadata,
        });
        nativeThinkingContent = "";
        nativeThinkingSignature = "";
      }

      // Save any remaining text content
      if (textContent) {
        finalContent = textContent;
        const assistantMsg: AgentMessage = {
          id: crypto.randomUUID(),
          conversationId: payload.conversationId,
          type: "assistant",
          role: "assistant",
          content: textContent,
          metadata: {},
          sortOrder: sortOrder++,
          createdAt: new Date().toISOString(),
        };
        history.push(assistantMsg);
        newMessages.push({
          type: "assistant",
          role: "assistant",
          content: textContent,
          metadata: {},
        });
      }

      // If no tool calls were made, the agent is done
      if (!hasToolCalls) {
        break;
      }
    }

    if (iterations >= MAX_ITERATIONS) {
      await emit({ type: "error", message: "Agent reached maximum iteration limit (20)" });
    }

    // 9. Persist all new messages to DB
    if (newMessages.length > 0) {
      let persistOrder = (existingMessages?.length ?? 0) + 1;
      const inserts = newMessages.map((m) => ({
        conversation_id: payload.conversationId,
        type: m.type,
        role: m.role,
        content: m.content,
        metadata: m.metadata,
        sort_order: persistOrder++,
      }));

      await supabase.from("agent_messages").insert(inserts);
    }

    // 10. Update scratch pad
    if (scratchPad !== (conversation.scratch_pad ?? "")) {
      await supabase
        .from("agent_conversations")
        .update({ scratch_pad: scratchPad })
        .eq("id", payload.conversationId);
    }

    // 11. Auto-generate title if first message
    if (!conversation.title && payload.message) {
      const title = payload.message.length > 60
        ? payload.message.slice(0, 57) + "..."
        : payload.message;
      await supabase
        .from("agent_conversations")
        .update({ title })
        .eq("id", payload.conversationId);
    }

    await emit({ type: "text", content: "", done: true });
    await emit({ type: "done" });

    return { finalContent };
    } finally {
      // Clear run tracking regardless of success/failure/cancel
      await supabase
        .from("agent_conversations")
        .update({ active_run_id: null, active_run_token: null })
        .eq("id", payload.conversationId);
    }
  },
});
