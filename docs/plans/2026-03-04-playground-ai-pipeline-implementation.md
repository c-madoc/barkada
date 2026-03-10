# Playground AI Pipeline Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Rewire the admin playground chat to use the centralized AI pipeline (`useAIStream` hook → Trigger.dev tasks → Realtime streams → usage logging) instead of directly proxying to Inception Labs' API. Remove the Deep Reasoning tab. Support all models from `AI_MODELS`.

**Architecture:** The playground chat component replaces its raw `fetch`+SSE streaming with the existing `useAIStream` hook. Model selection is driven by the `AI_MODELS` registry from `@procraft/shared`. Diffusion visualization is auto-detected from the model's `streamMode`. Dead code (direct proxy routes, reasoning tab) is deleted.

**Tech Stack:** Next.js 16, React, `useAIStream` hook, Trigger.dev Realtime, `@procraft/shared` AI config, ShadCN UI

---

### Task 1: Delete Dead Code (Reasoning Tab + Direct Proxy Routes)

**Files:**
- Delete: `apps/web/src/app/(dashboard)/admin/playground/playground-reasoning.tsx`
- Delete: `apps/web/src/app/(dashboard)/admin/playground/reasoning-timeline.tsx`
- Delete: `apps/web/src/app/(dashboard)/admin/playground/timeline-node.tsx`
- Delete: `apps/web/src/app/api/playground/reason/route.ts`
- Delete: `apps/web/src/app/api/playground/chat/route.ts`

**Step 1: Delete reasoning tab components**

Delete these three files:
- `apps/web/src/app/(dashboard)/admin/playground/playground-reasoning.tsx`
- `apps/web/src/app/(dashboard)/admin/playground/reasoning-timeline.tsx`
- `apps/web/src/app/(dashboard)/admin/playground/timeline-node.tsx`

**Step 2: Delete direct proxy API routes**

Delete these two files:
- `apps/web/src/app/api/playground/chat/route.ts`
- `apps/web/src/app/api/playground/reason/route.ts`

If the `apps/web/src/app/api/playground/` directory is now empty, delete it too.

**Step 3: Commit**

```bash
git add -A apps/web/src/app/api/playground/ apps/web/src/app/(dashboard)/admin/playground/playground-reasoning.tsx apps/web/src/app/(dashboard)/admin/playground/reasoning-timeline.tsx apps/web/src/app/(dashboard)/admin/playground/timeline-node.tsx
git commit -m "refactor(playground): remove reasoning tab and direct proxy routes"
```

---

### Task 2: Simplify page.tsx (Remove Tabs)

**Files:**
- Modify: `apps/web/src/app/(dashboard)/admin/playground/page.tsx`

**Step 1: Rewrite page.tsx**

Replace the current tabbed layout with a simple page that renders `PlaygroundChat` directly. Remove the `Tabs`, `PlaygroundReasoning` imports.

```tsx
import { PlaygroundChat } from "./playground-chat";

export default function PlaygroundPage() {
  return (
    <div className="space-y-8">
      <div className="hidden md:block">
        <h1 className="text-3xl font-bold tracking-tight">AI Playground</h1>
        <p className="text-muted-foreground">
          Experiment with AI models.
        </p>
      </div>

      <PlaygroundChat />
    </div>
  );
}
```

**Step 2: Verify no build errors**

Run: `npm run build:web`
Expected: Build succeeds (may have other warnings, but no errors from playground)

**Step 3: Commit**

```bash
git add apps/web/src/app/(dashboard)/admin/playground/page.tsx
git commit -m "refactor(playground): simplify page, remove tabs layout"
```

---

### Task 3: Rewire PlaygroundChat to useAIStream

This is the main task. Replace the raw fetch+SSE logic with the `useAIStream` hook and populate the model selector from `AI_MODELS`.

**Files:**
- Modify: `apps/web/src/app/(dashboard)/admin/playground/playground-chat.tsx`

**Step 1: Rewrite playground-chat.tsx**

Key changes:
- Import `useAIStream` from `@/features/ai/use-ai-stream`
- Import `AI_MODELS`, `getModelDefinition` from `@procraft/shared`
- Model selector: iterate `Object.values(AI_MODELS)` for all models
- Auto-detect diffusion: check `getModelDefinition(model).streamMode === "replace"`
- Remove: `AbortController`, `fetch`, SSE parsing, manual `accumulated` tracking
- Chat history: maintain `messages` state, pass to `send()` on each submission
- Diffusion char ages: track in component by comparing previous `content` to current `content` from the hook via a `useRef` + `useEffect`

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
import { Send, RotateCcw, Bot, User, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { DiffusionText, MAX_AGE } from "./diffusion-text";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { useAIStream } from "@/features/ai/use-ai-stream";
import { AI_MODELS, getModelDefinition } from "@procraft/shared";
import type { AIMessage } from "@procraft/shared";

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  charAges?: number[];
}

export function PlaygroundChat() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [model, setModel] = useState("claude-sonnet-4-6");
  const scrollRef = useRef<HTMLDivElement>(null);

  // Diffusion tracking refs
  const prevContentRef = useRef("");
  const charAgesRef = useRef<number[]>([]);

  const isDiffusion = getModelDefinition(model).streamMode === "replace";

  const { content, isStreaming, error, send, reset } = useAIStream({ model });

  const scrollToBottom = useCallback(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, content, scrollToBottom]);

  // Update the assistant message as streaming content arrives
  useEffect(() => {
    if (!isStreaming && !content) return;

    setMessages((prev) => {
      const updated = [...prev];
      const lastIdx = updated.length - 1;
      if (lastIdx < 0 || updated[lastIdx].role !== "assistant") return prev;

      if (isDiffusion && content) {
        // Compute character ages by comparing with previous content
        const prevContent = prevContentRef.current;
        const prevAges = charAgesRef.current;
        const newAges: number[] = [];

        for (let i = 0; i < content.length; i++) {
          if (i < prevContent.length && content[i] === prevContent[i]) {
            newAges.push(Math.min((prevAges[i] ?? 0) + 1, MAX_AGE));
          } else {
            newAges.push(0);
          }
        }

        prevContentRef.current = content;
        charAgesRef.current = newAges;

        updated[lastIdx] = {
          role: "assistant",
          content,
          charAges: newAges,
        };
      } else {
        updated[lastIdx] = { role: "assistant", content };
      }

      return updated;
    });
  }, [content, isStreaming, isDiffusion]);

  // When streaming finishes, clear charAges so final message renders as plain text
  useEffect(() => {
    if (!isStreaming && content) {
      setMessages((prev) => {
        const updated = [...prev];
        const lastIdx = updated.length - 1;
        if (lastIdx >= 0 && updated[lastIdx].role === "assistant") {
          updated[lastIdx] = { role: "assistant", content };
        }
        return updated;
      });
      // Reset diffusion tracking for next message
      prevContentRef.current = "";
      charAgesRef.current = [];
    }
  }, [isStreaming, content]);

  const handleSubmit = async () => {
    const trimmed = input.trim();
    if (!trimmed || isStreaming) return;

    const userMessage: ChatMessage = { role: "user", content: trimmed };
    const newMessages = [...messages, userMessage];

    // Add user message + empty assistant placeholder
    setMessages([...newMessages, { role: "assistant", content: "" }]);
    setInput("");

    // Reset diffusion tracking
    prevContentRef.current = "";
    charAgesRef.current = [];

    // Build AIMessage array for the hook
    const aiMessages: AIMessage[] = newMessages.map((m) => ({
      role: m.role,
      content: m.content,
    }));

    // Reset hook state and send
    reset();
    await send(aiMessages);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleNewChat = () => {
    reset();
    setMessages([]);
    setInput("");
    prevContentRef.current = "";
    charAgesRef.current = [];
  };

  return (
    <div className="flex h-[calc(100vh-12rem)] flex-col">
      {/* Toolbar */}
      <div className="flex items-center gap-4 border-b pb-4">
        <Select value={model} onValueChange={setModel}>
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

        {isDiffusion && (
          <span className="text-xs text-muted-foreground">
            Diffusion mode
          </span>
        )}

        <Button variant="outline" size="sm" onClick={handleNewChat}>
          <RotateCcw className="mr-2 h-4 w-4" />
          New Chat
        </Button>
      </div>

      {/* Messages */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto py-4">
        {messages.length === 0 ? (
          <div className="flex h-full items-center justify-center text-muted-foreground">
            <div className="text-center">
              <Bot className="mx-auto h-12 w-12 mb-4 opacity-50" />
              <p className="text-lg font-medium">AI Playground</p>
              <p className="text-sm">
                Send a message to start experimenting
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-4 px-1">
            {messages.map((message, i) => (
              <div
                key={i}
                className={cn(
                  "flex gap-3",
                  message.role === "user" ? "justify-end" : "justify-start"
                )}
              >
                {message.role === "assistant" && (
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10">
                    <Bot className="h-4 w-4 text-primary" />
                  </div>
                )}
                <div
                  className={cn(
                    "max-w-[80%] rounded-lg px-4 py-2 text-sm",
                    message.role === "user"
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted"
                  )}
                >
                  {message.charAges ? (
                    <pre className="whitespace-pre-wrap font-sans">
                      <DiffusionText
                        content={message.content}
                        charAges={message.charAges}
                      />
                    </pre>
                  ) : message.role === "assistant" && message.content ? (
                    <div className="prose prose-sm dark:prose-invert max-w-none prose-p:my-1 prose-headings:my-2 prose-ul:my-1 prose-ol:my-1 prose-pre:my-2 prose-code:before:content-none prose-code:after:content-none">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>
                        {message.content}
                      </ReactMarkdown>
                    </div>
                  ) : (
                    <pre className="whitespace-pre-wrap font-sans">
                      {message.content}
                      {isStreaming &&
                        i === messages.length - 1 &&
                        message.role === "assistant" &&
                        message.content === "" && (
                          <Loader2 className="inline h-4 w-4 animate-spin" />
                        )}
                    </pre>
                  )}
                </div>
                {message.role === "user" && (
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-secondary">
                    <User className="h-4 w-4" />
                  </div>
                )}
              </div>
            ))}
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
            placeholder="Type a message... (Enter to send, Shift+Enter for newline)"
            className="min-h-[44px] max-h-[200px] resize-none"
            rows={1}
            disabled={isStreaming}
          />
          <Button
            onClick={handleSubmit}
            disabled={!input.trim() || isStreaming}
            size="icon"
            className="h-[44px] w-[44px] shrink-0"
          >
            {isStreaming ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
```

**Step 2: Verify build**

Run: `npm run build:web`
Expected: Build succeeds

**Step 3: Commit**

```bash
git add apps/web/src/app/(dashboard)/admin/playground/playground-chat.tsx
git commit -m "feat(playground): rewire chat to use centralized AI pipeline"
```

---

### Task 4: Manual Smoke Test

**Step 1: Start dev servers**

Run: `npm run dev:all` (needs web + Trigger.dev dev server for Realtime)

**Step 2: Test in browser**

1. Navigate to `/admin/playground` (must be logged in as admin)
2. Select "Claude Sonnet 4.6" → send a message → verify streaming response with markdown rendering
3. Select "Mercury 2" → send a message → verify streaming with diffusion visualization (green character aging)
4. Select "Mercury Coder" → send a message → verify streaming with diffusion
5. Click "New Chat" → verify messages clear
6. Check Supabase `ai_usage_log` table → verify entries were created for each message

**Step 3: Commit if any fixes were needed**

```bash
git add -A
git commit -m "fix(playground): smoke test fixes"
```
