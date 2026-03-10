# Agent System Improvements Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Improve the agent system's reasoning quality, tool selection, and output by adopting patterns from Claude Code — comprehensive system prompt, native extended thinking, enriched tool descriptions, and structured reasoning flows.

**Architecture:** Four layers of changes: (1) model config adds thinking support flags, (2) Anthropic provider enables native extended thinking in API calls and includes thinking blocks in multi-turn history, (3) agent loop accumulates native thinking content and pushes it to history for context continuity, (4) system prompt and tool descriptions encode decision-making patterns rather than just listing capabilities.

**Tech Stack:** TypeScript, Anthropic SDK, Trigger.dev, Supabase

---

### Task 1: Add thinking support to ModelDefinition type

**Files:**
- Modify: `packages/shared/src/ai/config.ts:1-17`

**Step 1: Update ModelDefinition interface**

Add optional `supportsThinking` flag and `thinkingBudget` to defaults:

```typescript
export interface ModelDefinition {
  id: string;
  provider: AIProviderName;
  displayName: string;
  streamMode: StreamMode;
  supportsThinking?: boolean;
  defaults: {
    temperature: number;
    maxTokens: number;
    thinkingBudget?: number;
  };
  pricing?: {
    inputPerMillion: number;
    outputPerMillion: number;
  };
}
```

**Step 2: Update claude-sonnet-4-6 model config**

```typescript
"claude-sonnet-4-6": {
  id: "claude-sonnet-4-6",
  provider: "anthropic",
  displayName: "Claude Sonnet 4.6",
  streamMode: "append",
  supportsThinking: true,
  defaults: {
    temperature: 1,
    maxTokens: 16384,
    thinkingBudget: 10000,
  },
  pricing: { inputPerMillion: 3, outputPerMillion: 15 },
},
```

Note: `temperature: 1` is required when extended thinking is enabled. `maxTokens` increased because thinking uses output tokens. Mercury models unchanged.

**Step 3: Commit**

```bash
git add packages/shared/src/ai/config.ts
git commit -m "feat(ai): add thinking support to ModelDefinition config"
```

---

### Task 2: Enable native extended thinking in Anthropic provider

**Files:**
- Modify: `trigger/ai/providers/anthropic.ts:141-215` (streamWithTools method)

**Step 1: Update streamWithTools to pass thinking config**

Replace the current `client.messages.stream()` call (around line 153) to conditionally include thinking params. Import `getModelDefinition` from shared:

At the top of the file, add import:
```typescript
import { getModelDefinition } from "@procraft/shared";
```

Replace lines 153-159 with:

```typescript
      const modelDef = getModelDefinition(config.model);

      const streamParams: Record<string, unknown> = {
        model: config.model,
        max_tokens: config.maxTokens ?? 4096,
        system: config.systemPrompt,
        messages,
        tools: anthropicTools,
      };

      if (modelDef.supportsThinking && modelDef.defaults.thinkingBudget) {
        streamParams.thinking = {
          type: "enabled",
          budget_tokens: modelDef.defaults.thinkingBudget,
        };
        streamParams.temperature = 1;
      } else {
        streamParams.temperature = config.temperature ?? 0.7;
      }

      const stream = client.messages.stream(streamParams as any);
```

**Step 2: Commit**

```bash
git add trigger/ai/providers/anthropic.ts
git commit -m "feat(ai): enable native extended thinking in Anthropic provider"
```

---

### Task 3: Handle thinking blocks in formatMessagesWithTools

**Files:**
- Modify: `trigger/ai/providers/anthropic.ts:88-139` (formatMessagesWithTools method)

**Step 1: Add thinking block handling**

Replace the `formatMessagesWithTools` method. The key change: `type: "thinking"` messages are no longer skipped — they become `{ type: "thinking", thinking: content }` blocks merged into the assistant message. Also, consecutive assistant text messages merge into the previous assistant message if one exists (so thinking + text + tool_use all end up in one assistant message).

```typescript
    formatMessagesWithTools(messages: AgentMessage[]): unknown[] {
      const formatted: Anthropic.MessageParam[] = [];

      for (const msg of messages) {
        if (msg.type === "user") {
          formatted.push({ role: "user", content: msg.content });
        } else if (msg.type === "thinking") {
          // Native thinking blocks — merge into assistant message
          const thinkingBlock = { type: "thinking" as const, thinking: msg.content };
          const lastMsg = formatted[formatted.length - 1];
          if (lastMsg && lastMsg.role === "assistant") {
            if (typeof lastMsg.content === "string") {
              lastMsg.content = [thinkingBlock, { type: "text" as const, text: lastMsg.content }];
            } else if (Array.isArray(lastMsg.content)) {
              (lastMsg.content as Anthropic.ContentBlockParam[]).push(thinkingBlock as any);
            }
          } else {
            formatted.push({
              role: "assistant",
              content: [thinkingBlock] as any,
            });
          }
        } else if (msg.type === "assistant") {
          // Merge into existing assistant message if one exists (e.g. after thinking block)
          const lastMsg = formatted[formatted.length - 1];
          if (lastMsg && lastMsg.role === "assistant") {
            if (typeof lastMsg.content === "string") {
              lastMsg.content = lastMsg.content + msg.content;
            } else if (Array.isArray(lastMsg.content)) {
              (lastMsg.content as Anthropic.ContentBlockParam[]).push({
                type: "text",
                text: msg.content,
              });
            }
          } else {
            formatted.push({ role: "assistant", content: msg.content });
          }
        } else if (msg.type === "tool_call") {
          const meta = msg.metadata as { toolCallId?: string; name?: string; input?: Record<string, unknown> };
          const lastMsg = formatted[formatted.length - 1];
          const toolUseBlock: Anthropic.ToolUseBlock = {
            type: "tool_use",
            id: meta.toolCallId ?? msg.id,
            name: meta.name ?? "unknown",
            input: meta.input ?? {},
          };

          if (lastMsg && lastMsg.role === "assistant") {
            if (typeof lastMsg.content === "string") {
              lastMsg.content = [
                { type: "text", text: lastMsg.content },
                toolUseBlock,
              ];
            } else if (Array.isArray(lastMsg.content)) {
              (lastMsg.content as Anthropic.ContentBlockParam[]).push(toolUseBlock);
            }
          } else {
            formatted.push({
              role: "assistant",
              content: [toolUseBlock],
            });
          }
        } else if (msg.type === "tool_result") {
          const meta = msg.metadata as { toolCallId?: string; isError?: boolean };
          formatted.push({
            role: "user",
            content: [
              {
                type: "tool_result",
                tool_use_id: meta.toolCallId ?? "",
                content: msg.content,
                is_error: meta.isError ?? false,
              },
            ],
          });
        }
        // Skip scratch_pad, confirmation — not sent to LLM
      }

      return formatted;
    },
```

**Step 2: Commit**

```bash
git add trigger/ai/providers/anthropic.ts
git commit -m "feat(ai): include thinking blocks in multi-turn message history"
```

---

### Task 4: Accumulate native thinking in agent loop

**Files:**
- Modify: `trigger/ai/agent.ts:178-480` (agent loop section)

**Step 1: Add thinking accumulation variable**

After the existing variable declarations at the top of the while loop (around line 201), add:

```typescript
let nativeThinkingContent = "";
```

**Step 2: Update the thinking event handler**

Replace lines 221-228 (the `event.type === "thinking"` handler):

```typescript
        } else if (event.type === "thinking") {
          nativeThinkingContent += event.content;
          await emit({ type: "thinking", content: event.content });
```

Remove the `newMessages.push` from inside this handler — we'll save the accumulated content once after the stream ends.

**Step 3: Save accumulated thinking after stream ends**

After the stream loop ends (after line 452, before the "Save any remaining text content" comment at line 454), add:

```typescript
      // Save accumulated native thinking to history
      if (nativeThinkingContent) {
        const thinkingMsg: AgentMessage = {
          id: crypto.randomUUID(),
          conversationId: payload.conversationId,
          type: "thinking",
          role: "assistant",
          content: nativeThinkingContent,
          metadata: {},
          sortOrder: sortOrder++,
          createdAt: new Date().toISOString(),
        };
        history.push(thinkingMsg);
        newMessages.push({
          type: "thinking",
          role: "assistant",
          content: nativeThinkingContent,
          metadata: {},
        });
        nativeThinkingContent = "";
      }
```

**Step 4: Commit**

```bash
git add trigger/ai/agent.ts
git commit -m "feat(ai): accumulate native thinking and persist to history"
```

---

### Task 5: Rewrite the system prompt

**Files:**
- Modify: `trigger/ai/agent.ts:13-31` (DEFAULT_SYSTEM_PROMPT)

**Step 1: Replace DEFAULT_SYSTEM_PROMPT**

Replace the entire `DEFAULT_SYSTEM_PROMPT` constant (lines 13-31) with:

```typescript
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
```

**Step 2: Commit**

```bash
git add trigger/ai/agent.ts
git commit -m "feat(ai): rewrite system prompt with structured reasoning patterns"
```

---

### Task 6: Enrich tool descriptions

**Files:**
- Modify: `trigger/ai/agent-tools/list-tables.ts:6`
- Modify: `trigger/ai/agent-tools/describe-table.ts:7`
- Modify: `trigger/ai/agent-tools/query-database.ts:7-8`
- Modify: `trigger/ai/agent-tools/mutate-database.ts:7-8`
- Modify: `trigger/ai/agent-tools/scratch-pad.ts:4-5,25-26`
- Modify: `trigger/ai/agent-tools/think.ts:5-6`

**Step 1: Update list_tables description**

```typescript
description:
  "List all tables in the database. Use this as your first step when you don't know what tables exist. You only need to call this once per conversation — remember the results in your scratch pad or context.",
```

**Step 2: Update describe_table description**

```typescript
description:
  "Show the columns, data types, and constraints for a specific table. Use this before querying a table you haven't inspected yet. Don't guess at column names — always describe first if unsure.",
```

**Step 3: Update query_database description**

```typescript
description:
  "Execute a read-only SQL query (SELECT/WITH only). Returns up to 100 rows. Use WHERE clauses when looking for specific records. Use SQL aggregation (COUNT, SUM, AVG, GROUP BY) for summary questions rather than fetching all rows. For data from multiple tables, use JOINs in a single query rather than multiple separate queries.",
```

**Step 4: Update mutate_database description**

```typescript
description:
  "Execute a write SQL statement (INSERT, UPDATE, DELETE). The user will be asked to confirm before execution. Always query the current state before mutating, and verify the result after. Include a clear explanation of what the change does and why.",
```

**Step 5: Update scratch_pad_read description**

```typescript
description:
  "Read your current scratch pad notes. Use this to review tables you've explored, key findings, and multi-step plans you've saved.",
```

**Step 6: Update scratch_pad_write description**

```typescript
description:
  "Save notes to your persistent scratch pad. Use this to track: tables you've explored and their schemas, key data findings, multi-step plans. The scratch pad persists across the conversation, so write anything you'll need to reference later.",
```

**Step 7: Update think description**

```typescript
description:
  "Record your explicit reasoning without side effects. Use this between tool calls when you need to: analyze query results before responding, plan a multi-step operation, evaluate trade-offs between approaches, or debug an error before retrying. Your reasoning is shown to the user as a thinking step.",
```

**Step 8: Commit**

```bash
git add trigger/ai/agent-tools/
git commit -m "feat(ai): enrich tool descriptions with usage guidance"
```

---

### Task 7: Verify everything works

**Manual testing checklist:**

1. **Build check**: Run `npm run build` from root. Ensure no TypeScript errors.

2. **Basic chat**: Start dev servers (`npm run dev:web` + `npm run dev:trigger`). Open admin playground. Send "How many users are in the system?" — the agent should:
   - Show native thinking (expanded thinking step in UI)
   - Call list_tables or describe_table first
   - Then query_database
   - Lead with the answer in output

3. **Multi-step with verification**: Ask "Change user X's role to admin" — the agent should:
   - Query current state first
   - Plan the change
   - Call mutate_database (confirmation prompt appears)
   - After approval, verify with a follow-up query

4. **Error recovery**: Ask "SELECT * FROM nonexistent_table" — the agent should:
   - Get an error
   - NOT retry the same query
   - Use list_tables or describe_table to find the correct table

5. **No-tool response**: Ask "What is SQL?" — the agent should answer directly without calling any tools.

6. **Scratch pad usage**: In a multi-step conversation, check that the agent uses the scratch pad to track explored tables and findings.

**Step 1: Run build**

```bash
npm run build
```

Expected: Clean build, no errors.

**Step 2: Run manual tests above and fix any issues**

**Step 3: Final commit if any fixes were needed**

```bash
git add -A
git commit -m "fix(ai): address issues found during agent improvement testing"
```
