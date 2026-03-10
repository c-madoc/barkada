# Agent Chat Messaging System Design

**Date:** 2026-03-05
**Status:** Approved

## Problem

The admin playground agent chat has three bugs caused by a lack of proper message abstraction:

1. **Mercury (diffusion/replace) truncated responses** — `streamWithTools()` in the Inception provider doesn't pass `diffusing: true`, so the API sends incremental deltas instead of full-text replacements. The agent task treats them as replace mode, keeping only the last delta.

2. **Claude (append) garbled streaming** — Race condition in `useAgentStream`. When `send()` resets `processedCountRef` to 0 before `runInfo` changes, old stream parts get re-processed into the events array, contaminating the new turn with previous turn text.

3. **Conversation selection doesn't persist** — `handleSelectConversation` calls `reset()` which clears `conversationId` to null. Sending a message after selecting a conversation creates a new one instead of continuing the selected one.

Root cause: the UI renders raw streaming events directly instead of reducing them into a proper message model. There's no single source of truth for "which conversation am I in" or "what messages belong to this turn."

## Approach: Hybrid — Message Model + Existing Backend

Build a proper `ChatMessage` abstraction on the frontend. Events from Trigger Realtime get reduced into messages via a deterministic reducer. The backend (agent task, event streaming, DB schema) stays unchanged except for one targeted fix to the Inception provider.

## Data Model

### ChatMessage

```ts
interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  model?: string;                    // model ID for assistant messages
  status: "streaming" | "complete";
  streamMode?: "append" | "replace"; // only while streaming
  steps: ChatStep[];                 // tool calls, thinking, etc.
}

interface ChatStep {
  type: "thinking" | "tool_call" | "tool_result" | "confirmation_request" | "scratch_pad";
  content: string;
  metadata?: Record<string, unknown>;
}

interface ChatState {
  conversationId: string | null;
  messages: ChatMessage[];
  isRunning: boolean;
  error: string | null;
}
```

Key decisions:
- Messages are role-based (user/assistant), not event-based
- Steps (tool calls, thinking) are nested under the assistant message, not top-level
- `status` drives rendering: streaming = live text effect, complete = static markdown
- `model` on each message enables model-aware labels

### Event Reducer

A pure function `reduceAgentEvent(messages, event, model) -> messages`:

| Event | Behavior |
|-------|----------|
| `text` (first) | Create assistant message, status=streaming |
| `text` (append mode) | Append content to current message |
| `text` (replace mode) | Overwrite current message content |
| `text` (done=true) | Set status=complete |
| `thinking` | Push step onto current assistant message |
| `tool_call` | Push step; create assistant message if none exists |
| `tool_result` | Attach to matching tool_call step |
| `confirmation_request` | Push step with tokenId |
| `scratch_pad` | Push step |

Turn isolation is structural: events always target the last assistant message. A new turn creates a new message.

### History Loading

DB rows map directly to `ChatMessage[]`. Consecutive non-user rows (assistant, tool_call, tool_result, thinking) are grouped into one assistant message's `content` + `steps[]`. No `msgToEvent` conversion needed.

## Rendering

### Diffusion Crystallizing Effect

For replace-mode streaming, a `DiffusionText` component:
1. Stores previous + current text
2. Diffs character-by-character (positional comparison)
3. Changed characters: `opacity: 0.4; filter: blur(1px)` with 150ms transition
4. Stable characters: full opacity, no blur
5. On complete: render as static markdown (no per-character spans)

Only active during streaming of replace-mode messages. No performance cost for history or append-mode.

### Append Mode (Claude)

Standard token-by-token appearance. Blinking cursor at the end while streaming.

### Model Label

Each assistant bubble shows `text-xs text-muted-foreground` label below with the model's `displayName`.

## Component Architecture

### Hooks

| Hook | Responsibility |
|------|---------------|
| `useAgentChat` (new) | Orchestrator. Owns ChatState. Wraps useAgentStream. Exposes messages, send, approve, deny, selectConversation, newChat |
| `useAgentStream` | Unchanged — raw event stream from Trigger Realtime |

### Component Tree

```
AgentChat
  ConversationSidebar (unchanged)
  Toolbar (model selector, new chat)
  MessageList
    ChatMessageBubble (per message)
      UserBubble (right-aligned)
      AssistantBubble (left-aligned)
        AppendText (streaming + append mode)
        DiffusionText (streaming + replace mode)
        StaticText (complete — ReactMarkdown)
        ChatStepList (collapsible)
          ThinkingStep / ToolCallStep / ConfirmationStep / ScratchPadStep
        ModelLabel
      Avatar
  ChatInput
```

## Backend Fix

One change: add `diffusing: true` to the `streamWithTools()` request body in `trigger/ai/providers/inception.ts` (line ~184). The `stream()` method already has it; `streamWithTools()` was missing it.

No other backend changes.

## Files Changed

| Layer | Change | Files |
|-------|--------|-------|
| Shared types | Add ChatMessage, ChatStep, ChatState | `packages/shared/src/ai/agent-types.ts` |
| Backend | Add `diffusing: true` | `trigger/ai/providers/inception.ts` |
| Hook | New useAgentChat + reducer | `apps/web/src/features/ai/use-agent-chat.ts`, `agent-chat-reducer.ts` |
| Components | New ChatMessageBubble, DiffusionText; refactor AgentChat | `apps/web/src/app/(dashboard)/admin/playground/` |
| Queries | Return ChatMessage[] from getConversationMessages | `apps/web/src/features/ai/agent-queries.ts` |
