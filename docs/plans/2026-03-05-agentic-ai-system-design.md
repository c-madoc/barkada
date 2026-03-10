# Agentic AI System Design

## Overview

Transform the existing AI chat playground into a full agentic system where an AI assistant can autonomously interact with the application's database, plan and execute multi-step tasks, and maintain working memory — all with human-in-the-loop confirmation for dangerous operations.

## Goals

- General-purpose agent framework with extensible tool system
- Provider-agnostic: works with Anthropic (Claude) and Inception (Mercury 2) via their respective tool-calling APIs
- Durable execution via Trigger.dev with human-in-the-loop confirmation pauses
- Conversation persistence with scratch pad and future-ready for long-term RAG memory
- Clean chat UI with expandable steps for tool calls, thinking, and scratch pad updates

## Architecture

### Tool System

Each tool is a TypeScript object:

```typescript
interface AgentTool {
  name: string;
  description: string;
  parameters: JsonSchema;
  requiresConfirmation: boolean;
  execute: (input: any, context: ToolContext) => Promise<ToolResult>;
}

interface ToolContext {
  userId: string;
  conversationId: string;
  supabaseClient: SupabaseClient; // service role for mutations, read-only for queries
}

interface ToolResult {
  output: string;
  isError: boolean;
}
```

Provider-agnostic tool schema for LLM calls:

```typescript
interface AgentToolSchema {
  name: string;
  description: string;
  parameters: JsonSchema;
}
```

Common internal format for tool calls and results:

```typescript
interface AgentToolCall {
  id: string;
  name: string;
  input: Record<string, unknown>;
}

interface AgentToolResult {
  toolCallId: string;
  output: string;
  isError: boolean;
}
```

### Built-in Tools (v1)

| Tool | Description | Confirmation |
|------|-------------|-------------|
| `list_tables` | Returns all table names in the database | No |
| `describe_table` | Returns columns, types, constraints for a table | No |
| `query_database` | Executes read-only SQL (SELECT only) | No |
| `mutate_database` | Executes write SQL (INSERT/UPDATE/DELETE) | Yes |
| `scratch_pad_write` | Agent writes notes/plans to its scratch pad | No |
| `scratch_pad_read` | Agent reads its current scratch pad | No |

### Agent Loop (Trigger.dev Task)

Single durable task `ai-agent` that runs the full think-act-observe cycle:

```
ai-agent task(payload: { conversationId, message, model }):

  1. Load conversation history from DB
  2. Load scratch pad for this conversation
  3. Load tool definitions (with JSON schemas)
  4. Build messages array (system prompt + history + new user message)
  5. Call LLM with messages + tools via provider.streamWithTools()

  6. Parse response, stream events to client:

     a. TEXT content -> stream to client, append to assistant message

     b. THINKING/reasoning -> stream as "thinking" event

     c. TOOL CALL detected:
        - Stream "tool_call" event (name + input) to client
        - Check requiresConfirmation:

          YES -> create waitpoint token via wait.createToken()
              -> stream "confirmation_request" event to client
              -> await wait.forToken(tokenId)
              -> if approved: execute tool, stream result, continue loop
              -> if denied: feed "User denied this action" back to LLM

          NO  -> execute tool immediately
              -> stream "tool_result" event to client
              -> feed result back to LLM, continue loop

     d. STOP (no more tool calls) -> save full turn to DB, return

  7. Save all messages to DB
  8. Update scratch pad if modified
```

Max iteration limit: 20 tool calls per turn (prevents runaway loops).

### Event Stream Format

What the UI subscribes to via Trigger.dev Realtime Streams:

```typescript
type AgentEvent =
  | { type: "thinking"; content: string }
  | { type: "text"; content: string; done: boolean }
  | { type: "tool_call"; id: string; name: string; input: Record<string, unknown> }
  | { type: "tool_result"; toolCallId: string; output: string; isError: boolean }
  | { type: "confirmation_request"; toolCallId: string; tokenId: string; name: string; input: Record<string, unknown> }
  | { type: "scratch_pad"; content: string }
  | { type: "error"; message: string }
  | { type: "done" }
```

### Provider Abstraction

Extend the existing `AIProvider` interface:

```typescript
interface AIProvider {
  // Existing methods (unchanged)
  name: AIProviderName;
  streamMode: StreamMode;
  complete(config: AIModelConfig): Promise<AICompletionResult>;
  stream(config: AIModelConfig): AsyncIterable<AIStreamChunk>;

  // New method for agent loop
  streamWithTools(
    config: AIModelConfig,
    tools: AgentToolSchema[],
  ): AsyncIterable<AgentLLMEvent>;

  // Format messages including tool results for next LLM turn
  formatMessagesWithTools(messages: AgentMessage[]): any[];
}

type AgentLLMEvent =
  | { type: "text"; content: string }
  | { type: "thinking"; content: string }
  | { type: "tool_call"; id: string; name: string; input: Record<string, unknown> }
  | { type: "done"; usage: AIUsageInfo }
```

**Anthropic provider:** Converts `AgentToolSchema[]` to Anthropic `Tool[]` (with `input_schema`). Parses `content_block_start`/`content_block_delta` events, detects `tool_use` blocks. Formats tool results as `{ role: "user", content: [{ type: "tool_result", tool_use_id, content }] }`.

**Inception provider:** Converts `AgentToolSchema[]` to OpenAI-compatible `tools[]` (with `parameters`). Parses SSE chunks, detects `tool_calls` in delta. Formats tool results as `{ role: "tool", tool_call_id, content }`.

## Database Schema

### agent_conversations

```sql
CREATE TABLE agent_conversations (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  title           TEXT,
  model           TEXT NOT NULL,
  system_prompt   TEXT,
  scratch_pad     TEXT DEFAULT '',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_agent_conversations_user_id ON agent_conversations(user_id);
CREATE INDEX idx_agent_conversations_updated_at ON agent_conversations(updated_at DESC);

ALTER TABLE agent_conversations ENABLE ROW LEVEL SECURITY;

-- Users see own conversations
CREATE POLICY "users_own_conversations" ON agent_conversations
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- Admins see all
CREATE POLICY "admins_all_conversations" ON agent_conversations
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());
```

### agent_messages

```sql
CREATE TABLE agent_messages (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES agent_conversations(id) ON DELETE CASCADE,
  type            TEXT NOT NULL CHECK (type IN ('user', 'assistant', 'tool_call', 'tool_result', 'thinking', 'scratch_pad', 'confirmation')),
  role            TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'tool')),
  content         TEXT NOT NULL DEFAULT '',
  metadata        JSONB DEFAULT '{}',
  sort_order      INTEGER NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_agent_messages_conversation_id ON agent_messages(conversation_id);
CREATE INDEX idx_agent_messages_sort_order ON agent_messages(conversation_id, sort_order);

ALTER TABLE agent_messages ENABLE ROW LEVEL SECURITY;

-- Users see messages in their own conversations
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

-- Admins see all
CREATE POLICY "admins_all_messages" ON agent_messages
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());
```

## System Prompt

### Default (hardcoded, ships with template)

```
You are an AI assistant with access to this application's database.
You can query data, inspect schema, and make changes when asked.

When approaching a task:
1. Use your scratch pad to plan before acting
2. Inspect the schema first if you're unsure what tables/columns exist
3. For read operations, query directly
4. For write operations, explain what you're about to do — the user will be asked to confirm

Be concise in your responses. Show data in tables when appropriate.
If a query returns many rows, summarize the key findings.
```

### Hierarchy

1. Conversation-level `system_prompt` (if set) — highest priority
2. Global `app_settings` key `agent_system_prompt` (if set) — admin customizable
3. Hardcoded default above — fallback

### Security Boundaries

- `query_database` uses read-only connection (`SET TRANSACTION READ ONLY`)
- `mutate_database` uses service role but always requires user confirmation
- SQL statement blocklist: no `DROP`, `TRUNCATE`, `ALTER`, `CREATE`, `GRANT` — only `SELECT`, `INSERT`, `UPDATE`, `DELETE`
- Max iteration limit (20) prevents runaway agent loops
- Waitpoint tokens expire after 1 hour (abandoned confirmations don't block forever)

## UI Design

### Route

`/admin/playground` — replaces current playground entirely.

### Layout

- Toolbar: model selector, "New Chat" button
- Collapsible conversation sidebar showing past conversations
- Scrollable message area
- Input section at bottom (Enter to send, Shift+Enter for newline)

### Message Rendering by Type

| Type | Rendering |
|------|-----------|
| `user` | Chat bubble, right-aligned |
| `assistant` (text) | Chat bubble, left-aligned, markdown rendered |
| `thinking` | Collapsible step: "Thinking..." with muted reasoning text |
| `tool_call` + `tool_result` | Collapsible step: "Used: tool_name" with formatted input/output |
| `confirmation` | Expanded step with tool details + [Approve] [Deny] buttons |
| `scratch_pad` | Collapsible step: "Updated scratch pad" with content |
| `error` | Red inline error message |

### Streaming Behavior

- Text streams word-by-word (append mode)
- Tool calls appear as soon as LLM emits them, spinner until result
- Confirmation requests appear immediately and visually block progress
- Diffusion text visualization preserved for Mercury models (replace mode applies to text chunks between tool calls)

## Future Extensions (Not in v1)

- **Long-term memory:** `agent_memory` table with `pgvector` embeddings, `search_memory`/`save_memory` tools, embedding model integration
- **Named agents/personas:** Multiple agent configurations with different tool sets and system prompts
- **Fetch URL tool:** HTTP GET for external data retrieval
- **Server action tools:** Wrap existing server actions (createBlogPost, sendInvite, etc.) as agent tools
- **Send notification tool:** Agent can notify users
- **Mobile agent UI:** Expose agent conversations in the mobile app
- **Conversation branching:** Fork a conversation from any point
- **Tool creation UI:** Admin interface for defining custom tools at runtime

## File Structure (Planned)

```
packages/shared/src/ai/
  agent-types.ts              # AgentEvent, AgentToolCall, AgentToolResult, etc.

trigger/ai/
  agent.ts                    # ai-agent task (main loop)
  agent-tools/
    index.ts                  # tool registry, getTools()
    list-tables.ts            # list_tables tool
    describe-table.ts         # describe_table tool
    query-database.ts         # query_database tool
    mutate-database.ts        # mutate_database tool
    scratch-pad.ts            # scratch_pad_read/write tools
  providers/
    anthropic.ts              # + streamWithTools(), formatMessagesWithTools()
    inception.ts              # + streamWithTools(), formatMessagesWithTools()

apps/web/src/features/ai/
  agent-actions.ts            # Server actions: startAgentTurn, confirmToolCall, denyToolCall
  use-agent-stream.ts         # Hook: subscribe to agent events via Realtime
  agent-queries.ts            # Load conversations, messages

apps/web/src/app/(dashboard)/admin/playground/
  page.tsx                    # Server component, loads conversation
  agent-chat.tsx              # Main chat component (replaces playground-chat.tsx)
  agent-message.tsx           # Message renderer (dispatches by type)
  agent-step.tsx              # Collapsible step component
  confirmation-step.tsx       # Confirmation request with approve/deny
  conversation-sidebar.tsx    # Past conversations list

supabase/migrations/
  XXXXXXXX_create_agent_tables.sql  # agent_conversations + agent_messages
```
