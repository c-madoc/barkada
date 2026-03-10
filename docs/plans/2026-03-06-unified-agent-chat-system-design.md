# Unified Agent Chat System Design

**Date:** 2026-03-06
**Status:** Approved

## Problem

The admin playground chat interface has streaming bugs — multiple message bubbles appear during text generation due to race conditions in the React state reducer. The chat infrastructure is also playground-specific with no path to reuse.

## Goals

1. Fix the multiple-bubble streaming bug (both append and replace modes)
2. Create reusable chat primitives (`useChat()` hook + `<ChatMessages>` component)
3. Every chat is an agent — tools are a permission layer, not a separate mode
4. Support background execution (user can leave, task keeps running)
5. Support reconnection to in-progress runs
6. Add stop/cancel functionality

## Non-Goals

- Renaming DB tables (`agent_conversations`/`agent_messages` stay as-is)
- Per-conversation tool configuration (role-based presets only)
- Ephemeral/client-only conversations
- Building a user-facing chat page (future consumer of these primitives)

## Architecture

### Every Chat Is an Agent

All conversations use the `ai-agent` Trigger.dev task. Tool access is controlled by role-based presets:

```typescript
const TOOL_PRESETS = {
  admin: ["list_tables", "describe_table", "query_database", "mutate_database", "scratch_pad"],
  user: [],
  none: [],
};
```

When `enabledTools` is empty, the LLM gets no tools, responds with text only, the agent loop exits after one iteration. Simple chatbot behavior for free.

### Streaming Bug Fix: Server-Assigned Message IDs

**Root cause:** The reducer creates new assistant messages when it can't find an existing streaming one — race conditions between React state batches cause this during rapid streaming.

**Fix:** The agent task emits `{ type: "assistant_start", messageId: "uuid" }` before each LLM call. The reducer creates the assistant message from this event, then text events update the message found by ID (or fallback to last streaming assistant). The message always exists before text arrives — no more race conditions.

### Background Execution & Reconnection

Two new columns on `agent_conversations`:

```sql
ALTER TABLE agent_conversations
  ADD COLUMN active_run_id TEXT DEFAULT NULL,
  ADD COLUMN active_run_token TEXT DEFAULT NULL;
```

- **Server action** writes `active_run_id` + `active_run_token` after triggering the task
- **Agent task** clears them in a `finally` block (runs even on cancel)
- **Client** checks for active run when loading a conversation — if present, resubscribes to the Trigger.dev Realtime stream

### Stop/Cancel

- New server action `cancelAgentRun(runId)` calls `runs.cancel(runId)`
- Client marks streaming messages as complete, sets `isRunning = false`
- Task's `finally` block clears run tracking columns
- Already-persisted messages (saved incrementally during the loop) remain in DB

## Shared Types (packages/shared)

### New AgentEvent variants

```typescript
AgentEvent +=
  | { type: "assistant_start"; messageId: string }
  | { type: "cancelled" }
```

### New types

```typescript
type AgentToolPreset = "admin" | "user" | "none";
```

### Updated AgentTaskPayload

```typescript
interface AgentTaskPayload {
  conversationId: string;
  message: string;
  model: string;
  userId: string;
  enabledTools: string[];  // NEW
}
```

## Client Hook: useChat()

Single hook replacing `useAgentStream` + `useAgentChat`:

```typescript
interface UseChatOptions {
  model: string;
  tools?: AgentToolPreset;           // defaults to "none"
  initialConversations?: AgentConversation[];
}

interface ChatState {
  messages: ChatMessage[];
  conversations: AgentConversation[];
  activeConversationId: string | null;
  isRunning: boolean;
  error: string | null;
  send: (message: string) => Promise<void>;
  stop: () => Promise<void>;
  approve: (tokenId: string) => Promise<void>;
  deny: (tokenId: string) => Promise<void>;
  selectConversation: (id: string) => void;
  deleteConversation: (id: string) => void;
  newChat: () => void;
}
```

### Reconnection logic

When `selectConversation` loads a conversation with `active_run_id`:
1. Load messages from DB
2. Resubscribe to the Trigger.dev Realtime stream using stored run ID + token
3. Set `isRunning = true`
4. New events continue updating messages from where the DB left off

### Reducer changes

- New `assistant_start` handler creates the assistant message with server-assigned ID
- `reduceTextEvent` finds the target message by looking for last streaming assistant (same logic, but now the message is guaranteed to exist)
- `pushStep` / `attachToolResult` similarly operate on the existing streaming assistant

## UI Components

### File structure

```
apps/web/src/features/ai/
  components/
    chat-messages.tsx           # Reusable message list
    chat-message-bubble.tsx     # Single message (moved from playground)
    diffusion-text.tsx          # Diffusion renderer (moved from playground)
    agent-step.tsx              # Collapsible step (moved from playground)
    confirmation-step.tsx       # Confirm/deny UI (moved from playground)
  use-chat.ts                   # useChat() hook
  chat-reducer.ts               # Renamed from agent-chat-reducer.ts
  chat-actions.ts               # Server actions (start, stop, confirm)
  chat-queries.ts               # Renamed from agent-queries.ts
```

### ChatMessages component

```typescript
interface ChatMessagesProps {
  messages: ChatMessage[];
  isRunning: boolean;
  onApprove?: (tokenId: string) => Promise<void>;
  onDeny?: (tokenId: string) => Promise<void>;
  onStop?: () => Promise<void>;
  emptyState?: React.ReactNode;
}
```

Renders:
- User messages (right-aligned)
- Assistant messages with model label, steps, mode-aware streaming
- Loading indicator when waiting for first response
- Stop button during streaming (calls `onStop`)
- Confirmation prompts when `onApprove`/`onDeny` provided

### Playground becomes thin

The playground page wires `useChat({ tools: "admin" })` to `<ChatMessages>` plus its own toolbar, sidebar, and input. All streaming/state logic lives in the reusable layer.

## Agent Task Changes

### Tool filtering

```typescript
const enabledTools = payload.enabledTools;
const toolSchemas = getToolSchemas().filter(t => enabledTools.includes(t.name));
```

### assistant_start emission

Before each LLM streaming call in the loop:

```typescript
const messageId = crypto.randomUUID();
emit({ type: "assistant_start", messageId });
```

### Run tracking

Server action sets `active_run_id` + `active_run_token` after trigger.
Task clears them in a `finally` block.

## Migration

- Add `active_run_id` and `active_run_token` columns to `agent_conversations`
- No data migration needed — existing conversations just have NULL values
