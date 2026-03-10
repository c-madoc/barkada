# Mercury2 Playground Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add an admin-only chat playground page at `/admin/playground` that integrates with Inception Labs' Mercury2 diffusion LLM API, including streaming and diffusion visualization.

**Architecture:** Next.js API route proxies requests to `https://api.inceptionlabs.ai/v1/chat/completions` keeping the API key server-side. Client-side chat UI uses raw `fetch` + `ReadableStream` for SSE streaming. The `diffusing: true` parameter enables the unique diffusion visualization where text materializes from noise.

**Tech Stack:** Next.js 16 API routes, React state for chat, SSE streaming via ReadableStream, ShadCN UI components, Lucide icons.

---

### Task 1: Add Environment Variable

**Files:**
- Modify: `apps/web/.env.example`
- Modify: `apps/web/.env.local` (local only, not committed)

**Step 1: Add placeholder to .env.example**

Add to the end of `apps/web/.env.example`:

```
# Inception Labs Mercury2 API (admin playground)
INCEPTION_API_KEY=your-inception-api-key
```

**Step 2: Add real key to .env.local**

Add to `apps/web/.env.local`:

```
INCEPTION_API_KEY=<your-actual-key>
```

**Step 3: Commit**

```bash
git add apps/web/.env.example
git commit -m "chore: add INCEPTION_API_KEY env var placeholder"
```

---

### Task 2: Add Nav Item and Page Route

**Files:**
- Modify: `apps/web/src/lib/nav.ts`

**Step 1: Add FlaskConical import and nav item**

In `apps/web/src/lib/nav.ts`:

1. Add `FlaskConical` to the lucide-react import
2. Add to the end of `adminNavItems` array (before the closing bracket):

```ts
{ title: "Playground", href: "/admin/playground", icon: FlaskConical },
```

3. Add to `pageRoutes`:

```ts
"/admin/playground": {
  title: "Playground",
  description: "Test Mercury2 diffusion language model",
},
```

**Step 2: Commit**

```bash
git add apps/web/src/lib/nav.ts
git commit -m "feat: add Playground to admin sidebar nav"
```

---

### Task 3: Create API Route (Streaming Proxy)

**Files:**
- Create: `apps/web/src/app/api/playground/chat/route.ts`

**Step 1: Create the API route**

```ts
import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

export async function POST(req: Request) {
  // Auth check: verify user is admin
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (!profile || (profile.role !== "admin" && profile.role !== "super_admin")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const apiKey = process.env.INCEPTION_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "INCEPTION_API_KEY not configured" },
      { status: 500 }
    );
  }

  const body = await req.json();
  const { messages, model = "mercury-2", diffusing = false } = body;

  if (!messages || !Array.isArray(messages)) {
    return NextResponse.json(
      { error: "messages array required" },
      { status: 400 }
    );
  }

  const response = await fetch(
    "https://api.inceptionlabs.ai/v1/chat/completions",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages,
        max_tokens: 4096,
        stream: true,
        diffusing,
      }),
    }
  );

  if (!response.ok) {
    const errorText = await response.text();
    return NextResponse.json(
      { error: `Mercury API error: ${response.status}`, details: errorText },
      { status: response.status }
    );
  }

  // Pipe the SSE stream directly back to the client
  return new Response(response.body, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}
```

**Step 2: Commit**

```bash
git add apps/web/src/app/api/playground/chat/route.ts
git commit -m "feat: add Mercury2 streaming proxy API route"
```

---

### Task 4: Create Chat UI Component

**Files:**
- Create: `apps/web/src/app/(dashboard)/admin/playground/playground-chat.tsx`

**Step 1: Create the client component**

This is the main chat interface. It manages:
- Message history (in-memory state)
- Streaming fetch to `/api/playground/chat`
- SSE chunk parsing
- Model selection and diffusion toggle
- Auto-scroll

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
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Send, RotateCcw, Bot, User, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

interface Message {
  role: "user" | "assistant";
  content: string;
}

export function PlaygroundChat() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [model, setModel] = useState("mercury-2");
  const [diffusing, setDiffusing] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const scrollToBottom = useCallback(() => {
    if (scrollRef.current) {
      const scrollContainer = scrollRef.current.querySelector(
        "[data-radix-scroll-area-viewport]"
      );
      if (scrollContainer) {
        scrollContainer.scrollTop = scrollContainer.scrollHeight;
      }
    }
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  const handleSubmit = async () => {
    const trimmed = input.trim();
    if (!trimmed || isStreaming) return;

    const userMessage: Message = { role: "user", content: trimmed };
    const newMessages = [...messages, userMessage];
    setMessages(newMessages);
    setInput("");
    setIsStreaming(true);

    const assistantMessage: Message = { role: "assistant", content: "" };
    setMessages([...newMessages, assistantMessage]);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const response = await fetch("/api/playground/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: newMessages.map((m) => ({
            role: m.role,
            content: m.content,
          })),
          model,
          diffusing,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const error = await response.json();
        setMessages((prev) => {
          const updated = [...prev];
          updated[updated.length - 1] = {
            role: "assistant",
            content: `Error: ${error.error || "Request failed"}`,
          };
          return updated;
        });
        setIsStreaming(false);
        return;
      }

      const reader = response.body?.getReader();
      if (!reader) {
        setIsStreaming(false);
        return;
      }

      const decoder = new TextDecoder();
      let accumulated = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        const lines = chunk.split("\n");

        for (const line of lines) {
          if (line.startsWith("data: ")) {
            const data = line.slice(6);
            if (data === "[DONE]") continue;
            try {
              const parsed = JSON.parse(data);
              const delta = parsed.choices?.[0]?.delta?.content;
              if (delta) {
                accumulated += delta;
                const current = accumulated;
                setMessages((prev) => {
                  const updated = [...prev];
                  updated[updated.length - 1] = {
                    role: "assistant",
                    content: current,
                  };
                  return updated;
                });
              }
            } catch {
              // Skip malformed JSON chunks
            }
          }
        }
      }
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        setMessages((prev) => {
          const updated = [...prev];
          updated[updated.length - 1] = {
            role: "assistant",
            content: "Error: Connection failed. Check the console for details.",
          };
          return updated;
        });
      }
    } finally {
      setIsStreaming(false);
      abortRef.current = null;
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleNewChat = () => {
    if (abortRef.current) abortRef.current.abort();
    setMessages([]);
    setInput("");
    setIsStreaming(false);
  };

  return (
    <div className="flex h-[calc(100vh-8rem)] flex-col">
      {/* Toolbar */}
      <div className="flex items-center gap-4 border-b pb-4">
        <Select value={model} onValueChange={setModel}>
          <SelectTrigger className="w-[200px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="mercury-2">Mercury 2</SelectItem>
            <SelectItem value="mercury-coder-small">
              Mercury Coder Small
            </SelectItem>
          </SelectContent>
        </Select>

        <div className="flex items-center gap-2">
          <Switch
            id="diffusing"
            checked={diffusing}
            onCheckedChange={setDiffusing}
          />
          <Label htmlFor="diffusing" className="text-sm">
            Show Diffusion
          </Label>
        </div>

        <Button variant="outline" size="sm" onClick={handleNewChat}>
          <RotateCcw className="mr-2 h-4 w-4" />
          New Chat
        </Button>
      </div>

      {/* Messages */}
      <ScrollArea ref={scrollRef} className="flex-1 py-4">
        {messages.length === 0 ? (
          <div className="flex h-full items-center justify-center text-muted-foreground">
            <div className="text-center">
              <Bot className="mx-auto h-12 w-12 mb-4 opacity-50" />
              <p className="text-lg font-medium">Mercury2 Playground</p>
              <p className="text-sm">
                Send a message to start experimenting with diffusion LLM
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
                  <pre className="whitespace-pre-wrap font-sans">
                    {message.content}
                    {isStreaming &&
                      i === messages.length - 1 &&
                      message.role === "assistant" &&
                      message.content === "" && (
                        <Loader2 className="inline h-4 w-4 animate-spin" />
                      )}
                  </pre>
                </div>
                {message.role === "user" && (
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-secondary">
                    <User className="h-4 w-4" />
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </ScrollArea>

      {/* Input */}
      <div className="border-t pt-4">
        <div className="flex gap-2">
          <Textarea
            ref={textareaRef}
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

**Step 2: Commit**

```bash
git add apps/web/src/app/\(dashboard\)/admin/playground/playground-chat.tsx
git commit -m "feat: add Mercury2 playground chat client component"
```

---

### Task 5: Create Admin Playground Page

**Files:**
- Create: `apps/web/src/app/(dashboard)/admin/playground/page.tsx`

**Step 1: Create the page**

```tsx
import { PlaygroundChat } from "./playground-chat";

export default function PlaygroundPage() {
  return (
    <div className="space-y-8">
      <div className="hidden md:block">
        <h1 className="text-3xl font-bold tracking-tight">Playground</h1>
        <p className="text-muted-foreground">
          Test Mercury2 diffusion language model.
        </p>
      </div>

      <PlaygroundChat />
    </div>
  );
}
```

**Step 2: Commit**

```bash
git add apps/web/src/app/\(dashboard\)/admin/playground/page.tsx
git commit -m "feat: add admin playground page"
```

---

### Task 6: Manual Test

**Step 1: Start the dev server**

```bash
npm run dev:web
```

**Step 2: Navigate to http://localhost:3000/admin/playground**

Verify:
- Page loads with "Playground" title
- Sidebar shows "Playground" in admin section with flask icon
- Model selector shows Mercury 2 and Mercury Coder Small
- Diffusion toggle works
- Sending a message streams a response
- With "Show Diffusion" enabled, you see the diffusion refinement effect
- New Chat button clears the conversation
- Non-admin users redirected to /dashboard

**Step 3: Final commit if any adjustments needed**

---

### Task 7: Update .env.example and Setup Docs

**Step 1: Update setup-template skill if needed**

If the `INCEPTION_API_KEY` needs to be documented for new project setup, note that it's optional (playground won't work without it, but the app runs fine).

**Step 2: Final commit**

```bash
git add -A
git commit -m "feat: Mercury2 diffusion LLM playground for admin"
```
