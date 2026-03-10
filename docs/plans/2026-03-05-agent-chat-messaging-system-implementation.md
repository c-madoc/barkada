# Agent Chat Messaging System Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Fix three agent chat bugs (Mercury truncation, Claude garbled streaming, conversation selection) by introducing a ChatMessage abstraction with event reducer, diffusion crystallizing effect, and model-aware rendering.

**Architecture:** Frontend message-first approach — raw AgentEvents from Trigger Realtime are reduced into ChatMessage objects via a pure reducer. The UI always renders from ChatMessage[], never raw events. One backend fix (Inception provider missing `diffusing: true`).

**Tech Stack:** TypeScript, React, Next.js 16, Trigger.dev Realtime, Supabase, Tailwind CSS, ShadCN UI

**Design doc:** `docs/plans/2026-03-05-agent-chat-messaging-system-design.md`

---

### Task 1: Fix Inception Provider — Add `diffusing: true`

**Files:**
- Modify: `trigger/ai/providers/inception.ts:181-193`

**Step 1: Add `diffusing: true` to `streamWithTools()` request body**

In `trigger/ai/providers/inception.ts`, find the `streamWithTools` method's `fetch` call (around line 181). Add `diffusing: true` to the JSON body — matching what the `stream()` method already does at line 66.

```ts
// trigger/ai/providers/inception.ts — inside streamWithTools(), the fetch body
body: JSON.stringify({
  model: config.model,
  messages: config.messages,
  max_tokens: config.maxTokens ?? 4096,
  temperature: config.temperature ?? 0.7,
  stream: true,
  stream_options: { include_usage: true },
  tools: openaiTools,
  diffusing: true,
}),
```

**Step 2: Commit**

```bash
git add trigger/ai/providers/inception.ts
git commit -m "fix(ai): add diffusing flag to Inception streamWithTools"
```

---

### Task 2: Add ChatMessage Types to Shared Package

**Files:**
- Modify: `packages/shared/src/ai/agent-types.ts` (append new types at end)
- Modify: `packages/shared/src/ai/index.ts` (add exports)
- Modify: `packages/shared/src/index.ts` (add exports)

**Step 1: Add types to `agent-types.ts`**

Append these types at the end of `packages/shared/src/ai/agent-types.ts` (after the `AgentTaskPayload` interface):

```ts
// ─── Chat UI Types (frontend message model) ───

export type ChatMessageRole = "user" | "assistant";
export type ChatMessageStatus = "streaming" | "complete";

export interface ChatStep {
  type: "thinking" | "tool_call" | "tool_result" | "confirmation_request" | "scratch_pad";
  content: string;
  metadata?: Record<string, unknown>;
}

export interface ChatMessage {
  id: string;
  role: ChatMessageRole;
  content: string;
  model?: string;
  status: ChatMessageStatus;
  streamMode?: StreamMode;
  steps: ChatStep[];
}
```

**Step 2: Export from `packages/shared/src/ai/index.ts`**

Add to the `agent-types` export block:

```ts
export type {
  // ...existing exports...
  ChatMessageRole,
  ChatMessageStatus,
  ChatStep,
  ChatMessage,
} from "./agent-types";
```

**Step 3: Export from `packages/shared/src/index.ts`**

Add to the AI agent types export block:

```ts
export type {
  // ...existing exports...
  ChatMessageRole,
  ChatMessageStatus,
  ChatStep,
  ChatMessage,
} from "./ai";
```

**Step 4: Commit**

```bash
git add packages/shared/src/ai/agent-types.ts packages/shared/src/ai/index.ts packages/shared/src/index.ts
git commit -m "feat(shared): add ChatMessage types for agent chat UI"
```

---

### Task 3: Create the Event Reducer

**Files:**
- Create: `apps/web/src/features/ai/agent-chat-reducer.ts`

**Step 1: Create reducer file**

Create `apps/web/src/features/ai/agent-chat-reducer.ts`:

```ts
import type { AgentEvent, ChatMessage, ChatStep, StreamMode } from "@procraft/shared";
import { getModelDefinition } from "@procraft/shared";

/**
 * Reduces an AgentEvent into the ChatMessage array.
 * Pure function — returns a new array (shallow copy with updated last message).
 */
export function reduceAgentEvent(
  messages: ChatMessage[],
  event: AgentEvent,
  model: string,
): ChatMessage[] {
  const streamMode = getModelDefinition(model).streamMode;

  if (event.type === "text") {
    return reduceTextEvent(messages, event, model, streamMode);
  }
  if (event.type === "thinking") {
    return pushStep(messages, model, streamMode, {
      type: "thinking",
      content: event.content,
    });
  }
  if (event.type === "tool_call") {
    return pushStep(messages, model, streamMode, {
      type: "tool_call",
      content: "",
      metadata: { toolCallId: event.id, name: event.name, input: event.input },
    });
  }
  if (event.type === "tool_result") {
    return attachToolResult(messages, event.toolCallId, event.output, event.isError);
  }
  if (event.type === "confirmation_request") {
    return pushStep(messages, model, streamMode, {
      type: "confirmation_request",
      content: "",
      metadata: {
        toolCallId: event.toolCallId,
        tokenId: event.tokenId,
        name: event.name,
        input: event.input,
      },
    });
  }
  if (event.type === "scratch_pad") {
    return pushStep(messages, model, streamMode, {
      type: "scratch_pad",
      content: event.content,
    });
  }

  // "done" and "error" are handled by the hook, not the reducer
  return messages;
}

function reduceTextEvent(
  messages: ChatMessage[],
  event: { type: "text"; content: string; done: boolean; mode?: StreamMode },
  model: string,
  streamMode: StreamMode,
): ChatMessage[] {
  const last = messages[messages.length - 1];

  // If the last message is a streaming assistant message, update it
  if (last?.role === "assistant" && last.status === "streaming") {
    const updated = { ...last, steps: [...last.steps] };

    if (event.done) {
      updated.status = "complete";
    } else {
      const mode = event.mode ?? streamMode;
      if (mode === "replace") {
        updated.content = event.content;
      } else {
        updated.content = updated.content + event.content;
      }
    }

    return [...messages.slice(0, -1), updated];
  }

  // No streaming assistant message yet — create one
  if (event.done && !event.content) {
    // Final empty sentinel — mark last assistant as complete if exists
    if (last?.role === "assistant") {
      return [...messages.slice(0, -1), { ...last, status: "complete" }];
    }
    return messages;
  }

  const newMsg: ChatMessage = {
    id: crypto.randomUUID(),
    role: "assistant",
    content: event.content,
    model,
    status: event.done ? "complete" : "streaming",
    streamMode,
    steps: [],
  };

  return [...messages, newMsg];
}

function getOrCreateAssistant(
  messages: ChatMessage[],
  model: string,
  streamMode: StreamMode,
): [ChatMessage[], ChatMessage] {
  const last = messages[messages.length - 1];
  if (last?.role === "assistant" && last.status === "streaming") {
    return [messages.slice(0, -1), { ...last, steps: [...last.steps] }];
  }

  const newMsg: ChatMessage = {
    id: crypto.randomUUID(),
    role: "assistant",
    content: "",
    model,
    status: "streaming",
    streamMode,
    steps: [],
  };

  return [messages, newMsg];
}

function pushStep(
  messages: ChatMessage[],
  model: string,
  streamMode: StreamMode,
  step: ChatStep,
): ChatMessage[] {
  const [rest, assistant] = getOrCreateAssistant(messages, model, streamMode);
  assistant.steps.push(step);
  return [...rest, assistant];
}

function attachToolResult(
  messages: ChatMessage[],
  toolCallId: string,
  output: string,
  isError: boolean,
): ChatMessage[] {
  const last = messages[messages.length - 1];
  if (!last || last.role !== "assistant") return messages;

  const updated = { ...last, steps: [...last.steps] };
  // Find matching tool_call step and add a tool_result step right after it
  const toolCallIndex = updated.steps.findIndex(
    (s) => s.type === "tool_call" && s.metadata?.toolCallId === toolCallId,
  );

  const resultStep: ChatStep = {
    type: "tool_result",
    content: output,
    metadata: { toolCallId, isError },
  };

  if (toolCallIndex >= 0) {
    // Insert result right after the tool_call
    updated.steps.splice(toolCallIndex + 1, 0, resultStep);
  } else {
    updated.steps.push(resultStep);
  }

  return [...messages.slice(0, -1), updated];
}

/**
 * Convert DB agent_messages rows into ChatMessage[] for history display.
 * Groups consecutive non-user rows into a single assistant message.
 */
export function agentMessagesToChat(
  dbMessages: Array<{
    id: string;
    type: string;
    role: string;
    content: string;
    metadata: Record<string, unknown>;
  }>,
  model: string,
): ChatMessage[] {
  const result: ChatMessage[] = [];

  for (const msg of dbMessages) {
    if (msg.type === "user") {
      result.push({
        id: msg.id,
        role: "user",
        content: msg.content,
        status: "complete",
        steps: [],
      });
      continue;
    }

    // Non-user row — belongs to the current assistant message
    let assistant = result[result.length - 1];
    if (!assistant || assistant.role !== "assistant") {
      assistant = {
        id: msg.id,
        role: "assistant",
        content: "",
        model,
        status: "complete",
        steps: [],
      };
      result.push(assistant);
    }

    if (msg.type === "assistant") {
      // Append text content (there may be multiple assistant text chunks
      // separated by tool calls in the same turn)
      if (assistant.content && msg.content) {
        assistant.content += msg.content;
      } else if (msg.content) {
        assistant.content = msg.content;
      }
    } else if (msg.type === "thinking") {
      assistant.steps.push({ type: "thinking", content: msg.content });
    } else if (msg.type === "tool_call") {
      assistant.steps.push({
        type: "tool_call",
        content: "",
        metadata: msg.metadata,
      });
    } else if (msg.type === "tool_result") {
      assistant.steps.push({
        type: "tool_result",
        content: msg.content,
        metadata: msg.metadata,
      });
    } else if (msg.type === "scratch_pad") {
      assistant.steps.push({ type: "scratch_pad", content: msg.content });
    }
  }

  return result;
}
```

**Step 2: Commit**

```bash
git add apps/web/src/features/ai/agent-chat-reducer.ts
git commit -m "feat(ai): add agent chat event reducer and history converter"
```

---

### Task 4: Create `useAgentChat` Hook

**Files:**
- Create: `apps/web/src/features/ai/use-agent-chat.ts`

**Step 1: Create the hook**

Create `apps/web/src/features/ai/use-agent-chat.ts`:

```ts
"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import type { AgentEvent, ChatMessage, AgentConversation } from "@procraft/shared";
import { getModelDefinition } from "@procraft/shared";
import { useAgentStream } from "./use-agent-stream";
import { reduceAgentEvent, agentMessagesToChat } from "./agent-chat-reducer";
import { getConversationMessages } from "./agent-queries";

interface UseAgentChatOptions {
  model: string;
  initialConversations: AgentConversation[];
}

export interface AgentChatState {
  messages: ChatMessage[];
  conversations: AgentConversation[];
  activeConversationId: string | null;
  isRunning: boolean;
  error: string | null;
  model: string;
  send: (message: string) => Promise<void>;
  approve: (tokenId: string) => Promise<void>;
  deny: (tokenId: string) => Promise<void>;
  selectConversation: (id: string) => void;
  deleteConversation: (id: string) => void;
  newChat: () => void;
}

export function useAgentChat(options: UseAgentChatOptions): AgentChatState {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [conversations, setConversations] = useState(options.initialConversations);
  const [isLoading, setIsLoading] = useState(false);

  const messagesRef = useRef<ChatMessage[]>([]);
  const prevEventsLengthRef = useRef(0);
  const activeModelRef = useRef(options.model);

  // Keep ref in sync
  messagesRef.current = messages;
  activeModelRef.current = options.model;

  const stream = useAgentStream({ model: options.model });

  // Process new events from the stream into ChatMessages
  useEffect(() => {
    if (!stream.events || stream.events.length === 0) return;
    if (stream.events.length <= prevEventsLengthRef.current) return;

    const newEvents = stream.events.slice(prevEventsLengthRef.current);
    prevEventsLengthRef.current = stream.events.length;

    setMessages((prev) => {
      let updated = prev;
      for (const event of newEvents) {
        updated = reduceAgentEvent(updated, event, activeModelRef.current);
      }
      return updated;
    });
  }, [stream.events]);

  // When a run completes, reload messages from DB for persistence
  const prevIsRunningRef = useRef(false);
  useEffect(() => {
    if (prevIsRunningRef.current && !stream.isRunning && stream.conversationId) {
      const convId = stream.conversationId;
      setActiveConversationId(convId);

      getConversationMessages(convId).then((dbMessages) => {
        const chatMessages = agentMessagesToChat(dbMessages, activeModelRef.current);
        setMessages(chatMessages);
      });

      // Refresh conversation list (update title, etc.)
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
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
          ...prev,
        ];
      });
    }
    prevIsRunningRef.current = stream.isRunning;
  }, [stream.isRunning, stream.conversationId]);

  const send = useCallback(
    async (message: string) => {
      const trimmed = message.trim();
      if (!trimmed || stream.isRunning) return;

      // Add user message immediately
      const userMsg: ChatMessage = {
        id: crypto.randomUUID(),
        role: "user",
        content: trimmed,
        status: "complete",
        steps: [],
      };
      setMessages((prev) => [...prev, userMsg]);
      prevEventsLengthRef.current = 0;

      await stream.send(trimmed, activeConversationId ?? undefined);
    },
    [stream, activeConversationId],
  );

  const selectConversation = useCallback(
    (id: string) => {
      stream.reset();
      prevEventsLengthRef.current = 0;
      setActiveConversationId(id);
      setIsLoading(true);

      getConversationMessages(id).then((dbMessages) => {
        // Find the conversation to get its model
        const conv = conversations.find((c) => c.id === id);
        const convModel = conv?.model ?? options.model;
        const chatMessages = agentMessagesToChat(dbMessages, convModel);
        setMessages(chatMessages);
        setIsLoading(false);
      });
    },
    [stream, conversations, options.model],
  );

  const deleteConversation = useCallback(
    async (id: string) => {
      const { deleteConversation: deleteConv } = await import("./agent-queries");
      await deleteConv(id);
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (activeConversationId === id) {
        setActiveConversationId(null);
        setMessages([]);
        stream.reset();
        prevEventsLengthRef.current = 0;
      }
    },
    [activeConversationId, stream],
  );

  const newChat = useCallback(() => {
    stream.reset();
    prevEventsLengthRef.current = 0;
    setActiveConversationId(null);
    setMessages([]);
  }, [stream]);

  return {
    messages,
    conversations,
    activeConversationId,
    isRunning: stream.isRunning,
    error: stream.error,
    model: options.model,
    send,
    approve: stream.approve,
    deny: stream.deny,
    selectConversation,
    deleteConversation,
    newChat,
  };
}
```

**Step 2: Commit**

```bash
git add apps/web/src/features/ai/use-agent-chat.ts
git commit -m "feat(ai): add useAgentChat hook with message state management"
```

---

### Task 5: Create DiffusionText Component

**Files:**
- Create: `apps/web/src/app/(dashboard)/admin/playground/diffusion-text.tsx`

**Step 1: Create the component**

Create `apps/web/src/app/(dashboard)/admin/playground/diffusion-text.tsx`:

```tsx
"use client";

import { useRef, useEffect, useMemo } from "react";

interface DiffusionTextProps {
  content: string;
}

/**
 * Renders text with a "crystallizing" effect for diffusion models.
 * Characters that changed since the last render appear blurred/faded,
 * then transition to crisp as they stabilize.
 */
export function DiffusionText({ content }: DiffusionTextProps) {
  const prevContentRef = useRef("");

  const chars = useMemo(() => {
    const prev = prevContentRef.current;
    return content.split("").map((char, i) => ({
      char,
      stable: i < prev.length && prev[i] === char,
    }));
  }, [content]);

  useEffect(() => {
    prevContentRef.current = content;
  }, [content]);

  return (
    <div className="whitespace-pre-wrap font-sans text-sm leading-relaxed">
      {chars.map((c, i) => (
        <span
          key={i}
          className={
            c.stable
              ? "opacity-100 blur-0 transition-[opacity,filter] duration-150"
              : "opacity-40 blur-[1px] transition-[opacity,filter] duration-150"
          }
        >
          {c.char}
        </span>
      ))}
      <span className="inline-block w-2 h-4 bg-primary/50 animate-pulse ml-0.5 align-middle" />
    </div>
  );
}
```

**Step 2: Commit**

```bash
git add apps/web/src/app/(dashboard)/admin/playground/diffusion-text.tsx
git commit -m "feat(ai): add DiffusionText component with crystallizing effect"
```

---

### Task 6: Create ChatMessageBubble Component

**Files:**
- Create: `apps/web/src/app/(dashboard)/admin/playground/chat-message-bubble.tsx`

This replaces the old `agent-message.tsx`. It renders a single `ChatMessage` — either user or assistant — with the correct streaming behavior and model label.

**Step 1: Create the component**

Create `apps/web/src/app/(dashboard)/admin/playground/chat-message-bubble.tsx`:

```tsx
"use client";

import { Bot, User, Brain, Database, StickyNote, AlertCircle, ShieldAlert } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { AI_MODELS } from "@procraft/shared";
import type { ChatMessage, ChatStep } from "@procraft/shared";
import { AgentStep } from "./agent-step";
import { ConfirmationStep } from "./confirmation-step";
import { DiffusionText } from "./diffusion-text";

interface ChatMessageBubbleProps {
  message: ChatMessage;
  onApprove: (tokenId: string) => Promise<void>;
  onDeny: (tokenId: string) => Promise<void>;
}

const markdownClasses =
  "prose prose-sm dark:prose-invert max-w-none prose-p:my-1 prose-headings:my-2 prose-ul:my-1 prose-ol:my-1 prose-pre:my-2 prose-code:before:content-none prose-code:after:content-none";

export function ChatMessageBubble({ message, onApprove, onDeny }: ChatMessageBubbleProps) {
  if (message.role === "user") {
    return (
      <div className="flex gap-3 justify-end">
        <div className="max-w-[80%] rounded-lg px-4 py-2 text-sm bg-primary text-primary-foreground">
          <pre className="whitespace-pre-wrap font-sans">{message.content}</pre>
        </div>
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-secondary">
          <User className="h-4 w-4" />
        </div>
      </div>
    );
  }

  // Assistant message
  const modelDef = message.model ? AI_MODELS[message.model] : undefined;

  return (
    <div className="flex gap-3 justify-start">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10">
        <Bot className="h-4 w-4 text-primary" />
      </div>
      <div className="max-w-[80%] space-y-1">
        {/* Steps that come before text (thinking, tool calls) */}
        {message.steps.length > 0 && (
          <div>
            {message.steps.map((step, i) => (
              <StepRenderer key={i} step={step} onApprove={onApprove} onDeny={onDeny} />
            ))}
          </div>
        )}

        {/* Message content */}
        {message.content && (
          <div className="rounded-lg px-4 py-2 text-sm bg-muted">
            <MessageContent message={message} />
          </div>
        )}

        {/* Model label */}
        {modelDef && (
          <p className="text-xs text-muted-foreground px-1">
            {modelDef.displayName}
          </p>
        )}
      </div>
    </div>
  );
}

function MessageContent({ message }: { message: ChatMessage }) {
  // Streaming: use mode-specific renderer
  if (message.status === "streaming") {
    if (message.streamMode === "replace") {
      return <DiffusionText content={message.content} />;
    }
    // Append mode — render markdown with blinking cursor
    return (
      <div className={markdownClasses}>
        <ReactMarkdown remarkPlugins={[remarkGfm]}>
          {message.content}
        </ReactMarkdown>
        <span className="inline-block w-2 h-4 bg-primary/50 animate-pulse ml-0.5 align-middle" />
      </div>
    );
  }

  // Complete — static markdown
  return (
    <div className={markdownClasses}>
      <ReactMarkdown remarkPlugins={[remarkGfm]}>
        {message.content}
      </ReactMarkdown>
    </div>
  );
}

function StepRenderer({
  step,
  onApprove,
  onDeny,
}: {
  step: ChatStep;
  onApprove: (tokenId: string) => Promise<void>;
  onDeny: (tokenId: string) => Promise<void>;
}) {
  if (step.type === "thinking") {
    return (
      <AgentStep icon={<Brain className="h-3 w-3" />} label="Thinking...">
        <p className="whitespace-pre-wrap">{step.content}</p>
      </AgentStep>
    );
  }

  if (step.type === "tool_call") {
    const meta = step.metadata as {
      toolCallId?: string;
      name?: string;
      input?: Record<string, unknown>;
    };
    return (
      <AgentStep icon={<Database className="h-3 w-3" />} label={`Used: ${meta.name ?? "unknown"}`}>
        <div className="space-y-2">
          <div>
            <span className="font-medium">Input:</span>
            <pre className="mt-1 whitespace-pre-wrap overflow-x-auto">
              {JSON.stringify(meta.input ?? {}, null, 2)}
            </pre>
          </div>
        </div>
      </AgentStep>
    );
  }

  if (step.type === "tool_result") {
    const meta = step.metadata as { toolCallId?: string; isError?: boolean };
    return (
      <AgentStep
        icon={<Database className="h-3 w-3" />}
        label={meta.isError ? "Tool Error" : "Tool Result"}
      >
        <pre className="whitespace-pre-wrap overflow-x-auto max-h-60 overflow-y-auto">
          {step.content}
        </pre>
      </AgentStep>
    );
  }

  if (step.type === "confirmation_request") {
    const meta = step.metadata as {
      tokenId?: string;
      name?: string;
      input?: Record<string, unknown>;
    };
    if (!meta.tokenId) return null;
    return (
      <ConfirmationStep
        name={meta.name ?? "unknown"}
        input={meta.input ?? {}}
        tokenId={meta.tokenId}
        onApprove={onApprove}
        onDeny={onDeny}
      />
    );
  }

  if (step.type === "scratch_pad") {
    return (
      <AgentStep icon={<StickyNote className="h-3 w-3" />} label="Updated scratch pad">
        <pre className="whitespace-pre-wrap">{step.content}</pre>
      </AgentStep>
    );
  }

  return null;
}
```

**Step 2: Commit**

```bash
git add apps/web/src/app/(dashboard)/admin/playground/chat-message-bubble.tsx
git commit -m "feat(ai): add ChatMessageBubble component with mode-aware rendering"
```

---

### Task 7: Rewrite AgentChat to Use New System

**Files:**
- Modify: `apps/web/src/app/(dashboard)/admin/playground/agent-chat.tsx` (full rewrite)

This replaces the entire `agent-chat.tsx` with a simplified version that renders from `ChatMessage[]` via `useAgentChat`. All the `streamBlocks`, `turns`, `msgToEvent`, `pendingUserMessage` logic is eliminated.

**Step 1: Rewrite `agent-chat.tsx`**

Replace the entire contents of `apps/web/src/app/(dashboard)/admin/playground/agent-chat.tsx`:

```tsx
"use client";

import { useState, useRef, useEffect, useCallback } from "react";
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
import { useAgentChat } from "@/features/ai/use-agent-chat";
import { ChatMessageBubble } from "./chat-message-bubble";
import { ConversationSidebar } from "./conversation-sidebar";

interface AgentChatProps {
  initialConversations: AgentConversation[];
}

export function AgentChat({ initialConversations }: AgentChatProps) {
  const [input, setInput] = useState("");
  const [model, setModel] = useState("claude-sonnet-4-6");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const scrollRef = useRef<HTMLDivElement>(null);

  const chat = useAgentChat({ model, initialConversations });

  const scrollToBottom = useCallback(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [chat.messages, scrollToBottom]);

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

  const hasContent = chat.messages.length > 0;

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
        <div ref={scrollRef} className="flex-1 overflow-y-auto py-4">
          {!hasContent ? (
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
              {chat.messages.map((msg) => (
                <ChatMessageBubble
                  key={msg.id}
                  message={msg}
                  onApprove={chat.approve}
                  onDeny={chat.deny}
                />
              ))}

              {/* Loading indicator before any streaming content */}
              {chat.isRunning &&
                chat.messages[chat.messages.length - 1]?.role === "user" && (
                  <div className="flex gap-3 justify-start">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10">
                      <Bot className="h-4 w-4 text-primary" />
                    </div>
                    <div className="max-w-[80%] rounded-lg px-4 py-2 text-sm bg-muted">
                      <Loader2 className="h-4 w-4 animate-spin" />
                    </div>
                  </div>
                )}

              {chat.error && (
                <div className="text-sm text-destructive px-1">
                  Error: {chat.error}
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
      </div>
    </div>
  );
}
```

**Step 2: Delete old `agent-message.tsx`**

This file is fully replaced by `chat-message-bubble.tsx`. Remove it:

```bash
git rm apps/web/src/app/(dashboard)/admin/playground/agent-message.tsx
```

**Step 3: Commit**

```bash
git add apps/web/src/app/(dashboard)/admin/playground/agent-chat.tsx
git commit -m "feat(ai): rewrite AgentChat to use ChatMessage model

Replaces raw event rendering with ChatMessage-based rendering.
Eliminates streamBlocks, turns, msgToEvent conversion.
Fixes Claude garbled streaming, conversation selection, and
Mercury truncation (with Inception provider fix)."
```

---

### Task 8: Verify and Clean Up

**Step 1: Verify the build compiles**

```bash
cd /c/Users/Keega/Documents/Procraft/lab/procraft && npm run build:web
```

Expected: Build succeeds with no TypeScript errors.

**Step 2: Fix any compilation errors**

If there are import or type errors, fix them.

**Step 3: Manual testing checklist**

Start the dev server and test each scenario:

```bash
npm run dev:web
```

Open http://localhost:3000/admin/playground and verify:

1. **New chat with Claude Sonnet**: Send a message, verify text streams token-by-token without garbling. Send a second message in same conversation — verify the second response doesn't include text from the first.
2. **New chat with Mercury 2**: Send a message, verify full response comes through (not truncated). Verify crystallizing blur effect on text while streaming.
3. **Conversation selection**: Click a conversation in sidebar, verify messages load. Send a message — verify it continues the same conversation (not a new one). Check the conversation sidebar still shows the same item as active.
4. **Model label**: Verify each assistant message shows the model name below the bubble.
5. **Tool calls**: Ask the agent to query the database. Verify tool call steps render correctly with input/output.
6. **Confirmation flow**: Ask the agent to modify data. Verify the confirmation prompt appears with Approve/Deny buttons.

**Step 4: If all tests pass, commit any fixups**

```bash
git add -A
git commit -m "fix(ai): post-integration fixups for agent chat messaging"
```

---

### Task 9: Update Feature Documentation

**Files:**
- Modify: `apps/web/src/features/ai/CLAUDE.md`

**Step 1: Update the AI feature docs**

Update `apps/web/src/features/ai/CLAUDE.md` to document the new architecture. Add a section after "Agent System":

```markdown
### Chat Message Model

The agent playground UI uses a `ChatMessage` abstraction rather than rendering raw `AgentEvent`s directly.

- `agent-chat-reducer.ts` — Pure reducer: `reduceAgentEvent(messages, event, model) -> messages`. Converts streaming events into ChatMessage objects. Also exports `agentMessagesToChat()` for converting DB rows to ChatMessages.
- `use-agent-chat.ts` — Orchestrator hook wrapping `useAgentStream`. Manages ChatMessage[] state, conversation selection, and event-to-message reduction. Single source of truth for active conversation ID.
- `ChatMessageBubble` — Renders a single ChatMessage with mode-aware streaming (DiffusionText for replace mode, markdown + cursor for append mode) and model label.
- `DiffusionText` — Character-level crystallizing effect for diffusion model streaming. Compares current/previous text positionally, blurs changed characters.

Rendering modes:
- **Append (Claude):** Token-by-token markdown with blinking cursor
- **Replace (Mercury):** Crystallizing text with blur transition on changed characters
- **Complete:** Static ReactMarkdown (both modes, history)
```

**Step 2: Commit**

```bash
git add apps/web/src/features/ai/CLAUDE.md
git commit -m "docs(ai): update feature docs with ChatMessage architecture"
```
