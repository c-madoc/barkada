# Agentic AI System Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Build a provider-agnostic agentic AI system with database tools, durable execution via Trigger.dev, and human-in-the-loop confirmation, replacing the existing playground chat.

**Architecture:** A Trigger.dev task runs the agent loop (think-act-observe), streaming events to the UI via Realtime Streams. Tools that require confirmation pause the task via `wait.forToken()`. Both Anthropic and Inception providers implement `streamWithTools()` for provider-agnostic tool calling.

**Tech Stack:** TypeScript, Trigger.dev v3 (tasks + Realtime Streams + waitpoints), Supabase (Postgres + RLS), Anthropic SDK, Inception Labs HTTP API, Next.js 16 (App Router), ShadCN UI, React

**Design doc:** `docs/plans/2026-03-05-agentic-ai-system-design.md`

---

## Task 1: Shared Agent Types

**Files:**
- Create: `packages/shared/src/ai/agent-types.ts`
- Modify: `packages/shared/src/ai/index.ts`
- Modify: `packages/shared/src/index.ts`

**Step 1: Create agent type definitions**

Create `packages/shared/src/ai/agent-types.ts`:

```typescript
import type { AIUsageInfo } from "./types";

// ─── Tool System ───

/** JSON Schema type (simplified for tool parameters) */
export type JsonSchema = Record<string, unknown>;

/** Provider-agnostic tool definition sent to LLMs */
export interface AgentToolSchema {
  name: string;
  description: string;
  parameters: JsonSchema;
}

/** A tool call parsed from any provider's response */
export interface AgentToolCall {
  id: string;
  name: string;
  input: Record<string, unknown>;
}

/** Result of executing a tool */
export interface AgentToolResult {
  toolCallId: string;
  output: string;
  isError: boolean;
}

// ─── Agent LLM Events (yielded by providers) ───

export type AgentLLMEvent =
  | { type: "text"; content: string }
  | { type: "thinking"; content: string }
  | { type: "tool_call"; id: string; name: string; input: Record<string, unknown> }
  | { type: "done"; usage?: AIUsageInfo };

// ─── Agent Events (streamed to UI) ───

export type AgentEvent =
  | { type: "thinking"; content: string }
  | { type: "text"; content: string; done: boolean }
  | { type: "tool_call"; id: string; name: string; input: Record<string, unknown> }
  | { type: "tool_result"; toolCallId: string; output: string; isError: boolean }
  | { type: "confirmation_request"; toolCallId: string; tokenId: string; name: string; input: Record<string, unknown> }
  | { type: "scratch_pad"; content: string }
  | { type: "error"; message: string }
  | { type: "done" };

// ─── Agent Messages (stored in DB, used for LLM context) ───

export type AgentMessageType =
  | "user"
  | "assistant"
  | "tool_call"
  | "tool_result"
  | "thinking"
  | "scratch_pad"
  | "confirmation";

export type AgentMessageRole = "user" | "assistant" | "tool";

export interface AgentMessage {
  id: string;
  conversationId: string;
  type: AgentMessageType;
  role: AgentMessageRole;
  content: string;
  metadata: Record<string, unknown>;
  sortOrder: number;
  createdAt: string;
}

// ─── Conversation ───

export interface AgentConversation {
  id: string;
  userId: string;
  title: string | null;
  model: string;
  systemPrompt: string | null;
  scratchPad: string;
  createdAt: string;
  updatedAt: string;
}

// ─── Task Payload ───

export interface AgentTaskPayload {
  conversationId: string;
  message: string;
  model: string;
  userId: string;
}
```

**Step 2: Export from barrel files**

Add to `packages/shared/src/ai/index.ts` — append after existing exports:

```typescript
export type {
  JsonSchema,
  AgentToolSchema,
  AgentToolCall,
  AgentToolResult,
  AgentLLMEvent,
  AgentEvent,
  AgentMessageType,
  AgentMessageRole,
  AgentMessage,
  AgentConversation,
  AgentTaskPayload,
} from "./agent-types";
```

Add to `packages/shared/src/index.ts` — append to the `// AI` section:

```typescript
export type {
  JsonSchema,
  AgentToolSchema,
  AgentToolCall,
  AgentToolResult,
  AgentLLMEvent,
  AgentEvent,
  AgentMessageType,
  AgentMessageRole,
  AgentMessage,
  AgentConversation,
  AgentTaskPayload,
} from "./ai";
```

**Step 3: Verify build**

Run: `npm run build -w packages/shared`
Expected: Clean build, no type errors.

**Step 4: Commit**

```bash
git add packages/shared/src/ai/agent-types.ts packages/shared/src/ai/index.ts packages/shared/src/index.ts
git commit -m "feat(shared): add agent system types"
```

---

## Task 2: Database Migration

**Files:**
- Create: `supabase/migrations/20260306000000_create_agent_tables.sql`

**Step 1: Create the migration**

Create `supabase/migrations/20260306000000_create_agent_tables.sql`:

```sql
-- Agent conversations
CREATE TABLE agent_conversations (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  title           TEXT,
  model           TEXT NOT NULL,
  system_prompt   TEXT,
  scratch_pad     TEXT NOT NULL DEFAULT '',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_agent_conversations_user_id ON agent_conversations(user_id);
CREATE INDEX idx_agent_conversations_updated_at ON agent_conversations(updated_at DESC);

-- Updated_at trigger
CREATE TRIGGER handle_agent_conversations_updated_at
  BEFORE UPDATE ON agent_conversations
  FOR EACH ROW EXECUTE FUNCTION handle_updated_at();

-- RLS
ALTER TABLE agent_conversations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "users_own_conversations" ON agent_conversations
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "admins_all_conversations" ON agent_conversations
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Agent messages
CREATE TABLE agent_messages (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES agent_conversations(id) ON DELETE CASCADE,
  type            TEXT NOT NULL CHECK (type IN ('user', 'assistant', 'tool_call', 'tool_result', 'thinking', 'scratch_pad', 'confirmation')),
  role            TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'tool')),
  content         TEXT NOT NULL DEFAULT '',
  metadata        JSONB NOT NULL DEFAULT '{}',
  sort_order      INTEGER NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_agent_messages_conversation ON agent_messages(conversation_id, sort_order);

-- RLS
ALTER TABLE agent_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "users_own_messages" ON agent_messages
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM agent_conversations
      WHERE id = agent_messages.conversation_id
      AND user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM agent_conversations
      WHERE id = agent_messages.conversation_id
      AND user_id = auth.uid()
    )
  );

CREATE POLICY "admins_all_messages" ON agent_messages
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());
```

**Step 2: Apply migration**

Run: `npx supabase db push --local`
Expected: Migration applied successfully. Check Studio at http://127.0.0.1:54323 — both tables should appear.

**Step 3: Commit**

```bash
git add supabase/migrations/20260306000000_create_agent_tables.sql
git commit -m "feat(db): add agent_conversations and agent_messages tables"
```

---

## Task 3: Extend AIProvider Interface for Tool Calling

**Files:**
- Modify: `packages/shared/src/ai/types.ts`

**Step 1: Add tool-calling methods to AIProvider**

The `AIProvider` interface in `packages/shared/src/ai/types.ts` currently has `complete()` and `stream()`. Add optional agent methods. Edit `types.ts` — add these imports at the top and extend the interface:

Add import at top of file:

```typescript
import type { AgentToolSchema, AgentLLMEvent, AgentMessage } from "./agent-types";
```

Then extend the `AIProvider` interface (add after the existing `stream` method, before the closing `}`):

```typescript
  /** Stream responses with tool-calling support (used by agent loop) */
  streamWithTools?(
    config: AIModelConfig,
    tools: AgentToolSchema[],
  ): AsyncIterable<AgentLLMEvent>;

  /** Format agent messages (including tool results) into provider-native format */
  formatMessagesWithTools?(messages: AgentMessage[]): unknown[];
```

These are optional (`?`) so existing code that creates providers without them still compiles.

**Step 2: Verify build**

Run: `npm run build -w packages/shared`
Expected: Clean build.

**Step 3: Commit**

```bash
git add packages/shared/src/ai/types.ts
git commit -m "feat(shared): extend AIProvider interface with tool-calling methods"
```

---

## Task 4: Anthropic Provider — streamWithTools

**Files:**
- Modify: `trigger/ai/providers/anthropic.ts`

**Step 1: Add streamWithTools and formatMessagesWithTools**

The current provider at `trigger/ai/providers/anthropic.ts` returns an object with `name`, `streamMode`, `complete`, `stream`. Add two new methods. Replace the entire file:

```typescript
import Anthropic from "@anthropic-ai/sdk";
import type {
  AIProvider,
  AIModelConfig,
  AIStreamChunk,
  AgentToolSchema,
  AgentLLMEvent,
  AgentMessage,
} from "@procraft/shared";

export function createAnthropicProvider(apiKey: string): AIProvider {
  const client = new Anthropic({ apiKey });

  function buildSimpleMessages(config: AIModelConfig) {
    return config.messages
      .filter((m) => m.role !== "system")
      .map((m) => ({
        role: m.role as "user" | "assistant",
        content: m.content,
      }));
  }

  return {
    name: "anthropic",
    streamMode: "append",

    async complete(config: AIModelConfig) {
      const messages = buildSimpleMessages(config);

      const response = await client.messages.create({
        model: config.model,
        max_tokens: config.maxTokens ?? 4096,
        temperature: config.temperature ?? 0.7,
        system: config.systemPrompt,
        messages,
      });

      const text = response.content
        .filter((b): b is Anthropic.TextBlock => b.type === "text")
        .map((b) => b.text)
        .join("");

      return {
        content: text,
        usage: {
          provider: "anthropic",
          model: config.model,
          inputTokens: response.usage.input_tokens,
          outputTokens: response.usage.output_tokens,
        },
      };
    },

    async *stream(config: AIModelConfig): AsyncIterable<AIStreamChunk> {
      const messages = buildSimpleMessages(config);

      const stream = client.messages.stream({
        model: config.model,
        max_tokens: config.maxTokens ?? 4096,
        temperature: config.temperature ?? 0.7,
        system: config.systemPrompt,
        messages,
      });

      for await (const event of stream) {
        if (
          event.type === "content_block_delta" &&
          event.delta.type === "text_delta"
        ) {
          yield { content: event.delta.text, mode: "append", done: false };
        }
      }

      const finalMessage = await stream.finalMessage();
      yield {
        content: "",
        mode: "append",
        done: true,
        usage: {
          provider: "anthropic",
          model: config.model,
          inputTokens: finalMessage.usage.input_tokens,
          outputTokens: finalMessage.usage.output_tokens,
        },
      };
    },

    formatMessagesWithTools(messages: AgentMessage[]): unknown[] {
      const formatted: Anthropic.MessageParam[] = [];

      for (const msg of messages) {
        if (msg.type === "user") {
          formatted.push({ role: "user", content: msg.content });
        } else if (msg.type === "assistant") {
          formatted.push({ role: "assistant", content: msg.content });
        } else if (msg.type === "tool_call") {
          // Anthropic: tool_use is part of the assistant's content blocks
          const meta = msg.metadata as { toolCallId?: string; name?: string; input?: Record<string, unknown> };
          const lastMsg = formatted[formatted.length - 1];
          const toolUseBlock: Anthropic.ToolUseBlock = {
            type: "tool_use",
            id: meta.toolCallId ?? msg.id,
            name: meta.name ?? "unknown",
            input: meta.input ?? {},
          };

          if (lastMsg && lastMsg.role === "assistant") {
            // Append to existing assistant message content array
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
        // Skip thinking, scratch_pad, confirmation — not sent to LLM
      }

      return formatted;
    },

    async *streamWithTools(
      config: AIModelConfig,
      tools: AgentToolSchema[],
    ): AsyncIterable<AgentLLMEvent> {
      // Convert tool schemas to Anthropic format
      const anthropicTools: Anthropic.Tool[] = tools.map((t) => ({
        name: t.name,
        description: t.description,
        input_schema: t.parameters as Anthropic.Tool.InputSchema,
      }));

      // Build messages using formatMessagesWithTools if there are AgentMessages,
      // otherwise fall back to simple format
      const messages = buildSimpleMessages(config);

      const stream = client.messages.stream({
        model: config.model,
        max_tokens: config.maxTokens ?? 4096,
        temperature: config.temperature ?? 0.7,
        system: config.systemPrompt,
        messages,
        tools: anthropicTools,
      });

      // Track in-flight tool_use blocks
      let currentToolId = "";
      let currentToolName = "";
      let currentToolInput = "";

      for await (const event of stream) {
        if (event.type === "content_block_start") {
          if (event.content_block.type === "tool_use") {
            currentToolId = event.content_block.id;
            currentToolName = event.content_block.name;
            currentToolInput = "";
          }
        } else if (event.type === "content_block_delta") {
          if (event.delta.type === "text_delta") {
            yield { type: "text", content: event.delta.text };
          } else if (event.delta.type === "thinking_delta") {
            yield { type: "thinking", content: (event.delta as any).thinking };
          } else if (event.delta.type === "input_json_delta") {
            currentToolInput += (event.delta as any).partial_json ?? "";
          }
        } else if (event.type === "content_block_stop") {
          if (currentToolId && currentToolName) {
            let parsedInput: Record<string, unknown> = {};
            try {
              parsedInput = currentToolInput ? JSON.parse(currentToolInput) : {};
            } catch {
              // Malformed JSON — pass empty
            }
            yield {
              type: "tool_call",
              id: currentToolId,
              name: currentToolName,
              input: parsedInput,
            };
            currentToolId = "";
            currentToolName = "";
            currentToolInput = "";
          }
        }
      }

      const finalMessage = await stream.finalMessage();
      yield {
        type: "done",
        usage: {
          provider: "anthropic",
          model: config.model,
          inputTokens: finalMessage.usage.input_tokens,
          outputTokens: finalMessage.usage.output_tokens,
        },
      };
    },
  };
}
```

**Step 2: Verify Trigger.dev build**

Run: `npm run build -w packages/shared`
Expected: Clean build.

**Step 3: Commit**

```bash
git add trigger/ai/providers/anthropic.ts
git commit -m "feat(ai): add streamWithTools and formatMessagesWithTools to Anthropic provider"
```

---

## Task 5: Inception Provider — streamWithTools

**Files:**
- Modify: `trigger/ai/providers/inception.ts`

**Step 1: Add streamWithTools and formatMessagesWithTools**

Replace `trigger/ai/providers/inception.ts` entirely:

```typescript
import type {
  AIProvider,
  AIModelConfig,
  AIStreamChunk,
  AgentToolSchema,
  AgentLLMEvent,
  AgentMessage,
} from "@procraft/shared";

const INCEPTION_BASE_URL = "https://api.inceptionlabs.ai/v1";

export function createInceptionProvider(apiKey: string): AIProvider {
  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${apiKey}`,
  };

  return {
    name: "inception",
    streamMode: "replace",

    async complete(config: AIModelConfig) {
      const res = await fetch(`${INCEPTION_BASE_URL}/chat/completions`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          model: config.model,
          messages: config.messages,
          max_tokens: config.maxTokens ?? 4096,
          temperature: config.temperature ?? 0.7,
          stream: false,
        }),
      });

      if (!res.ok) {
        throw new Error(
          `Inception API error: ${res.status} ${await res.text()}`
        );
      }

      const data = await res.json();
      const choice = data.choices[0];

      return {
        content: choice.message.content,
        usage: {
          provider: "inception",
          model: config.model,
          inputTokens: data.usage?.prompt_tokens,
          outputTokens: data.usage?.completion_tokens,
        },
      };
    },

    async *stream(config: AIModelConfig): AsyncIterable<AIStreamChunk> {
      const res = await fetch(`${INCEPTION_BASE_URL}/chat/completions`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          model: config.model,
          messages: config.messages,
          max_tokens: config.maxTokens ?? 4096,
          temperature: config.temperature ?? 0.7,
          stream: true,
          stream_options: { include_usage: true },
          diffusing: true,
        }),
      });

      if (!res.ok) {
        throw new Error(
          `Inception API error: ${res.status} ${await res.text()}`
        );
      }

      const reader = res.body!.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let lastContent = "";
      let streamUsage: { prompt_tokens?: number; completion_tokens?: number } | undefined;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop()!;

        for (const line of lines) {
          if (!line.startsWith("data: ") || line === "data: [DONE]") continue;
          try {
            const parsed = JSON.parse(line.slice(6));
            if (parsed.usage) {
              streamUsage = parsed.usage;
            }
            const delta = parsed.choices?.[0]?.delta?.content;
            if (delta != null) {
              lastContent = delta;
              yield { content: delta, mode: "replace", done: false };
            }
          } catch {
            // Skip malformed JSON chunks
          }
        }
      }

      yield {
        content: lastContent,
        mode: "replace",
        done: true,
        usage: streamUsage
          ? {
              provider: "inception",
              model: config.model,
              inputTokens: streamUsage.prompt_tokens,
              outputTokens: streamUsage.completion_tokens,
            }
          : undefined,
      };
    },

    formatMessagesWithTools(messages: AgentMessage[]): unknown[] {
      // OpenAI-compatible format
      const formatted: unknown[] = [];

      for (const msg of messages) {
        if (msg.type === "user") {
          formatted.push({ role: "user", content: msg.content });
        } else if (msg.type === "assistant") {
          formatted.push({ role: "assistant", content: msg.content });
        } else if (msg.type === "tool_call") {
          const meta = msg.metadata as { toolCallId?: string; name?: string; input?: Record<string, unknown> };
          // OpenAI format: assistant message with tool_calls array
          const lastMsg = formatted[formatted.length - 1] as any;
          const toolCall = {
            id: meta.toolCallId ?? msg.id,
            type: "function",
            function: {
              name: meta.name ?? "unknown",
              arguments: JSON.stringify(meta.input ?? {}),
            },
          };

          if (lastMsg?.role === "assistant" && lastMsg.tool_calls) {
            lastMsg.tool_calls.push(toolCall);
          } else if (lastMsg?.role === "assistant") {
            lastMsg.tool_calls = [toolCall];
          } else {
            formatted.push({
              role: "assistant",
              content: null,
              tool_calls: [toolCall],
            });
          }
        } else if (msg.type === "tool_result") {
          const meta = msg.metadata as { toolCallId?: string };
          formatted.push({
            role: "tool",
            tool_call_id: meta.toolCallId ?? "",
            content: msg.content,
          });
        }
        // Skip thinking, scratch_pad, confirmation
      }

      return formatted;
    },

    async *streamWithTools(
      config: AIModelConfig,
      tools: AgentToolSchema[],
    ): AsyncIterable<AgentLLMEvent> {
      // Convert to OpenAI-compatible tool format
      const openaiTools = tools.map((t) => ({
        type: "function" as const,
        function: {
          name: t.name,
          description: t.description,
          parameters: t.parameters,
        },
      }));

      const res = await fetch(`${INCEPTION_BASE_URL}/chat/completions`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          model: config.model,
          messages: config.messages,
          max_tokens: config.maxTokens ?? 4096,
          temperature: config.temperature ?? 0.7,
          stream: true,
          stream_options: { include_usage: true },
          tools: openaiTools,
        }),
      });

      if (!res.ok) {
        throw new Error(
          `Inception API error: ${res.status} ${await res.text()}`
        );
      }

      const reader = res.body!.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let streamUsage: { prompt_tokens?: number; completion_tokens?: number } | undefined;

      // Track in-flight tool calls (OpenAI can stream multiple)
      const toolCalls = new Map<number, { id: string; name: string; args: string }>();

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop()!;

        for (const line of lines) {
          if (!line.startsWith("data: ") || line === "data: [DONE]") continue;
          try {
            const parsed = JSON.parse(line.slice(6));
            if (parsed.usage) {
              streamUsage = parsed.usage;
            }

            const choice = parsed.choices?.[0];
            if (!choice) continue;

            const delta = choice.delta;
            if (!delta) continue;

            // Text content
            if (delta.content) {
              yield { type: "text", content: delta.content };
            }

            // Tool calls
            if (delta.tool_calls) {
              for (const tc of delta.tool_calls) {
                const idx = tc.index ?? 0;
                if (!toolCalls.has(idx)) {
                  toolCalls.set(idx, { id: tc.id ?? "", name: tc.function?.name ?? "", args: "" });
                }
                const tracked = toolCalls.get(idx)!;
                if (tc.id) tracked.id = tc.id;
                if (tc.function?.name) tracked.name = tc.function.name;
                if (tc.function?.arguments) tracked.args += tc.function.arguments;
              }
            }

            // When finish_reason is "tool_calls" or "stop", emit accumulated tool calls
            if (choice.finish_reason === "tool_calls" || choice.finish_reason === "stop") {
              for (const [, tc] of toolCalls) {
                if (tc.name) {
                  let parsedInput: Record<string, unknown> = {};
                  try {
                    parsedInput = tc.args ? JSON.parse(tc.args) : {};
                  } catch {
                    // Malformed
                  }
                  yield { type: "tool_call", id: tc.id, name: tc.name, input: parsedInput };
                }
              }
              toolCalls.clear();
            }
          } catch {
            // Skip malformed
          }
        }
      }

      // Emit any remaining tool calls not flushed
      for (const [, tc] of toolCalls) {
        if (tc.name) {
          let parsedInput: Record<string, unknown> = {};
          try { parsedInput = tc.args ? JSON.parse(tc.args) : {}; } catch {}
          yield { type: "tool_call", id: tc.id, name: tc.name, input: parsedInput };
        }
      }

      yield {
        type: "done",
        usage: streamUsage
          ? {
              provider: "inception",
              model: config.model,
              inputTokens: streamUsage.prompt_tokens,
              outputTokens: streamUsage.completion_tokens,
            }
          : undefined,
      };
    },
  };
}
```

**Step 2: Verify build**

Run: `npm run build -w packages/shared`
Expected: Clean build.

**Step 3: Commit**

```bash
git add trigger/ai/providers/inception.ts
git commit -m "feat(ai): add streamWithTools and formatMessagesWithTools to Inception provider"
```

---

## Task 6: Built-in Agent Tools

**Files:**
- Create: `trigger/ai/agent-tools/types.ts`
- Create: `trigger/ai/agent-tools/list-tables.ts`
- Create: `trigger/ai/agent-tools/describe-table.ts`
- Create: `trigger/ai/agent-tools/query-database.ts`
- Create: `trigger/ai/agent-tools/mutate-database.ts`
- Create: `trigger/ai/agent-tools/scratch-pad.ts`
- Create: `trigger/ai/agent-tools/index.ts`

**Step 1: Create tool types**

Create `trigger/ai/agent-tools/types.ts`:

```typescript
import type { SupabaseClient } from "@supabase/supabase-js";
import type { AgentToolSchema } from "@procraft/shared";

export interface ToolContext {
  userId: string;
  conversationId: string;
  supabase: SupabaseClient;
  /** Mutable scratch pad — tools can read/write this */
  scratchPad: string;
  onScratchPadUpdate: (content: string) => void;
}

export interface ToolResult {
  output: string;
  isError: boolean;
}

export interface AgentTool {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  requiresConfirmation: boolean;
  execute: (input: Record<string, unknown>, context: ToolContext) => Promise<ToolResult>;
}

export function toolToSchema(tool: AgentTool): AgentToolSchema {
  return {
    name: tool.name,
    description: tool.description,
    parameters: tool.parameters,
  };
}
```

**Step 2: Create list_tables tool**

Create `trigger/ai/agent-tools/list-tables.ts`:

```typescript
import type { AgentTool } from "./types";

export const listTablesTool: AgentTool = {
  name: "list_tables",
  description:
    "List all tables in the application database. Returns table names and their schemas.",
  parameters: {
    type: "object",
    properties: {},
    required: [],
  },
  requiresConfirmation: false,

  async execute(_input, { supabase }) {
    const { data, error } = await supabase.rpc("", {}).maybeSingle();
    // Use raw SQL via supabase's postgres connection
    const result = await supabase
      .from("information_schema.tables" as any)
      .select("table_name, table_schema")
      .eq("table_schema", "public")
      .eq("table_type", "BASE TABLE")
      .order("table_name");

    if (result.error) {
      // Fallback: use raw query via RPC or pg_catalog
      // information_schema may not work through PostgREST. Use a direct query.
      const { data: tables, error: rpcError } = await supabase.rpc(
        "agent_list_tables" as any
      );
      if (rpcError) {
        return { output: `Error listing tables: ${rpcError.message}`, isError: true };
      }
      return {
        output: JSON.stringify(tables, null, 2),
        isError: false,
      };
    }

    return {
      output: JSON.stringify(result.data, null, 2),
      isError: false,
    };
  },
};
```

Actually — PostgREST can't query `information_schema` directly. We need an RPC function. Let's simplify: all database tools will use a single `agent_execute_sql` RPC function.

**Step 2 (revised): Create all database tools using direct SQL execution**

We need a Postgres RPC function to execute SQL. Let's add it to the migration (Task 2 addendum) and build simpler tools.

Create `trigger/ai/agent-tools/list-tables.ts`:

```typescript
import type { AgentTool } from "./types";

export const listTablesTool: AgentTool = {
  name: "list_tables",
  description:
    "List all user-created tables in the public schema of the database. Returns table names.",
  parameters: {
    type: "object",
    properties: {},
    required: [],
  },
  requiresConfirmation: false,

  async execute(_input, { supabase }) {
    const { data, error } = await supabase.rpc("agent_execute_readonly_sql", {
      sql_query:
        "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY table_name",
    });

    if (error) {
      return { output: `Error: ${error.message}`, isError: true };
    }

    const tables = (data as { rows: any[] }).rows.map((r: any) => r.table_name);
    return { output: `Tables in public schema:\n${tables.join("\n")}`, isError: false };
  },
};
```

**Step 3: Create describe_table tool**

Create `trigger/ai/agent-tools/describe-table.ts`:

```typescript
import type { AgentTool } from "./types";

export const describeTableTool: AgentTool = {
  name: "describe_table",
  description:
    "Show the columns, data types, and constraints for a specific database table.",
  parameters: {
    type: "object",
    properties: {
      table_name: {
        type: "string",
        description: "Name of the table to describe (e.g., 'profiles', 'notifications')",
      },
    },
    required: ["table_name"],
  },
  requiresConfirmation: false,

  async execute(input, { supabase }) {
    const tableName = input.table_name as string;

    // Validate table name to prevent injection (only alphanumeric + underscore)
    if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(tableName)) {
      return { output: "Error: Invalid table name", isError: true };
    }

    const { data, error } = await supabase.rpc("agent_execute_readonly_sql", {
      sql_query: `
        SELECT
          c.column_name,
          c.data_type,
          c.is_nullable,
          c.column_default,
          CASE WHEN pk.column_name IS NOT NULL THEN 'YES' ELSE 'NO' END as is_primary_key
        FROM information_schema.columns c
        LEFT JOIN (
          SELECT kcu.column_name
          FROM information_schema.table_constraints tc
          JOIN information_schema.key_column_usage kcu
            ON tc.constraint_name = kcu.constraint_name
          WHERE tc.table_name = '${tableName}'
            AND tc.table_schema = 'public'
            AND tc.constraint_type = 'PRIMARY KEY'
        ) pk ON c.column_name = pk.column_name
        WHERE c.table_name = '${tableName}'
          AND c.table_schema = 'public'
        ORDER BY c.ordinal_position
      `,
    });

    if (error) {
      return { output: `Error: ${error.message}`, isError: true };
    }

    const rows = (data as { rows: any[] }).rows;
    if (rows.length === 0) {
      return { output: `Table '${tableName}' not found or has no columns.`, isError: false };
    }

    const header = "column_name | data_type | nullable | default | pk";
    const separator = "--- | --- | --- | --- | ---";
    const lines = rows.map(
      (r: any) =>
        `${r.column_name} | ${r.data_type} | ${r.is_nullable} | ${r.column_default ?? "null"} | ${r.is_primary_key}`
    );

    return {
      output: `Table: ${tableName}\n\n${header}\n${separator}\n${lines.join("\n")}`,
      isError: false,
    };
  },
};
```

**Step 4: Create query_database tool**

Create `trigger/ai/agent-tools/query-database.ts`:

```typescript
import type { AgentTool } from "./types";

const MAX_ROWS = 100;

export const queryDatabaseTool: AgentTool = {
  name: "query_database",
  description:
    "Execute a read-only SQL query (SELECT only) against the database. Returns up to 100 rows. Use this to look up data, count records, join tables, etc.",
  parameters: {
    type: "object",
    properties: {
      sql: {
        type: "string",
        description: "The SELECT SQL query to execute",
      },
    },
    required: ["sql"],
  },
  requiresConfirmation: false,

  async execute(input, { supabase }) {
    const sql = (input.sql as string).trim();

    // Basic validation: must start with SELECT (or WITH for CTEs)
    const upper = sql.toUpperCase();
    if (!upper.startsWith("SELECT") && !upper.startsWith("WITH")) {
      return {
        output: "Error: query_database only supports SELECT queries. Use mutate_database for INSERT/UPDATE/DELETE.",
        isError: true,
      };
    }

    // Add LIMIT if not present
    const limitedSql = upper.includes("LIMIT") ? sql : `${sql} LIMIT ${MAX_ROWS}`;

    const { data, error } = await supabase.rpc("agent_execute_readonly_sql", {
      sql_query: limitedSql,
    });

    if (error) {
      return { output: `SQL Error: ${error.message}`, isError: true };
    }

    const result = data as { rows: any[]; row_count: number };
    if (result.rows.length === 0) {
      return { output: "Query returned 0 rows.", isError: false };
    }

    return {
      output: JSON.stringify(result.rows, null, 2) +
        (result.row_count >= MAX_ROWS ? `\n\n(Limited to ${MAX_ROWS} rows)` : ""),
      isError: false,
    };
  },
};
```

**Step 5: Create mutate_database tool**

Create `trigger/ai/agent-tools/mutate-database.ts`:

```typescript
import type { AgentTool } from "./types";

const BLOCKED_STATEMENTS = ["DROP", "TRUNCATE", "ALTER", "CREATE", "GRANT", "REVOKE"];

export const mutateDatabaseTool: AgentTool = {
  name: "mutate_database",
  description:
    "Execute a write SQL statement (INSERT, UPDATE, or DELETE) against the database. The user will be asked to confirm before execution. Use this for creating, updating, or deleting records.",
  parameters: {
    type: "object",
    properties: {
      sql: {
        type: "string",
        description: "The INSERT, UPDATE, or DELETE SQL statement to execute",
      },
      explanation: {
        type: "string",
        description: "A brief human-readable explanation of what this mutation does and why",
      },
    },
    required: ["sql", "explanation"],
  },
  requiresConfirmation: true,

  async execute(input, { supabase }) {
    const sql = (input.sql as string).trim();
    const upper = sql.toUpperCase();

    // Block dangerous statements
    for (const blocked of BLOCKED_STATEMENTS) {
      if (upper.startsWith(blocked)) {
        return {
          output: `Error: ${blocked} statements are not allowed. Only INSERT, UPDATE, and DELETE are permitted.`,
          isError: true,
        };
      }
    }

    // Must be INSERT, UPDATE, or DELETE
    if (!upper.startsWith("INSERT") && !upper.startsWith("UPDATE") && !upper.startsWith("DELETE")) {
      return {
        output: "Error: mutate_database only supports INSERT, UPDATE, and DELETE statements.",
        isError: true,
      };
    }

    const { data, error } = await supabase.rpc("agent_execute_mutate_sql", {
      sql_query: sql,
    });

    if (error) {
      return { output: `SQL Error: ${error.message}`, isError: true };
    }

    const result = data as { row_count: number };
    return {
      output: `Success: ${result.row_count} row(s) affected.`,
      isError: false,
    };
  },
};
```

**Step 6: Create scratch_pad tools**

Create `trigger/ai/agent-tools/scratch-pad.ts`:

```typescript
import type { AgentTool } from "./types";

export const scratchPadReadTool: AgentTool = {
  name: "scratch_pad_read",
  description:
    "Read your current scratch pad notes for this conversation. Use this to review your plans and working notes.",
  parameters: {
    type: "object",
    properties: {},
    required: [],
  },
  requiresConfirmation: false,

  async execute(_input, context) {
    if (!context.scratchPad) {
      return { output: "(Scratch pad is empty)", isError: false };
    }
    return { output: context.scratchPad, isError: false };
  },
};

export const scratchPadWriteTool: AgentTool = {
  name: "scratch_pad_write",
  description:
    "Write or overwrite your scratch pad notes for this conversation. Use this to plan your approach, track intermediate results, or keep notes for later reference.",
  parameters: {
    type: "object",
    properties: {
      content: {
        type: "string",
        description: "The content to write to the scratch pad (overwrites existing content)",
      },
    },
    required: ["content"],
  },
  requiresConfirmation: false,

  async execute(input, context) {
    const content = input.content as string;
    context.onScratchPadUpdate(content);
    return { output: "Scratch pad updated.", isError: false };
  },
};
```

**Step 7: Create tool registry**

Create `trigger/ai/agent-tools/index.ts`:

```typescript
import type { AgentTool } from "./types";
import { toolToSchema } from "./types";
import { listTablesTool } from "./list-tables";
import { describeTableTool } from "./describe-table";
import { queryDatabaseTool } from "./query-database";
import { mutateDatabaseTool } from "./mutate-database";
import { scratchPadReadTool, scratchPadWriteTool } from "./scratch-pad";
import type { AgentToolSchema } from "@procraft/shared";

export type { AgentTool, ToolContext, ToolResult } from "./types";

const ALL_TOOLS: AgentTool[] = [
  listTablesTool,
  describeTableTool,
  queryDatabaseTool,
  mutateDatabaseTool,
  scratchPadReadTool,
  scratchPadWriteTool,
];

const toolMap = new Map<string, AgentTool>(ALL_TOOLS.map((t) => [t.name, t]));

export function getTools(): AgentTool[] {
  return ALL_TOOLS;
}

export function getTool(name: string): AgentTool | undefined {
  return toolMap.get(name);
}

export function getToolSchemas(): AgentToolSchema[] {
  return ALL_TOOLS.map(toolToSchema);
}
```

**Step 8: Commit**

```bash
git add trigger/ai/agent-tools/
git commit -m "feat(ai): add built-in agent tools (database + scratch pad)"
```

---

## Task 7: Database RPC Functions for SQL Execution

**Files:**
- Create: `supabase/migrations/20260306000001_create_agent_sql_functions.sql`

**Step 1: Create the migration**

Create `supabase/migrations/20260306000001_create_agent_sql_functions.sql`:

```sql
-- Read-only SQL execution for agent tools.
-- SECURITY DEFINER so the function can read information_schema and data tables.
-- Only admins can call this function (checked at start).
CREATE OR REPLACE FUNCTION agent_execute_readonly_sql(sql_query TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  result JSONB;
  row_data JSONB;
  rows JSONB := '[]'::JSONB;
  row_count INTEGER := 0;
  rec RECORD;
BEGIN
  -- Only admins can execute
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Permission denied: admin role required';
  END IF;

  -- Execute within a read-only transaction
  SET LOCAL default_transaction_read_only = on;

  FOR rec IN EXECUTE sql_query
  LOOP
    rows := rows || to_jsonb(rec);
    row_count := row_count + 1;
  END LOOP;

  RETURN jsonb_build_object('rows', rows, 'row_count', row_count);
END;
$$;

-- Write SQL execution for agent tools (INSERT/UPDATE/DELETE only).
-- SECURITY DEFINER with admin check.
CREATE OR REPLACE FUNCTION agent_execute_mutate_sql(sql_query TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  affected INTEGER;
  upper_sql TEXT;
BEGIN
  -- Only admins can execute
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Permission denied: admin role required';
  END IF;

  -- Validate statement type
  upper_sql := upper(trim(sql_query));
  IF upper_sql NOT LIKE 'INSERT%' AND upper_sql NOT LIKE 'UPDATE%' AND upper_sql NOT LIKE 'DELETE%' THEN
    RAISE EXCEPTION 'Only INSERT, UPDATE, and DELETE statements are allowed';
  END IF;

  -- Block dangerous keywords
  IF upper_sql LIKE '%DROP %' OR upper_sql LIKE '%TRUNCATE %' OR upper_sql LIKE '%ALTER %'
     OR upper_sql LIKE '%CREATE %' OR upper_sql LIKE '%GRANT %' OR upper_sql LIKE '%REVOKE %' THEN
    RAISE EXCEPTION 'Statement contains blocked keywords';
  END IF;

  EXECUTE sql_query;
  GET DIAGNOSTICS affected = ROW_COUNT;

  RETURN jsonb_build_object('row_count', affected);
END;
$$;
```

**Step 2: Apply migration**

Run: `npx supabase db push --local`
Expected: Functions created successfully.

**Step 3: Commit**

```bash
git add supabase/migrations/20260306000001_create_agent_sql_functions.sql
git commit -m "feat(db): add agent SQL execution RPC functions"
```

---

## Task 8: Agent Event Stream Definition

**Files:**
- Create: `trigger/ai/agent-streams.ts`

**Step 1: Create the stream**

Create `trigger/ai/agent-streams.ts`:

```typescript
import { streams } from "@trigger.dev/sdk";

/**
 * Realtime stream for agent events.
 * Events are JSON-stringified AgentEvent objects.
 */
export const agentEventStream = streams.define<string>({
  id: "agent-events",
});
```

**Step 2: Commit**

```bash
git add trigger/ai/agent-streams.ts
git commit -m "feat(ai): add agent event Realtime stream definition"
```

---

## Task 9: Agent Loop — Trigger.dev Task

**Files:**
- Create: `trigger/ai/agent.ts`

**Step 1: Create the agent task**

Create `trigger/ai/agent.ts`:

```typescript
import { task, wait } from "@trigger.dev/sdk";
import { createClient } from "@supabase/supabase-js";
import type { AgentTaskPayload, AgentEvent, AgentMessage } from "@procraft/shared";
import { getModelDefinition } from "@procraft/shared";
import { initProviders, getProviderForModel } from "./registry";
import { logUsage } from "./usage";
import { agentEventStream } from "./agent-streams";
import { getTools, getTool, getToolSchemas } from "./agent-tools";
import type { ToolContext } from "./agent-tools";

const MAX_ITERATIONS = 20;

const DEFAULT_SYSTEM_PROMPT = `You are an AI assistant with access to this application's database.
You can query data, inspect schema, and make changes when asked.

When approaching a task:
1. Use your scratch pad to plan before acting
2. Inspect the schema first if you're unsure what tables/columns exist
3. For read operations, query directly
4. For write operations, explain what you're about to do — the user will be asked to confirm

Be concise in your responses. Show data in tables when appropriate.
If a query returns many rows, summarize the key findings.`;

function emit(event: AgentEvent) {
  agentEventStream.append(JSON.stringify(event));
}

export const aiAgent = task({
  id: "ai-agent",
  maxDuration: 300, // 5 minutes — agent loops can be long
  run: async (payload: AgentTaskPayload) => {
    initProviders();

    const supabase = createClient(
      process.env.SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    );

    // 1. Load conversation
    const { data: conversation, error: convError } = await supabase
      .from("agent_conversations")
      .select("*")
      .eq("id", payload.conversationId)
      .single();

    if (convError || !conversation) {
      emit({ type: "error", message: "Conversation not found" });
      emit({ type: "done" });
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

    // Add user message to history for LLM context
    history.push(userMsg as AgentMessage);

    // 5. Resolve system prompt
    let systemPrompt = conversation.system_prompt;
    if (!systemPrompt) {
      // Try global setting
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
      onScratchPadUpdate: (content: string) => {
        scratchPad = content;
        emit({ type: "scratch_pad", content });
      },
    };

    // 7. Get provider and tools
    const provider = getProviderForModel(payload.model);
    const toolSchemas = getToolSchemas();
    const allTools = getTools();

    if (!provider.streamWithTools || !provider.formatMessagesWithTools) {
      emit({ type: "error", message: "Selected model does not support tool calling" });
      emit({ type: "done" });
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

      // Call LLM with tools
      const llmStream = provider.streamWithTools(
        {
          model: payload.model,
          messages: [], // Unused — formatMessagesWithTools builds the real messages
          systemPrompt,
          temperature: getModelDefinition(payload.model).defaults.temperature,
          maxTokens: getModelDefinition(payload.model).defaults.maxTokens,
        },
        toolSchemas,
      );

      // Actually, we need to pass the formatted messages to the provider.
      // The current interface uses config.messages, but for tool calling we need
      // provider-formatted messages. Let's adjust: pass formatted messages as the
      // config.messages field (the provider will use them directly).

      // Re-approach: the streamWithTools method receives an AIModelConfig.
      // We'll put formatted messages into a special field or adapt the provider.
      // Simpler: put formatted messages directly into config.messages and have
      // streamWithTools use them as-is (since they're already in provider format).

      // For the Anthropic provider, messages in config.messages are the simple
      // AIMessage[] format. But for tool calling, we need the rich format from
      // formatMessagesWithTools. Let's pass them via a wrapper.

      // Cleanest approach: call streamWithTools with config that has
      // the raw simple messages, and let the provider use formatMessagesWithTools
      // internally. But the provider doesn't have access to the AgentMessage history.

      // Best approach: pass formatted messages through config.messages as `any`.
      // The streamWithTools implementation in each provider will use config.messages
      // directly (they're already in the right format for that provider).

      const config = {
        model: payload.model,
        messages: formattedMessages as any,
        systemPrompt,
        temperature: getModelDefinition(payload.model).defaults.temperature,
        maxTokens: getModelDefinition(payload.model).defaults.maxTokens,
      };

      let hasToolCalls = false;
      let textContent = "";

      for await (const event of provider.streamWithTools(config, toolSchemas)) {
        if (event.type === "text") {
          textContent += event.content;
          emit({ type: "text", content: event.content, done: false });
        } else if (event.type === "thinking") {
          emit({ type: "thinking", content: event.content });
          // Save thinking message
          newMessages.push({
            type: "thinking",
            role: "assistant",
            content: event.content,
            metadata: {},
          });
        } else if (event.type === "tool_call") {
          hasToolCalls = true;

          emit({ type: "tool_call", id: event.id, name: event.name, input: event.input });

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
            emit({ type: "tool_result", toolCallId: event.id, output: errorResult, isError: true });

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
            // Create waitpoint token
            const token = await wait.createToken({
              timeout: "1h",
              tags: [`conversation:${payload.conversationId}`, `user:${payload.userId}`],
            });

            emit({
              type: "confirmation_request",
              toolCallId: event.id,
              tokenId: token.id,
              name: event.name,
              input: event.input,
            });

            // Wait for user response (task checkpoints — free while waiting)
            const result = await wait.forToken<{ approved: boolean }>(token.id);

            if (!result.ok || !result.output?.approved) {
              toolOutput = "User denied this action.";
              toolError = false; // Not an error, just a denial
              emit({ type: "tool_result", toolCallId: event.id, output: toolOutput, isError: false });
            } else {
              // User approved — execute
              try {
                toolContext.scratchPad = scratchPad;
                const execResult = await tool.execute(event.input, toolContext);
                toolOutput = execResult.output;
                toolError = execResult.isError;
              } catch (e) {
                toolOutput = `Execution error: ${e instanceof Error ? e.message : String(e)}`;
                toolError = true;
              }
              emit({ type: "tool_result", toolCallId: event.id, output: toolOutput, isError: toolError });
            }
          } else {
            // Auto-execute
            try {
              toolContext.scratchPad = scratchPad;
              const execResult = await tool.execute(event.input, toolContext);
              toolOutput = execResult.output;
              toolError = execResult.isError;
            } catch (e) {
              toolOutput = `Execution error: ${e instanceof Error ? e.message : String(e)}`;
              toolError = true;
            }
            emit({ type: "tool_result", toolCallId: event.id, output: toolOutput, isError: toolError });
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
          // Log usage
          if (event.usage && payload.userId) {
            await logUsage(payload.userId, event.usage);
          }
        }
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

      // Otherwise, loop back for the next LLM call with updated history
    }

    if (iterations >= MAX_ITERATIONS) {
      emit({ type: "error", message: "Agent reached maximum iteration limit (20)" });
    }

    // 9. Persist all new messages to DB
    if (newMessages.length > 0) {
      let persistOrder = (existingMessages?.length ?? 0) + 1; // After user message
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

    emit({ type: "text", content: "", done: true });
    emit({ type: "done" });

    return { finalContent };
  },
});
```

**Step 2: Verify the task can be loaded**

Run: `npm run dev:trigger`
Expected: Trigger.dev dev server starts, lists `ai-agent` among registered tasks.

**Step 3: Commit**

```bash
git add trigger/ai/agent.ts trigger/ai/agent-streams.ts
git commit -m "feat(ai): implement ai-agent Trigger.dev task with tool loop and confirmations"
```

---

## Task 10: Server Actions — Agent

**Files:**
- Create: `apps/web/src/features/ai/agent-actions.ts`

**Step 1: Create server actions**

Create `apps/web/src/features/ai/agent-actions.ts`:

```typescript
"use server";

import { auth, tasks, wait } from "@trigger.dev/sdk";
import type { AgentTaskPayload } from "@procraft/shared";
import { createClient } from "@/lib/supabase/server";

interface StartAgentTurnResult {
  runId: string;
  publicAccessToken: string;
  conversationId: string;
}

export async function startAgentTurn(payload: {
  conversationId?: string;
  message: string;
  model: string;
}): Promise<StartAgentTurnResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) throw new Error("Not authenticated");

  let conversationId = payload.conversationId;

  // Create conversation if new
  if (!conversationId) {
    const { data: conversation, error } = await supabase
      .from("agent_conversations")
      .insert({
        user_id: user.id,
        model: payload.model,
      })
      .select("id")
      .single();

    if (error || !conversation) {
      throw new Error("Failed to create conversation");
    }
    conversationId = conversation.id;
  }

  const taskPayload: AgentTaskPayload = {
    conversationId,
    message: payload.message,
    model: payload.model,
    userId: user.id,
  };

  const handle = await tasks.trigger("ai-agent", taskPayload);

  const publicToken = await auth.createPublicToken({
    scopes: {
      read: { runs: [handle.id] },
    },
    expirationTime: "2h",
  });

  return {
    runId: handle.id,
    publicAccessToken: publicToken,
    conversationId,
  };
}

export async function confirmToolCall(tokenId: string, approved: boolean): Promise<void> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) throw new Error("Not authenticated");

  await wait.completeToken<{ approved: boolean }>(tokenId, { approved });
}
```

**Step 2: Commit**

```bash
git add apps/web/src/features/ai/agent-actions.ts
git commit -m "feat(ai): add agent server actions (startAgentTurn, confirmToolCall)"
```

---

## Task 11: Agent Queries — Load Conversations & Messages

**Files:**
- Create: `apps/web/src/features/ai/agent-queries.ts`

**Step 1: Create query functions**

Create `apps/web/src/features/ai/agent-queries.ts`:

```typescript
import { createClient } from "@/lib/supabase/server";
import type { AgentConversation, AgentMessage } from "@procraft/shared";

export async function getConversations(): Promise<AgentConversation[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("agent_conversations")
    .select("*")
    .order("updated_at", { ascending: false });

  if (error) return [];

  return (data ?? []).map((c: any) => ({
    id: c.id,
    userId: c.user_id,
    title: c.title,
    model: c.model,
    systemPrompt: c.system_prompt,
    scratchPad: c.scratch_pad,
    createdAt: c.created_at,
    updatedAt: c.updated_at,
  }));
}

export async function getConversationMessages(
  conversationId: string
): Promise<AgentMessage[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("agent_messages")
    .select("*")
    .eq("conversation_id", conversationId)
    .order("sort_order", { ascending: true });

  if (error) return [];

  return (data ?? []).map((m: any) => ({
    id: m.id,
    conversationId: m.conversation_id,
    type: m.type,
    role: m.role,
    content: m.content,
    metadata: m.metadata,
    sortOrder: m.sort_order,
    createdAt: m.created_at,
  }));
}

export async function deleteConversation(conversationId: string): Promise<void> {
  const supabase = await createClient();
  await supabase
    .from("agent_conversations")
    .delete()
    .eq("id", conversationId);
}
```

**Step 2: Commit**

```bash
git add apps/web/src/features/ai/agent-queries.ts
git commit -m "feat(ai): add agent conversation queries"
```

---

## Task 12: Client Hook — useAgentStream

**Files:**
- Create: `apps/web/src/features/ai/use-agent-stream.ts`

**Step 1: Create the hook**

Create `apps/web/src/features/ai/use-agent-stream.ts`:

```typescript
"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useRealtimeRunWithStreams } from "@trigger.dev/react-hooks";
import type { AgentEvent } from "@procraft/shared";
import { startAgentTurn, confirmToolCall } from "./agent-actions";

interface UseAgentStreamOptions {
  model: string;
}

export interface AgentStreamState {
  events: AgentEvent[];
  isRunning: boolean;
  error: string | null;
  conversationId: string | null;
  send: (message: string, conversationId?: string) => Promise<void>;
  approve: (tokenId: string) => Promise<void>;
  deny: (tokenId: string) => Promise<void>;
  reset: () => void;
}

export function useAgentStream(options: UseAgentStreamOptions): AgentStreamState {
  const [events, setEvents] = useState<AgentEvent[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [runInfo, setRunInfo] = useState<{
    runId: string;
    accessToken: string;
  } | null>(null);

  // Track which events we've already processed
  const processedCountRef = useRef(0);

  const { run, streams } = useRealtimeRunWithStreams<
    any,
    { "agent-events": string }
  >(runInfo?.runId ?? "", {
    accessToken: runInfo?.accessToken ?? "",
    enabled: !!runInfo,
  });

  const parts = streams?.["agent-events"] ?? [];

  // Process new stream events
  useEffect(() => {
    if (!parts || parts.length === 0) return;

    // Only process new parts since last render
    if (parts.length <= processedCountRef.current) return;

    const newParts = parts.slice(processedCountRef.current);
    processedCountRef.current = parts.length;

    const newEvents: AgentEvent[] = [];
    for (const part of newParts) {
      try {
        newEvents.push(JSON.parse(part));
      } catch {
        // Skip malformed events
      }
    }

    if (newEvents.length > 0) {
      setEvents((prev) => [...prev, ...newEvents]);

      // Check for terminal events
      const lastEvent = newEvents[newEvents.length - 1];
      if (lastEvent.type === "done") {
        setIsRunning(false);
      }
      if (lastEvent.type === "error") {
        setError((lastEvent as any).message);
      }
    }
  }, [parts]);

  // Fallback: run completion
  useEffect(() => {
    if (!run) return;
    if (run.isCompleted || run.isFailed || run.isCancelled) {
      setIsRunning(false);
      if (run.isFailed || run.isCancelled) {
        setError("Agent task failed");
      }
    }
  }, [run?.status]);

  const send = useCallback(
    async (message: string, existingConversationId?: string) => {
      setIsRunning(true);
      setError(null);
      setEvents([]);
      processedCountRef.current = 0;

      try {
        const result = await startAgentTurn({
          conversationId: existingConversationId ?? conversationId ?? undefined,
          message,
          model: options.model,
        });

        setConversationId(result.conversationId);
        setRunInfo({
          runId: result.runId,
          accessToken: result.publicAccessToken,
        });
      } catch (e) {
        setIsRunning(false);
        setError(e instanceof Error ? e.message : "Failed to start agent");
      }
    },
    [options.model, conversationId]
  );

  const approve = useCallback(async (tokenId: string) => {
    try {
      await confirmToolCall(tokenId, true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to confirm");
    }
  }, []);

  const deny = useCallback(async (tokenId: string) => {
    try {
      await confirmToolCall(tokenId, false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to deny");
    }
  }, []);

  const reset = useCallback(() => {
    setEvents([]);
    setIsRunning(false);
    setError(null);
    setConversationId(null);
    setRunInfo(null);
    processedCountRef.current = 0;
  }, []);

  return { events, isRunning, error, conversationId, send, approve, deny, reset };
}
```

**Step 2: Commit**

```bash
git add apps/web/src/features/ai/use-agent-stream.ts
git commit -m "feat(ai): add useAgentStream hook for agent event subscription"
```

---

## Task 13: UI Components — Agent Chat

**Files:**
- Create: `apps/web/src/app/(dashboard)/admin/playground/agent-step.tsx`
- Create: `apps/web/src/app/(dashboard)/admin/playground/confirmation-step.tsx`
- Create: `apps/web/src/app/(dashboard)/admin/playground/agent-message.tsx`
- Create: `apps/web/src/app/(dashboard)/admin/playground/conversation-sidebar.tsx`
- Create: `apps/web/src/app/(dashboard)/admin/playground/agent-chat.tsx`
- Modify: `apps/web/src/app/(dashboard)/admin/playground/page.tsx`
- Delete: `apps/web/src/app/(dashboard)/admin/playground/playground-chat.tsx`
- Delete: `apps/web/src/app/(dashboard)/admin/playground/diffusion-text.tsx`

This is the largest task. Build each component bottom-up.

**Step 1: Create AgentStep (collapsible step)**

Create `apps/web/src/app/(dashboard)/admin/playground/agent-step.tsx`:

```tsx
"use client";

import { useState } from "react";
import { ChevronRight, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

interface AgentStepProps {
  icon: React.ReactNode;
  label: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
  loading?: boolean;
}

export function AgentStep({ icon, label, children, defaultOpen = false, loading = false }: AgentStepProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="my-2">
      <button
        onClick={() => setOpen(!open)}
        className="flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground transition-colors w-full text-left"
      >
        <ChevronRight className={cn("h-3 w-3 transition-transform", open && "rotate-90")} />
        {icon}
        <span>{label}</span>
        {loading && <Loader2 className="h-3 w-3 animate-spin ml-auto" />}
      </button>
      {open && (
        <div className="ml-5 mt-1 text-xs text-muted-foreground border-l pl-3 py-1">
          {children}
        </div>
      )}
    </div>
  );
}
```

**Step 2: Create ConfirmationStep**

Create `apps/web/src/app/(dashboard)/admin/playground/confirmation-step.tsx`:

```tsx
"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ShieldAlert } from "lucide-react";

interface ConfirmationStepProps {
  name: string;
  input: Record<string, unknown>;
  tokenId: string;
  onApprove: (tokenId: string) => Promise<void>;
  onDeny: (tokenId: string) => Promise<void>;
}

export function ConfirmationStep({ name, input, tokenId, onApprove, onDeny }: ConfirmationStepProps) {
  const [responded, setResponded] = useState(false);
  const [response, setResponse] = useState<"approved" | "denied" | null>(null);

  const handleApprove = async () => {
    setResponded(true);
    setResponse("approved");
    await onApprove(tokenId);
  };

  const handleDeny = async () => {
    setResponded(true);
    setResponse("denied");
    await onDeny(tokenId);
  };

  return (
    <div className="my-2 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3">
      <div className="flex items-center gap-2 text-sm font-medium text-amber-600 dark:text-amber-400">
        <ShieldAlert className="h-4 w-4" />
        Agent wants to: {name}
      </div>
      <pre className="mt-2 text-xs text-muted-foreground whitespace-pre-wrap overflow-x-auto max-h-40 overflow-y-auto">
        {JSON.stringify(input, null, 2)}
      </pre>
      {!responded ? (
        <div className="mt-3 flex gap-2">
          <Button size="sm" onClick={handleApprove}>
            Approve
          </Button>
          <Button size="sm" variant="outline" onClick={handleDeny}>
            Deny
          </Button>
        </div>
      ) : (
        <div className={cn(
          "mt-2 text-xs font-medium",
          response === "approved" ? "text-green-600 dark:text-green-400" : "text-muted-foreground"
        )}>
          {response === "approved" ? "Approved" : "Denied"}
        </div>
      )}
    </div>
  );
}

function cn(...classes: (string | false | undefined)[]) {
  return classes.filter(Boolean).join(" ");
}
```

Wait — `cn` is already imported from `@/lib/utils` in the project. Fix the import:

Replace the confirmation-step file — remove the local `cn` function and add the import at the top:

```tsx
"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ShieldAlert } from "lucide-react";
import { cn } from "@/lib/utils";

interface ConfirmationStepProps {
  name: string;
  input: Record<string, unknown>;
  tokenId: string;
  onApprove: (tokenId: string) => Promise<void>;
  onDeny: (tokenId: string) => Promise<void>;
}

export function ConfirmationStep({ name, input, tokenId, onApprove, onDeny }: ConfirmationStepProps) {
  const [responded, setResponded] = useState(false);
  const [response, setResponse] = useState<"approved" | "denied" | null>(null);

  const handleApprove = async () => {
    setResponded(true);
    setResponse("approved");
    await onApprove(tokenId);
  };

  const handleDeny = async () => {
    setResponded(true);
    setResponse("denied");
    await onDeny(tokenId);
  };

  return (
    <div className="my-2 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3">
      <div className="flex items-center gap-2 text-sm font-medium text-amber-600 dark:text-amber-400">
        <ShieldAlert className="h-4 w-4" />
        Agent wants to: {name}
      </div>
      <pre className="mt-2 text-xs text-muted-foreground whitespace-pre-wrap overflow-x-auto max-h-40 overflow-y-auto">
        {JSON.stringify(input, null, 2)}
      </pre>
      {!responded ? (
        <div className="mt-3 flex gap-2">
          <Button size="sm" onClick={handleApprove}>
            Approve
          </Button>
          <Button size="sm" variant="outline" onClick={handleDeny}>
            Deny
          </Button>
        </div>
      ) : (
        <p className={cn(
          "mt-2 text-xs font-medium",
          response === "approved" ? "text-green-600 dark:text-green-400" : "text-muted-foreground"
        )}>
          {response === "approved" ? "Approved" : "Denied"}
        </p>
      )}
    </div>
  );
}
```

**Step 3: Create AgentMessage renderer**

Create `apps/web/src/app/(dashboard)/admin/playground/agent-message.tsx`:

```tsx
"use client";

import { Bot, User, Brain, Database, Wrench, StickyNote, AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { AgentStep } from "./agent-step";
import { ConfirmationStep } from "./confirmation-step";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { AgentEvent } from "@procraft/shared";

interface AgentMessageProps {
  event: AgentEvent;
  onApprove: (tokenId: string) => Promise<void>;
  onDeny: (tokenId: string) => Promise<void>;
  // For grouped tool_call + tool_result
  result?: AgentEvent;
}

export function AgentMessage({ event, onApprove, onDeny, result }: AgentMessageProps) {
  if (event.type === "thinking") {
    return (
      <AgentStep icon={<Brain className="h-3 w-3" />} label="Thinking...">
        <p className="whitespace-pre-wrap">{event.content}</p>
      </AgentStep>
    );
  }

  if (event.type === "tool_call") {
    const hasResult = result?.type === "tool_result";
    return (
      <AgentStep
        icon={<Database className="h-3 w-3" />}
        label={`Used: ${event.name}`}
        loading={!hasResult}
      >
        <div className="space-y-2">
          <div>
            <span className="font-medium">Input:</span>
            <pre className="mt-1 whitespace-pre-wrap overflow-x-auto">{JSON.stringify(event.input, null, 2)}</pre>
          </div>
          {hasResult && result.type === "tool_result" && (
            <div>
              <span className={cn("font-medium", result.isError && "text-destructive")}>
                {result.isError ? "Error:" : "Result:"}
              </span>
              <pre className="mt-1 whitespace-pre-wrap overflow-x-auto max-h-60 overflow-y-auto">
                {result.output}
              </pre>
            </div>
          )}
        </div>
      </AgentStep>
    );
  }

  if (event.type === "confirmation_request") {
    return (
      <ConfirmationStep
        name={event.name}
        input={event.input}
        tokenId={event.tokenId}
        onApprove={onApprove}
        onDeny={onDeny}
      />
    );
  }

  if (event.type === "scratch_pad") {
    return (
      <AgentStep icon={<StickyNote className="h-3 w-3" />} label="Updated scratch pad">
        <pre className="whitespace-pre-wrap">{event.content}</pre>
      </AgentStep>
    );
  }

  if (event.type === "error") {
    return (
      <div className="flex items-center gap-2 text-sm text-destructive my-2">
        <AlertCircle className="h-4 w-4" />
        {event.message}
      </div>
    );
  }

  // text and done events are handled by the parent (AgentChat) which
  // accumulates text into a single assistant message bubble
  return null;
}
```

**Step 4: Create ConversationSidebar**

Create `apps/web/src/app/(dashboard)/admin/playground/conversation-sidebar.tsx`:

```tsx
"use client";

import { Button } from "@/components/ui/button";
import { MessageSquare, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { AgentConversation } from "@procraft/shared";

interface ConversationSidebarProps {
  conversations: AgentConversation[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
}

export function ConversationSidebar({ conversations, activeId, onSelect, onDelete }: ConversationSidebarProps) {
  if (conversations.length === 0) {
    return (
      <div className="text-center text-xs text-muted-foreground py-8">
        No conversations yet
      </div>
    );
  }

  return (
    <div className="space-y-1">
      {conversations.map((conv) => (
        <div
          key={conv.id}
          className={cn(
            "group flex items-center gap-2 rounded-lg px-3 py-2 text-sm cursor-pointer hover:bg-accent transition-colors",
            activeId === conv.id && "bg-accent"
          )}
          onClick={() => onSelect(conv.id)}
        >
          <MessageSquare className="h-4 w-4 shrink-0 text-muted-foreground" />
          <span className="truncate flex-1">
            {conv.title ?? "New conversation"}
          </span>
          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6 opacity-0 group-hover:opacity-100 shrink-0"
            onClick={(e) => {
              e.stopPropagation();
              onDelete(conv.id);
            }}
          >
            <Trash2 className="h-3 w-3" />
          </Button>
        </div>
      ))}
    </div>
  );
}
```

**Step 5: Create AgentChat (main component)**

Create `apps/web/src/app/(dashboard)/admin/playground/agent-chat.tsx`:

```tsx
"use client";

import { useState, useRef, useEffect, useCallback, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Send, RotateCcw, Bot, User, Loader2, PanelLeftClose, PanelLeft } from "lucide-react";
import { cn } from "@/lib/utils";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { AI_MODELS } from "@procraft/shared";
import type { AgentEvent, AgentConversation, AgentMessage as AgentMessageType } from "@procraft/shared";
import { useAgentStream } from "@/features/ai/use-agent-stream";
import { AgentMessage } from "./agent-message";
import { ConversationSidebar } from "./conversation-sidebar";
import { getConversationMessages, deleteConversation } from "@/features/ai/agent-queries";

interface AgentChatProps {
  initialConversations: AgentConversation[];
}

export function AgentChat({ initialConversations }: AgentChatProps) {
  const [conversations, setConversations] = useState(initialConversations);
  const [input, setInput] = useState("");
  const [model, setModel] = useState("claude-sonnet-4-6");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [loadedMessages, setLoadedMessages] = useState<AgentMessageType[]>([]);
  const [isPending, startTransition] = useTransition();
  const scrollRef = useRef<HTMLDivElement>(null);

  const { events, isRunning, error, conversationId, send, approve, deny, reset } =
    useAgentStream({ model });

  // Accumulate streamed text into a single string
  const streamedText = events
    .filter((e): e is Extract<AgentEvent, { type: "text" }> => e.type === "text")
    .map((e) => e.content)
    .join("");

  const scrollToBottom = useCallback(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [events, streamedText, scrollToBottom]);

  const handleSubmit = async () => {
    const trimmed = input.trim();
    if (!trimmed || isRunning) return;
    setInput("");
    await send(trimmed, conversationId ?? undefined);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleNewChat = () => {
    reset();
    setLoadedMessages([]);
  };

  const handleSelectConversation = (id: string) => {
    reset();
    // Load messages for selected conversation
    startTransition(async () => {
      const messages = await getConversationMessages(id);
      setLoadedMessages(messages);
      // Set conversationId in hook by sending a dummy — actually, we need
      // a way to set conversationId without sending. For now, just display.
      // The user can send a new message to continue the conversation.
    });
  };

  const handleDeleteConversation = (id: string) => {
    startTransition(async () => {
      await deleteConversation(id);
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (conversationId === id) {
        handleNewChat();
      }
    });
  };

  // Build display: loaded historical messages + current streaming events
  const displayEvents: AgentEvent[] = [];

  // Convert loaded messages to display events
  for (const msg of loadedMessages) {
    if (msg.type === "user") {
      // User messages displayed separately (not as AgentEvent)
    } else if (msg.type === "assistant") {
      displayEvents.push({ type: "text", content: msg.content, done: true });
    } else if (msg.type === "tool_call") {
      const meta = msg.metadata as any;
      displayEvents.push({
        type: "tool_call",
        id: meta.toolCallId ?? msg.id,
        name: meta.name ?? "unknown",
        input: meta.input ?? {},
      });
    } else if (msg.type === "tool_result") {
      const meta = msg.metadata as any;
      displayEvents.push({
        type: "tool_result",
        toolCallId: meta.toolCallId ?? "",
        output: msg.content,
        isError: meta.isError ?? false,
      });
    } else if (msg.type === "thinking") {
      displayEvents.push({ type: "thinking", content: msg.content });
    } else if (msg.type === "scratch_pad") {
      displayEvents.push({ type: "scratch_pad", content: msg.content });
    }
  }

  // Get user messages from loaded messages
  const userMessages = loadedMessages.filter((m) => m.type === "user");

  // Pair tool_call events with their tool_result
  function getToolResult(events: AgentEvent[], toolCallId: string): AgentEvent | undefined {
    return events.find(
      (e) => e.type === "tool_result" && (e as any).toolCallId === toolCallId
    );
  }

  // Non-text/done streaming events (steps)
  const streamingSteps = events.filter(
    (e) => e.type !== "text" && e.type !== "done"
  );

  return (
    <div className="flex h-[calc(100vh-12rem)]">
      {/* Sidebar */}
      {sidebarOpen && (
        <div className="w-64 border-r pr-4 mr-4 overflow-y-auto shrink-0 hidden lg:block">
          <ConversationSidebar
            conversations={conversations}
            activeId={conversationId}
            onSelect={handleSelectConversation}
            onDelete={handleDeleteConversation}
          />
        </div>
      )}

      {/* Main chat area */}
      <div className="flex flex-1 flex-col min-w-0">
        {/* Toolbar */}
        <div className="flex items-center gap-2 border-b pb-4">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="hidden lg:flex"
          >
            {sidebarOpen ? <PanelLeftClose className="h-4 w-4" /> : <PanelLeft className="h-4 w-4" />}
          </Button>

          <Select value={model} onValueChange={setModel} disabled={isRunning}>
            <SelectTrigger className="w-[220px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.values(AI_MODELS).map((m) => (
                <SelectItem key={m.id} value={m.id}>
                  {m.displayName}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button variant="outline" size="sm" onClick={handleNewChat}>
            <RotateCcw className="mr-2 h-4 w-4" />
            New Chat
          </Button>
        </div>

        {/* Messages */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto py-4">
          {loadedMessages.length === 0 && events.length === 0 ? (
            <div className="flex h-full items-center justify-center text-muted-foreground">
              <div className="text-center">
                <Bot className="mx-auto h-12 w-12 mb-4 opacity-50" />
                <p className="text-lg font-medium">AI Agent</p>
                <p className="text-sm">
                  Send a message to start. The agent can query and modify the database.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-4 px-1">
              {/* Historical messages */}
              {userMessages.map((msg, i) => {
                // Find the display events between this user message and the next
                const nextUserIdx = userMessages[i + 1]?.sortOrder ?? Infinity;
                const relevantEvents = displayEvents.filter((_, idx) => {
                  // This is a simplification — in practice we'd track sort orders
                  return true;
                });

                return (
                  <div key={msg.id}>
                    {/* User message */}
                    <div className="flex gap-3 justify-end">
                      <div className="max-w-[80%] rounded-lg px-4 py-2 text-sm bg-primary text-primary-foreground">
                        <pre className="whitespace-pre-wrap font-sans">{msg.content}</pre>
                      </div>
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-secondary">
                        <User className="h-4 w-4" />
                      </div>
                    </div>
                  </div>
                );
              })}

              {/* Historical agent responses (simplified: show all non-user events) */}
              {displayEvents.map((event, i) => {
                if (event.type === "tool_call") {
                  const result = getToolResult(displayEvents, (event as any).id);
                  return (
                    <AgentMessage key={i} event={event} result={result} onApprove={approve} onDeny={deny} />
                  );
                }
                if (event.type === "tool_result") return null; // Rendered with tool_call
                if (event.type === "text" && event.done) {
                  return (
                    <div key={i} className="flex gap-3 justify-start">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10">
                        <Bot className="h-4 w-4 text-primary" />
                      </div>
                      <div className="max-w-[80%] rounded-lg px-4 py-2 text-sm bg-muted">
                        <div className="prose prose-sm dark:prose-invert max-w-none prose-p:my-1 prose-headings:my-2 prose-ul:my-1 prose-ol:my-1 prose-pre:my-2 prose-code:before:content-none prose-code:after:content-none">
                          <ReactMarkdown remarkPlugins={[remarkGfm]}>
                            {event.content}
                          </ReactMarkdown>
                        </div>
                      </div>
                    </div>
                  );
                }
                return <AgentMessage key={i} event={event} onApprove={approve} onDeny={deny} />;
              })}

              {/* Current turn: user message that was just sent */}
              {isRunning && events.length === 0 && (
                <div className="flex gap-3 justify-start">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10">
                    <Bot className="h-4 w-4 text-primary" />
                  </div>
                  <div className="max-w-[80%] rounded-lg px-4 py-2 text-sm bg-muted">
                    <Loader2 className="h-4 w-4 animate-spin" />
                  </div>
                </div>
              )}

              {/* Streaming steps (tool calls, thinking, confirmations) */}
              {streamingSteps.map((event, i) => {
                if (event.type === "tool_call") {
                  const result = getToolResult(events, (event as any).id);
                  return (
                    <AgentMessage key={`stream-${i}`} event={event} result={result} onApprove={approve} onDeny={deny} />
                  );
                }
                if (event.type === "tool_result") return null;
                return <AgentMessage key={`stream-${i}`} event={event} onApprove={approve} onDeny={deny} />;
              })}

              {/* Streaming text */}
              {streamedText && (
                <div className="flex gap-3 justify-start">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10">
                    <Bot className="h-4 w-4 text-primary" />
                  </div>
                  <div className="max-w-[80%] rounded-lg px-4 py-2 text-sm bg-muted">
                    <div className="prose prose-sm dark:prose-invert max-w-none prose-p:my-1 prose-headings:my-2 prose-ul:my-1 prose-ol:my-1 prose-pre:my-2 prose-code:before:content-none prose-code:after:content-none">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>
                        {streamedText}
                      </ReactMarkdown>
                    </div>
                  </div>
                </div>
              )}

              {error && (
                <div className="text-sm text-destructive px-1">
                  Error: {error}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Input */}
        <div className="border-t pt-4">
          <div className="flex gap-2">
            <Textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask the agent to do something... (Enter to send)"
              className="min-h-[44px] max-h-[200px] resize-none"
              rows={1}
              disabled={isRunning}
            />
            <Button
              onClick={handleSubmit}
              disabled={!input.trim() || isRunning}
              size="icon"
              className="h-[44px] w-[44px] shrink-0"
            >
              {isRunning ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
```

**Step 6: Update page.tsx**

Replace `apps/web/src/app/(dashboard)/admin/playground/page.tsx`:

```tsx
import { AgentChat } from "./agent-chat";
import { getConversations } from "@/features/ai/agent-queries";

export default async function PlaygroundPage() {
  const conversations = await getConversations();

  return (
    <div className="space-y-8">
      <div className="hidden md:block">
        <h1 className="text-3xl font-bold tracking-tight">AI Agent</h1>
        <p className="text-muted-foreground">
          An AI assistant that can query and modify your database.
        </p>
      </div>

      <AgentChat initialConversations={conversations} />
    </div>
  );
}
```

**Step 7: Delete old playground files**

Delete:
- `apps/web/src/app/(dashboard)/admin/playground/playground-chat.tsx`
- `apps/web/src/app/(dashboard)/admin/playground/diffusion-text.tsx`

**Step 8: Update nav.ts**

In `apps/web/src/lib/nav.ts`, update the pageRoutes entry for `/admin/playground`:

```typescript
// Change:
//   "/admin/playground": {
//     title: "Playground",
//     description: "Test Mercury2 diffusion language model",
//   },
// To:
  "/admin/playground": {
    title: "AI Agent",
    description: "AI assistant with database tools",
  },
```

**Step 9: Verify**

Run: `npm run dev:web` and `npm run dev:trigger` in separate terminals.
Navigate to `/admin/playground`.
Expected: New agent chat UI loads with model selector, empty state, and sidebar.

**Step 10: Commit**

```bash
git add apps/web/src/app/\(dashboard\)/admin/playground/
git add apps/web/src/lib/nav.ts
git rm apps/web/src/app/\(dashboard\)/admin/playground/playground-chat.tsx
git rm apps/web/src/app/\(dashboard\)/admin/playground/diffusion-text.tsx
git commit -m "feat(ai): replace playground with agent chat UI"
```

---

## Task 14: Update CLAUDE.md Documentation

**Files:**
- Modify: `apps/web/src/features/ai/CLAUDE.md`
- Modify: `CLAUDE.md` (root)

**Step 1: Update AI feature CLAUDE.md**

Replace `apps/web/src/features/ai/CLAUDE.md` with updated content that documents both the original streaming system and the new agent system. Add sections for:
- Agent actions (`agent-actions.ts`)
- Agent queries (`agent-queries.ts`)
- Agent stream hook (`use-agent-stream.ts`)
- How to add new tools
- Confirmation flow

**Step 2: Update root CLAUDE.md**

In the `## AI / LLM Integration` section of root `CLAUDE.md`, add a subsection:

```markdown
### Agent System

Agentic AI with database tools, durable execution, and human-in-the-loop confirmation:

- **Agent task:** `trigger/ai/agent.ts` — main loop (think-act-observe) with max 20 iterations
- **Agent tools:** `trigger/ai/agent-tools/` — list_tables, describe_table, query_database, mutate_database, scratch_pad_read/write
- **Agent streams:** `trigger/ai/agent-streams.ts` — Realtime event stream for UI
- **SQL execution:** `agent_execute_readonly_sql` and `agent_execute_mutate_sql` Postgres RPC functions (admin-only)
- **Server actions:** `apps/web/src/features/ai/agent-actions.ts` — startAgentTurn, confirmToolCall
- **Client hook:** `apps/web/src/features/ai/use-agent-stream.ts` — subscribes to agent events
- **UI:** `/admin/playground` — agent chat with expandable steps, confirmation prompts, conversation sidebar
- **Database:** `agent_conversations` + `agent_messages` tables with RLS

To add a new tool: create a file in `trigger/ai/agent-tools/`, implement the `AgentTool` interface, register it in `trigger/ai/agent-tools/index.ts`.
```

**Step 3: Commit**

```bash
git add apps/web/src/features/ai/CLAUDE.md CLAUDE.md
git commit -m "docs: update CLAUDE.md files with agent system documentation"
```

---

## Task 15: End-to-End Verification

**Step 1: Start all services**

Run: `npx supabase start` (if not running)
Run: `npx supabase db push --local` (apply all migrations)
Run: `npm run dev:all` (starts web + trigger)

**Step 2: Test basic agent flow**

1. Navigate to `/admin/playground`
2. Select "Claude Sonnet 4.6" model
3. Type: "List all tables in the database"
4. Verify: Agent uses `list_tables` tool (appears as collapsible step), then responds with a summary
5. Type: "Describe the profiles table"
6. Verify: Agent uses `describe_table` tool, shows column details

**Step 3: Test read query**

Type: "How many users are in the database?"
Verify: Agent uses `query_database` with a SELECT COUNT, shows result.

**Step 4: Test write confirmation**

Type: "Insert a test notification for me with title 'Hello from agent'"
Verify: Agent uses `mutate_database`, a confirmation prompt appears with the SQL. Click "Approve" and verify it executes.

**Step 5: Test denial**

Type: "Delete all notifications"
Verify: Confirmation prompt appears. Click "Deny". Agent responds acknowledging the denial.

**Step 6: Test conversation persistence**

Refresh the page. Verify the conversation appears in the sidebar. Click it to reload messages.

**Step 7: Final commit (if any fixes needed)**

```bash
git add -A
git commit -m "fix: agent system integration fixes"
```
