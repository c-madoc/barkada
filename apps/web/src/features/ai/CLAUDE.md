# AI Feature

Centralized AI integration using Trigger.dev tasks with Realtime Streams. Every chat is an agent — tools are a permission layer, not a separate mode.

## Architecture

All conversations use the `ai-agent` Trigger.dev task. Tool access is controlled by role-based presets (`AgentToolPreset`):
- `admin` — full DB tools (list_tables, describe_table, query_database, mutate_database, scratch_pad)
- `user` — no tools (future: safe read-only tools)
- `none` — no tools (simple chatbot)

When tools are empty, the agent loop exits after one iteration — simple chatbot behavior for free.

## Files

### Chat Primitives (reusable)
- `use-chat.ts` — `useChat()` hook: single entry point for any chat UI. Manages messages, streaming, conversations, reconnection, stop
- `chat-reducer.ts` — Pure reducer: `reduceAgentEvent(messages, event, model) -> messages`. Handles `assistant_start` (server-assigned message IDs), text, thinking, tool calls, cancellation
- `chat-actions.ts` — Server actions: `startChat()` (tool presets, run tracking), `stopChat()` (cancel run), `confirmToolCall()`
- `chat-queries.ts` — Server queries: `getConversations()`, `getConversationMessages()`, `deleteConversation()`

### Chat UI Components (reusable)
- `components/chat-messages.tsx` — `<ChatMessages>` component: scrollable message list with stop button, loading indicator, custom empty state
- `components/chat-message-bubble.tsx` — Single message: mode-aware streaming (DiffusionText for replace, cursor for append), model label, agent steps
- `components/diffusion-text.tsx` — Diffusion model streaming renderer (opacity transition)
- `components/agent-step.tsx` — Collapsible step (thinking, tool calls, results)
- `components/confirmation-step.tsx` — Approve/deny UI for dangerous tool calls

### Streaming (original, standalone)
- `actions.ts` — Server actions: `triggerAIStream()`, `triggerAIComplete()` for non-agent streaming
- `use-ai-stream.ts` — Hook for standalone streaming AI responses (not agent)
- `use-ai-complete.ts` — Hook for non-streaming AI completions

### Admin Usage Analytics
- `admin-queries.ts` — `getAIUsageData(range)` — admin-only usage stats
- `components/ai-usage-dashboard.tsx` — Usage charts and tables

## useChat() API

```tsx
const chat = useChat({
  model: "claude-sonnet-4-6",
  tools: "admin",           // "admin" | "user" | "none"
  initialConversations,     // from server-side getConversations()
});

chat.messages              // ChatMessage[]
chat.isRunning             // boolean
chat.error                 // string | null
chat.send("hello")         // send message
chat.stop()                // cancel current run
chat.approve(tokenId)      // approve tool call
chat.deny(tokenId)         // deny tool call
chat.selectConversation(id) // load + reconnect
chat.deleteConversation(id)
chat.newChat()
```

## ChatMessages API

```tsx
<ChatMessages
  messages={chat.messages}
  isRunning={chat.isRunning}
  onApprove={chat.approve}
  onDeny={chat.deny}
  onStop={chat.stop}
  emptyState={<CustomEmptyState />}
/>
```

## Streaming Bug Fix

The old system had race conditions where React state batches could create duplicate assistant bubbles during streaming. Fixed with server-assigned message IDs:

1. Agent task emits `{ type: "assistant_start", messageId }` before each LLM call
2. Reducer creates the assistant message from this event
3. Text events update the existing message (guaranteed to exist)

## Background Execution & Reconnection

- `agent_conversations.active_run_id` + `active_run_token` — set by `startChat`, cleared by agent task's `finally` block
- When selecting a conversation with an active run, `useChat` resubscribes to the Trigger.dev stream
- User can navigate away — task keeps running — next visit loads completed messages from DB or reconnects

## Adding New Tools

1. Create `trigger/ai/agent-tools/<name>.ts` implementing `AgentTool` interface
2. Set `requiresConfirmation: true` for write operations
3. Register in `trigger/ai/agent-tools/index.ts` (add to `ALL_TOOLS` array)
4. Add tool name to the appropriate preset in `TOOL_PRESETS` (`packages/shared/src/ai/agent-types.ts`)

## Mobile Equivalent

Mobile uses the same Trigger tasks but triggers via `/api/ai/trigger` API endpoint instead of server actions. See `apps/mobile/hooks/use-ai-stream.ts`.
