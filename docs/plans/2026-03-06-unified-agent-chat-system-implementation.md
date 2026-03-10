# Unified Agent Chat System Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Fix the multi-bubble streaming bug and create reusable chat primitives (`useChat()` hook + `<ChatMessages>` component) where every chat is an agent with role-based tool presets.

**Architecture:** Server-assigned message IDs eliminate streaming race conditions. The `ai-agent` Trigger.dev task gains tool filtering via `enabledTools` payload field. Run tracking columns on `agent_conversations` enable background execution, reconnection, and cancellation. Two old hooks (`useAgentStream` + `useAgentChat`) merge into one `useChat()`.

**Tech Stack:** Next.js 16, Trigger.dev v3 Realtime Streams, Supabase Postgres, React 19, TypeScript

---

### Task 1: DB Migration — Add Run Tracking Columns

**Files:**
- Create: `supabase/migrations/20260306100000_add_agent_conversation_run_tracking.sql`

**Step 1: Create migration file**

```sql
-- Add run tracking for background execution & reconnection
ALTER TABLE agent_conversations
  ADD COLUMN active_run_id TEXT DEFAULT NULL,
  ADD COLUMN active_run_token TEXT DEFAULT NULL;

COMMENT ON COLUMN agent_conversations.active_run_id IS 'Trigger.dev run ID for in-progress agent task';
COMMENT ON COLUMN agent_conversations.active_run_token IS 'Public access token for subscribing to the active run';
```

**Step 2: Apply migration locally**

Run: `npx supabase db push --local`
Expected: Migration applies successfully

**Step 3: Commit**

```bash
git add supabase/migrations/20260306100000_add_agent_conversation_run_tracking.sql
git commit -m "feat(db): add run tracking columns to agent_conversations"
```

---

### Task 2: Shared Types — Update Events, Payload, Add Tool Preset

**Files:**
- Modify: `packages/shared/src/ai/agent-types.ts`
- Modify: `packages/shared/src/ai/index.ts`
- Modify: `packages/shared/src/index.ts`

**Step 1: Update agent-types.ts**

Add two new variants to the `AgentEvent` union (after the existing `| { type: "done" }` line):

```typescript
  | { type: "assistant_start"; messageId: string }
  | { type: "cancelled" }
```

Add new type after `AgentTaskPayload`:

```typescript
export type AgentToolPreset = "admin" | "user" | "none";

export const TOOL_PRESETS: Record<AgentToolPreset, string[]> = {
  admin: ["list_tables", "describe_table", "query_database", "mutate_database", "scratch_pad_read", "scratch_pad_write"],
  user: [],
  none: [],
};
```

Add `enabledTools` to `AgentTaskPayload`:

```typescript
export interface AgentTaskPayload {
  conversationId: string;
  message: string;
  model: string;
  userId: string;
  enabledTools: string[];
}
```

Add `activeRunId` and `activeRunToken` to `AgentConversation`:

```typescript
export interface AgentConversation {
  id: string;
  userId: string;
  title: string | null;
  model: string;
  systemPrompt: string | null;
  scratchPad: string;
  activeRunId: string | null;
  activeRunToken: string | null;
  createdAt: string;
  updatedAt: string;
}
```

**Step 2: Update index.ts exports**

In `packages/shared/src/ai/index.ts`, add to the agent-types re-exports:

```typescript
export type { AgentToolPreset } from "./agent-types";
export { TOOL_PRESETS } from "./agent-types";
```

In `packages/shared/src/index.ts`, add to the AI section:

```typescript
export type { AgentToolPreset } from "./ai";
export { TOOL_PRESETS } from "./ai";
```

**Step 3: Verify build**

Run: `npm run build -w packages/shared`
Expected: Build succeeds

**Step 4: Commit**

```bash
git add packages/shared/src/ai/agent-types.ts packages/shared/src/ai/index.ts packages/shared/src/index.ts
git commit -m "feat(shared): add assistant_start event, tool presets, run tracking types"
```

---

### Task 3: Agent Task — assistant_start, Tool Filtering, Run Cleanup

**Files:**
- Modify: `trigger/ai/agent.ts`
- Modify: `trigger/ai/agent-tools/index.ts`

**Step 1: Add filtered tool schema getter to agent-tools/index.ts**

Add this function after `getToolSchemas()`:

```typescript
export function getFilteredToolSchemas(enabledTools: string[]): AgentToolSchema[] {
  if (enabledTools.length === 0) return [];
  return ALL_TOOLS.filter((t) => enabledTools.includes(t.name)).map(toolToSchema);
}
```

**Step 2: Update agent.ts — tool filtering**

Replace:
```typescript
const toolSchemas = getToolSchemas();
```
With:
```typescript
const toolSchemas = getFilteredToolSchemas(payload.enabledTools);
```

Update the import to include `getFilteredToolSchemas`:
```typescript
import { getTools, getTool, getToolSchemas, getFilteredToolSchemas } from "./agent-tools";
```

**Step 3: Update agent.ts — handle no-tools case**

The existing check `if (!provider.streamWithTools || !provider.formatMessagesWithTools)` prevents non-tool-capable models from running. When `enabledTools` is empty but the provider supports tools, we still want to call `streamWithTools` — the LLM just won't have any tools to call. No change needed here — `streamWithTools` with an empty tools array works fine. The loop will exit after one iteration because `hasToolCalls` will be false.

BUT: if the provider doesn't support `streamWithTools` at all (unlikely, but defensive), fall back to simple streaming. Replace the early-return error block with:

```typescript
const useToolStream = !!provider.streamWithTools && !!provider.formatMessagesWithTools;

if (!useToolStream && toolSchemas.length > 0) {
  emit({ type: "error", message: "Selected model does not support tool calling" });
  emit({ type: "done" });
  return { error: "Model does not support tool calling" };
}
```

Then in the loop, conditionally use `streamWithTools` or `stream`:

No — actually keep it simple. All current providers support `streamWithTools`. Keep the existing check as-is. If a future provider doesn't support it and tools are requested, it errors. If tools are empty, the agent loop with `streamWithTools` and an empty array still works.

**Step 4: Update agent.ts — emit assistant_start before each LLM call**

Inside the `while (iterations < MAX_ITERATIONS)` loop, right before `for await (const event of provider.streamWithTools(...))`, add:

```typescript
const assistantMessageId = crypto.randomUUID();
emit({ type: "assistant_start", messageId: assistantMessageId });
```

**Step 5: Update agent.ts — clear run tracking in finally block**

Wrap the entire run body (from loading conversation to the final `return`) in a try/finally. The finally block clears run tracking:

```typescript
run: async (payload: AgentTaskPayload) => {
  initProviders();

  const supabase = createClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  try {
    // ... existing code from "1. Load conversation" through "return { finalContent }"
  } finally {
    // Clear run tracking regardless of success/failure/cancel
    await supabase
      .from("agent_conversations")
      .update({ active_run_id: null, active_run_token: null })
      .eq("id", payload.conversationId);
  }
},
```

Move the `supabase` creation to before the try block so it's available in finally.

**Step 6: Verify trigger build**

Run: `npm run build -w packages/shared` (dependency) then check the trigger file has no type errors by running `npx tsc --noEmit` from the trigger directory or just visually reviewing.

**Step 7: Commit**

```bash
git add trigger/ai/agent.ts trigger/ai/agent-tools/index.ts
git commit -m "feat(agent): add assistant_start events, tool filtering, run tracking cleanup"
```

---

### Task 4: Chat Reducer — Rename + Fix with assistant_start Handler

**Files:**
- Rename: `apps/web/src/features/ai/agent-chat-reducer.ts` → `apps/web/src/features/ai/chat-reducer.ts`

**Step 1: Create chat-reducer.ts as a copy of agent-chat-reducer.ts, then modify**

The new file keeps all existing logic but adds the `assistant_start` handler.

Add handling for `assistant_start` at the top of `reduceAgentEvent`, before the existing `if (event.type === "text")`:

```typescript
if (event.type === "assistant_start") {
  const newMsg: ChatMessage = {
    id: event.messageId,
    role: "assistant",
    content: "",
    model,
    status: "streaming",
    streamMode: getModelDefinition(model).streamMode,
    steps: [],
  };
  return [...messages, newMsg];
}
```

Also add `cancelled` handling (just mark last streaming assistant as complete):

```typescript
if (event.type === "cancelled") {
  return messages.map((m) =>
    m.status === "streaming" ? { ...m, status: "complete" as const } : m
  );
}
```

The `reduceTextEvent` function and `getOrCreateAssistant` stay as-is — they still handle the case where an `assistant_start` was already emitted (which is now always the case). The `assistant_start` creates the message, then `reduceTextEvent` finds it via `last?.role === "assistant" && last.status === "streaming"` and updates it. This is now deterministic because the message is guaranteed to exist.

**Step 2: Delete old file**

Delete `apps/web/src/features/ai/agent-chat-reducer.ts`.

**Step 3: Commit**

```bash
git add apps/web/src/features/ai/chat-reducer.ts
git rm apps/web/src/features/ai/agent-chat-reducer.ts
git commit -m "feat(ai): rename agent-chat-reducer to chat-reducer, add assistant_start handler"
```

---

### Task 5: Chat Queries — Rename + Add Run Tracking Fields

**Files:**
- Rename: `apps/web/src/features/ai/agent-queries.ts` → `apps/web/src/features/ai/chat-queries.ts`

**Step 1: Create chat-queries.ts as a copy of agent-queries.ts, then modify**

Update the `getConversations` mapping to include the new fields:

```typescript
return (data ?? []).map((c: any) => ({
  id: c.id,
  userId: c.user_id,
  title: c.title,
  model: c.model,
  systemPrompt: c.system_prompt,
  scratchPad: c.scratch_pad,
  activeRunId: c.active_run_id,
  activeRunToken: c.active_run_token,
  createdAt: c.created_at,
  updatedAt: c.updated_at,
}));
```

Also update `getConversationMessages` — no changes needed there, it returns `AgentMessage[]` which is unchanged.

Keep `deleteConversation` as-is.

**Step 2: Delete old file**

Delete `apps/web/src/features/ai/agent-queries.ts`.

**Step 3: Commit**

```bash
git add apps/web/src/features/ai/chat-queries.ts
git rm apps/web/src/features/ai/agent-queries.ts
git commit -m "feat(ai): rename agent-queries to chat-queries, add run tracking fields"
```

---

### Task 6: Chat Actions — Server Actions for Start, Stop, Confirm

**Files:**
- Create: `apps/web/src/features/ai/chat-actions.ts`
- Delete: `apps/web/src/features/ai/agent-actions.ts`

**Step 1: Create chat-actions.ts**

This replaces `agent-actions.ts` with three server actions: `startChat`, `stopChat`, `confirmToolCall`.

```typescript
"use server";

import { auth, tasks, runs, wait } from "@trigger.dev/sdk";
import type { AgentTaskPayload, AgentToolPreset } from "@procraft/shared";
import { TOOL_PRESETS } from "@procraft/shared";
import { createClient } from "@/lib/supabase/server";

interface StartChatResult {
  runId: string;
  publicAccessToken: string;
  conversationId: string;
}

export async function startChat(payload: {
  conversationId?: string;
  message: string;
  model: string;
  tools?: AgentToolPreset;
}): Promise<StartChatResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) throw new Error("Not authenticated");

  const toolPreset = payload.tools ?? "none";
  const enabledTools = TOOL_PRESETS[toolPreset];

  let resolvedConversationId: string;

  if (payload.conversationId) {
    resolvedConversationId = payload.conversationId;
  } else {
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
    resolvedConversationId = conversation.id;
  }

  const taskPayload: AgentTaskPayload = {
    conversationId: resolvedConversationId,
    message: payload.message,
    model: payload.model,
    userId: user.id,
    enabledTools,
  };

  const handle = await tasks.trigger("ai-agent", taskPayload);

  const publicToken = await auth.createPublicToken({
    scopes: {
      read: { runs: [handle.id] },
    },
    expirationTime: "2h",
  });

  // Store run tracking for reconnection
  await supabase
    .from("agent_conversations")
    .update({
      active_run_id: handle.id,
      active_run_token: publicToken,
    })
    .eq("id", resolvedConversationId);

  return {
    runId: handle.id,
    publicAccessToken: publicToken,
    conversationId: resolvedConversationId,
  };
}

export async function stopChat(runId: string): Promise<void> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) throw new Error("Not authenticated");

  await runs.cancel(runId);
}

export async function confirmToolCall(
  tokenId: string,
  approved: boolean
): Promise<void> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) throw new Error("Not authenticated");

  await wait.completeToken<{ approved: boolean }>(tokenId, { approved });
}
```

**Step 2: Delete old file**

Delete `apps/web/src/features/ai/agent-actions.ts`.

**Step 3: Commit**

```bash
git add apps/web/src/features/ai/chat-actions.ts
git rm apps/web/src/features/ai/agent-actions.ts
git commit -m "feat(ai): replace agent-actions with chat-actions (start, stop, confirm)"
```

---

### Task 7: useChat Hook — Unified Hook Replacing useAgentStream + useAgentChat

**Files:**
- Create: `apps/web/src/features/ai/use-chat.ts`
- Delete: `apps/web/src/features/ai/use-agent-stream.ts`
- Delete: `apps/web/src/features/ai/use-agent-chat.ts`

**Step 1: Create use-chat.ts**

This merges `useAgentStream` and `useAgentChat` into a single hook. Key changes from the originals:

- Single hook instead of two
- Accepts `tools` preset (passed to `startChat`)
- `stop()` method calls `stopChat` server action
- `selectConversation` checks for `activeRunId` and reconnects
- `processedCountRef` resets when `runInfo` changes (each run has its own SWR cache key, so parts start from 0)

```typescript
"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useRealtimeRunWithStreams } from "@trigger.dev/react-hooks";
import type {
  AgentConversation,
  AgentEvent,
  AgentToolPreset,
  ChatMessage,
} from "@procraft/shared";
import { startChat, stopChat, confirmToolCall } from "./chat-actions";
import { reduceAgentEvent, agentMessagesToChat } from "./chat-reducer";
import { getConversationMessages } from "./chat-queries";

interface UseChatOptions {
  model: string;
  tools?: AgentToolPreset;
  initialConversations?: AgentConversation[];
}

export interface ChatState {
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

const EMPTY_PARTS: string[] = [];

export function useChat(options: UseChatOptions): ChatState {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<
    string | null
  >(null);
  const [conversations, setConversations] = useState(
    options.initialConversations ?? []
  );
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [runInfo, setRunInfo] = useState<{
    runId: string;
    accessToken: string;
  } | null>(null);

  const activeModelRef = useRef(options.model);
  activeModelRef.current = options.model;

  const toolsRef = useRef(options.tools ?? "none");
  toolsRef.current = options.tools ?? "none";

  // Track processed stream parts per run
  const processedCountRef = useRef(0);
  const currentRunIdRef = useRef<string | null>(null);

  // Subscribe to Trigger.dev Realtime
  const { run, streams } = useRealtimeRunWithStreams<
    any,
    { "agent-events": string }
  >(runInfo?.runId ?? "", {
    accessToken: runInfo?.accessToken ?? "",
    enabled: !!runInfo,
  });

  const parts = streams?.["agent-events"] ?? EMPTY_PARTS;

  // Reset processed count when run changes
  if (runInfo?.runId !== currentRunIdRef.current) {
    currentRunIdRef.current = runInfo?.runId ?? null;
    processedCountRef.current = 0;
  }

  // Process new stream events
  useEffect(() => {
    if (parts.length === 0 || parts.length <= processedCountRef.current) return;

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

    if (newEvents.length === 0) return;

    // Reduce events into messages
    setMessages((prev) => {
      let updated = prev;
      for (const event of newEvents) {
        updated = reduceAgentEvent(updated, event, activeModelRef.current);
      }
      return updated;
    });

    // Check for terminal events
    const lastEvent = newEvents[newEvents.length - 1];
    if (lastEvent.type === "done" || lastEvent.type === "cancelled") {
      setIsRunning(false);
    }
    if (lastEvent.type === "error") {
      setError((lastEvent as any).message);
    }
  }, [parts]);

  // Fallback: run completion
  useEffect(() => {
    if (!run) return;
    if (run.isCompleted || run.isFailed || run.isCancelled) {
      setIsRunning(false);
      if (run.isFailed || run.isCancelled) {
        // Mark streaming messages as complete
        setMessages((prev) => {
          const hasStreaming = prev.some((m) => m.status === "streaming");
          if (!hasStreaming) return prev;
          return prev.map((m) =>
            m.status === "streaming"
              ? { ...m, status: "complete" as const }
              : m
          );
        });
        if (run.isFailed) {
          setError("Agent task failed");
        }
      }
    }
  }, [run?.status]);

  // When run completes normally, finalize messages and update conversation list
  const prevIsRunningRef = useRef(false);
  if (prevIsRunningRef.current && !isRunning && activeConversationId) {
    prevIsRunningRef.current = false;

    // Mark any remaining streaming messages as complete
    setMessages((prev) => {
      const hasStreaming = prev.some((m) => m.status === "streaming");
      if (!hasStreaming) return prev;
      return prev.map((m) =>
        m.status === "streaming" ? { ...m, status: "complete" as const } : m
      );
    });

    // Update conversation list (add new conversation if not present)
    const convId = activeConversationId;
    setConversations((prev) => {
      if (prev.some((c) => c.id === convId)) return prev;
      return [
        {
          id: convId,
          userId: "",
          title: null,
          model: activeModelRef.current,
          systemPrompt: null,
          scratchPad: "",
          activeRunId: null,
          activeRunToken: null,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
        ...prev,
      ];
    });
  }
  prevIsRunningRef.current = isRunning;

  const send = useCallback(
    async (message: string) => {
      const trimmed = message.trim();
      if (!trimmed || isRunning) return;

      setIsRunning(true);
      setError(null);

      // Add user message immediately
      const userMsg: ChatMessage = {
        id: crypto.randomUUID(),
        role: "user",
        content: trimmed,
        status: "complete",
        steps: [],
      };
      setMessages((prev) => [...prev, userMsg]);

      try {
        const result = await startChat({
          conversationId: activeConversationId ?? undefined,
          message: trimmed,
          model: activeModelRef.current,
          tools: toolsRef.current,
        });

        setActiveConversationId(result.conversationId);
        setRunInfo({
          runId: result.runId,
          accessToken: result.publicAccessToken,
        });
      } catch (e) {
        setIsRunning(false);
        setError(e instanceof Error ? e.message : "Failed to start chat");
      }
    },
    [isRunning, activeConversationId]
  );

  const stop = useCallback(async () => {
    if (!runInfo) return;
    try {
      await stopChat(runInfo.runId);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to stop");
    }
    setIsRunning(false);
    setMessages((prev) =>
      prev.map((m) =>
        m.status === "streaming" ? { ...m, status: "complete" as const } : m
      )
    );
  }, [runInfo]);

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

  const selectConversation = useCallback(
    (id: string) => {
      setRunInfo(null);
      setIsRunning(false);
      setError(null);
      setActiveConversationId(id);

      const conv = conversations.find((c) => c.id === id);
      const convModel = conv?.model ?? activeModelRef.current;

      getConversationMessages(id).then((dbMessages) => {
        const chatMessages = agentMessagesToChat(dbMessages, convModel);
        setMessages(chatMessages);

        // Reconnect to active run if still in progress
        if (conv?.activeRunId && conv?.activeRunToken) {
          setRunInfo({
            runId: conv.activeRunId,
            accessToken: conv.activeRunToken,
          });
          setIsRunning(true);
        }
      });
    },
    [conversations]
  );

  const deleteConversation = useCallback(
    async (id: string) => {
      const { deleteConversation: deleteConv } = await import(
        "./chat-queries"
      );
      await deleteConv(id);
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (activeConversationId === id) {
        setActiveConversationId(null);
        setMessages([]);
        setRunInfo(null);
        setIsRunning(false);
      }
    },
    [activeConversationId]
  );

  const newChat = useCallback(() => {
    setRunInfo(null);
    setIsRunning(false);
    setError(null);
    setActiveConversationId(null);
    setMessages([]);
  }, []);

  return {
    messages,
    conversations,
    activeConversationId,
    isRunning,
    error,
    send,
    stop,
    approve,
    deny,
    selectConversation,
    deleteConversation,
    newChat,
  };
}
```

**Step 2: Delete old hooks**

Delete `apps/web/src/features/ai/use-agent-stream.ts` and `apps/web/src/features/ai/use-agent-chat.ts`.

**Step 3: Commit**

```bash
git add apps/web/src/features/ai/use-chat.ts
git rm apps/web/src/features/ai/use-agent-stream.ts apps/web/src/features/ai/use-agent-chat.ts
git commit -m "feat(ai): create unified useChat hook, remove useAgentStream + useAgentChat"
```

---

### Task 8: UI Components — Move to features/ai/components/

**Files:**
- Move: `apps/web/src/app/(dashboard)/admin/playground/chat-message-bubble.tsx` → `apps/web/src/features/ai/components/chat-message-bubble.tsx`
- Move: `apps/web/src/app/(dashboard)/admin/playground/diffusion-text.tsx` → `apps/web/src/features/ai/components/diffusion-text.tsx`
- Move: `apps/web/src/app/(dashboard)/admin/playground/agent-step.tsx` → `apps/web/src/features/ai/components/agent-step.tsx`
- Move: `apps/web/src/app/(dashboard)/admin/playground/confirmation-step.tsx` → `apps/web/src/features/ai/components/confirmation-step.tsx`

**Step 1: Create destination directory and move files**

```bash
mkdir -p apps/web/src/features/ai/components
```

Copy each file to the new location. The files stay identical — only their import paths change. Update the internal imports in `chat-message-bubble.tsx`:

Change:
```typescript
import { AgentStep } from "./agent-step";
import { ConfirmationStep } from "./confirmation-step";
import { DiffusionText } from "./diffusion-text";
```

These are relative imports within the same directory — they stay the same after the move.

**Step 2: Delete old files from playground**

```bash
git rm apps/web/src/app/\(dashboard\)/admin/playground/chat-message-bubble.tsx
git rm apps/web/src/app/\(dashboard\)/admin/playground/diffusion-text.tsx
git rm apps/web/src/app/\(dashboard\)/admin/playground/agent-step.tsx
git rm apps/web/src/app/\(dashboard\)/admin/playground/confirmation-step.tsx
```

**Step 3: Commit**

```bash
git add apps/web/src/features/ai/components/
git commit -m "refactor(ai): move chat UI components to features/ai/components"
```

---

### Task 9: ChatMessages Component — Reusable Message List with Stop Button

**Files:**
- Create: `apps/web/src/features/ai/components/chat-messages.tsx`

**Step 1: Create chat-messages.tsx**

This is the reusable message list, extracted from the old `agent-chat.tsx` message rendering section. It includes the stop button.

```typescript
"use client";

import { useRef, useEffect, useCallback } from "react";
import { Bot, Loader2, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ChatMessage } from "@procraft/shared";
import { ChatMessageBubble } from "./chat-message-bubble";

interface ChatMessagesProps {
  messages: ChatMessage[];
  isRunning: boolean;
  onApprove?: (tokenId: string) => Promise<void>;
  onDeny?: (tokenId: string) => Promise<void>;
  onStop?: () => Promise<void>;
  emptyState?: React.ReactNode;
}

const defaultEmptyState = (
  <div className="flex h-full items-center justify-center text-muted-foreground">
    <div className="text-center">
      <Bot className="mx-auto h-12 w-12 mb-4 opacity-50" />
      <p className="text-lg font-medium">AI Chat</p>
      <p className="text-sm">Send a message to start a conversation.</p>
    </div>
  </div>
);

export function ChatMessages({
  messages,
  isRunning,
  onApprove,
  onDeny,
  onStop,
  emptyState,
}: ChatMessagesProps) {
  const scrollRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = useCallback(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  const hasContent = messages.length > 0;
  const lastMessage = messages[messages.length - 1];
  const showLoadingIndicator =
    isRunning && lastMessage?.role === "user";

  return (
    <div ref={scrollRef} className="flex-1 overflow-y-auto py-4">
      {!hasContent ? (
        emptyState ?? defaultEmptyState
      ) : (
        <div className="space-y-4 px-1">
          {messages.map((msg) => (
            <ChatMessageBubble
              key={msg.id}
              message={msg}
              onApprove={onApprove ?? (async () => {})}
              onDeny={onDeny ?? (async () => {})}
            />
          ))}

          {/* Loading indicator before any streaming content */}
          {showLoadingIndicator && (
            <div className="flex gap-3 justify-start">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10">
                <Bot className="h-4 w-4 text-primary" />
              </div>
              <div className="max-w-[80%] rounded-lg px-4 py-2 text-sm bg-muted">
                <Loader2 className="h-4 w-4 animate-spin" />
              </div>
            </div>
          )}

          {/* Stop button */}
          {isRunning && onStop && (
            <div className="flex justify-center">
              <Button
                variant="outline"
                size="sm"
                onClick={onStop}
                className="gap-2"
              >
                <Square className="h-3 w-3 fill-current" />
                Stop generating
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
```

**Step 2: Commit**

```bash
git add apps/web/src/features/ai/components/chat-messages.tsx
git commit -m "feat(ai): create reusable ChatMessages component with stop button"
```

---

### Task 10: Playground Page — Rewire to Use New Primitives

**Files:**
- Modify: `apps/web/src/app/(dashboard)/admin/playground/page.tsx`
- Rewrite: `apps/web/src/app/(dashboard)/admin/playground/agent-chat.tsx`

**Step 1: Update page.tsx**

Change import from `agent-queries` to `chat-queries`:

```typescript
import { AgentChat } from "./agent-chat";
import { getConversations } from "@/features/ai/chat-queries";
```

Rest stays the same.

**Step 2: Rewrite agent-chat.tsx**

This becomes a thin wrapper that uses `useChat` and `ChatMessages`:

```typescript
"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Send, RotateCcw, Bot, Loader2, PanelLeftClose, PanelLeft } from "lucide-react";
import { AI_MODELS } from "@procraft/shared";
import type { AgentConversation } from "@procraft/shared";
import { useChat } from "@/features/ai/use-chat";
import { ChatMessages } from "@/features/ai/components/chat-messages";
import { ConversationSidebar } from "./conversation-sidebar";

interface AgentChatProps {
  initialConversations: AgentConversation[];
}

export function AgentChat({ initialConversations }: AgentChatProps) {
  const [input, setInput] = useState("");
  const [model, setModel] = useState("claude-sonnet-4-6");
  const [sidebarOpen, setSidebarOpen] = useState(true);

  const chat = useChat({
    model,
    tools: "admin",
    initialConversations,
  });

  const handleSubmit = async () => {
    const trimmed = input.trim();
    if (!trimmed || chat.isRunning) return;
    setInput("");
    await chat.send(trimmed);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const agentEmptyState = (
    <div className="flex h-full items-center justify-center text-muted-foreground">
      <div className="text-center">
        <Bot className="mx-auto h-12 w-12 mb-4 opacity-50" />
        <p className="text-lg font-medium">AI Agent</p>
        <p className="text-sm">
          Send a message to start. The agent can query and modify the database.
        </p>
      </div>
    </div>
  );

  return (
    <div className="flex h-[calc(100vh-12rem)]">
      {/* Sidebar */}
      {sidebarOpen && (
        <div className="w-64 border-r pr-4 mr-4 overflow-y-auto shrink-0 hidden lg:block">
          <ConversationSidebar
            conversations={chat.conversations}
            activeId={chat.activeConversationId}
            onSelect={chat.selectConversation}
            onDelete={chat.deleteConversation}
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
            {sidebarOpen ? (
              <PanelLeftClose className="h-4 w-4" />
            ) : (
              <PanelLeft className="h-4 w-4" />
            )}
          </Button>

          <Select value={model} onValueChange={setModel} disabled={chat.isRunning}>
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

          <Button variant="outline" size="sm" onClick={chat.newChat}>
            <RotateCcw className="mr-2 h-4 w-4" />
            New Chat
          </Button>
        </div>

        {/* Messages */}
        <ChatMessages
          messages={chat.messages}
          isRunning={chat.isRunning}
          onApprove={chat.approve}
          onDeny={chat.deny}
          onStop={chat.stop}
          emptyState={agentEmptyState}
        />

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
              disabled={chat.isRunning}
            />
            <Button
              onClick={handleSubmit}
              disabled={!input.trim() || chat.isRunning}
              size="icon"
              className="h-[44px] w-[44px] shrink-0"
            >
              {chat.isRunning ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
            </Button>
          </div>
        </div>

        {/* Error */}
        {chat.error && (
          <div className="text-sm text-destructive px-1 pt-2">
            Error: {chat.error}
          </div>
        )}
      </div>
    </div>
  );
}
```

**Step 3: Commit**

```bash
git add apps/web/src/app/\(dashboard\)/admin/playground/page.tsx apps/web/src/app/\(dashboard\)/admin/playground/agent-chat.tsx
git commit -m "refactor(playground): rewire to use useChat + ChatMessages"
```

---

### Task 11: Update CLAUDE.md Files

**Files:**
- Modify: `apps/web/src/features/ai/CLAUDE.md`

**Step 1: Update AI feature CLAUDE.md**

Replace the file contents to reflect the new architecture:

- Remove references to `use-agent-stream.ts`, `use-agent-chat.ts`, `agent-chat-reducer.ts`, `agent-actions.ts`, `agent-queries.ts`
- Document `use-chat.ts`, `chat-reducer.ts`, `chat-actions.ts`, `chat-queries.ts`
- Document the `components/` directory
- Document the `useChat()` API
- Document the `<ChatMessages>` component API
- Document the tool presets system

**Step 2: Commit**

```bash
git add apps/web/src/features/ai/CLAUDE.md
git commit -m "docs(ai): update CLAUDE.md for unified chat system"
```

---

### Task 12: Cleanup — Delete Stale Files, Verify Build

**Files:**
- Verify no remaining imports to deleted files

**Step 1: Search for stale imports**

Search the codebase for any remaining references to the old file names:
- `agent-actions` (should be `chat-actions`)
- `agent-queries` (should be `chat-queries`)
- `agent-chat-reducer` (should be `chat-reducer`)
- `use-agent-stream` (should be `use-chat`)
- `use-agent-chat` (should be `use-chat`)

Fix any found references.

**Step 2: Delete old agent-message.tsx if still present**

The git status shows `apps/web/src/app/(dashboard)/admin/playground/agent-message.tsx` was deleted (unstaged). Stage that deletion.

**Step 3: Verify full build**

Run: `npm run build:web`
Expected: Build succeeds with no errors

**Step 4: Manual smoke test**

Run: `npm run dev:web` and `npm run dev:trigger`

1. Navigate to `/admin/playground`
2. Select Mercury 2 model, send "write 2 paragraphs" — verify **single bubble** during streaming
3. Select Claude Sonnet 4.6, send "write 2 paragraphs" — verify **single bubble** during streaming
4. Click "Stop generating" during a response — verify it stops and text is preserved
5. Navigate away and back to the conversation — verify messages load from DB
6. Send a message that triggers tool calls (e.g. "list all tables in the database") — verify steps render correctly, confirmation works

**Step 5: Final commit**

```bash
git add -A
git commit -m "chore(ai): cleanup stale files and verify build"
```

---

## Summary of All Changes

| File | Action |
|------|--------|
| `supabase/migrations/20260306100000_*.sql` | Create (new migration) |
| `packages/shared/src/ai/agent-types.ts` | Modify (new events, types, presets) |
| `packages/shared/src/ai/index.ts` | Modify (new exports) |
| `packages/shared/src/index.ts` | Modify (new exports) |
| `trigger/ai/agent.ts` | Modify (assistant_start, tool filtering, finally block) |
| `trigger/ai/agent-tools/index.ts` | Modify (add getFilteredToolSchemas) |
| `apps/web/src/features/ai/chat-reducer.ts` | Create (renamed + fixed) |
| `apps/web/src/features/ai/chat-queries.ts` | Create (renamed + updated) |
| `apps/web/src/features/ai/chat-actions.ts` | Create (replaces agent-actions) |
| `apps/web/src/features/ai/use-chat.ts` | Create (replaces two hooks) |
| `apps/web/src/features/ai/components/chat-messages.tsx` | Create (new reusable component) |
| `apps/web/src/features/ai/components/chat-message-bubble.tsx` | Move from playground |
| `apps/web/src/features/ai/components/diffusion-text.tsx` | Move from playground |
| `apps/web/src/features/ai/components/agent-step.tsx` | Move from playground |
| `apps/web/src/features/ai/components/confirmation-step.tsx` | Move from playground |
| `apps/web/src/app/(dashboard)/admin/playground/page.tsx` | Modify (import path) |
| `apps/web/src/app/(dashboard)/admin/playground/agent-chat.tsx` | Rewrite (thin wrapper) |
| `apps/web/src/features/ai/CLAUDE.md` | Modify (document new architecture) |
| `apps/web/src/features/ai/agent-actions.ts` | Delete |
| `apps/web/src/features/ai/agent-queries.ts` | Delete |
| `apps/web/src/features/ai/agent-chat-reducer.ts` | Delete |
| `apps/web/src/features/ai/use-agent-stream.ts` | Delete |
| `apps/web/src/features/ai/use-agent-chat.ts` | Delete |
| Old playground components (4 files) | Delete (moved) |
