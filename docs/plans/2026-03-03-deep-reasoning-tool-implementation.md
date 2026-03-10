# Deep Reasoning Tool Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add a multi-phase reasoning tool to the admin playground that uses Claude as the orchestrator and Mercury 2 for parallel diffusion-visualized research.

**Architecture:** Single SSE endpoint `/api/playground/reason` orchestrates three phases: Claude decomposes the query (Phase 1), Mercury 2 runs parallel diffusion research (Phase 2), Claude synthesizes results (Phase 3). The frontend renders a vertical timeline with live diffusion text for each research agent.

**Tech Stack:** Next.js API routes, Anthropic SDK (`@anthropic-ai/sdk`), Inception Labs API, ShadCN UI (Tabs), SSE streaming

---

### Task 1: Install Anthropic SDK and add env var

**Files:**
- Modify: `apps/web/.env.example`
- Modify: `apps/web/.env.local` (manual — add your key)

**Step 1: Install the Anthropic SDK**

Run: `npm install @anthropic-ai/sdk -w apps/web`

**Step 2: Add ANTHROPIC_API_KEY to env.example**

In `apps/web/.env.example`, add after the Inception Labs section:

```
# Anthropic API (admin playground deep reasoning)
ANTHROPIC_API_KEY=your-anthropic-api-key
```

**Step 3: Add your actual key to .env.local**

Add `ANTHROPIC_API_KEY=sk-ant-...` to `apps/web/.env.local`.

**Step 4: Commit**

```bash
git add apps/web/.env.example package.json apps/web/package.json package-lock.json
git commit -m "chore: add Anthropic SDK dependency and env var placeholder"
```

---

### Task 2: Extract DiffusionText into shared component

The existing `DiffusionText` component and `AGE_COLORS`/`MAX_AGE` constants live inside `playground-chat.tsx`. Extract them so both the chat and reasoning views can use them.

**Files:**
- Create: `apps/web/src/app/(dashboard)/admin/playground/diffusion-text.tsx`
- Modify: `apps/web/src/app/(dashboard)/admin/playground/playground-chat.tsx`

**Step 1: Create diffusion-text.tsx**

```tsx
"use client";

// 5 fade levels: bright green → transparent
export const AGE_COLORS = [
  "rgba(34, 197, 94, 0.50)", // age 0 — just appeared / changed
  "rgba(34, 197, 94, 0.38)",
  "rgba(34, 197, 94, 0.26)",
  "rgba(34, 197, 94, 0.16)",
  "rgba(34, 197, 94, 0.08)", // age 4 — almost settled
  // age 5+ → no highlight
];
export const MAX_AGE = AGE_COLORS.length;

export function DiffusionText({
  content,
  charAges,
}: {
  content: string;
  charAges: number[];
}) {
  // Group consecutive characters with the same age into spans
  const groups: { text: string; age: number }[] = [];
  for (let i = 0; i < content.length; i++) {
    const age = charAges[i] ?? MAX_AGE;
    if (groups.length > 0 && groups[groups.length - 1].age === age) {
      groups[groups.length - 1].text += content[i];
    } else {
      groups.push({ text: content[i], age });
    }
  }

  return (
    <>
      {groups.map((group, i) =>
        group.age >= MAX_AGE ? (
          <span key={i}>{group.text}</span>
        ) : (
          <span
            key={i}
            style={{
              backgroundColor: AGE_COLORS[group.age],
              borderRadius: "2px",
              transition: "background-color 150ms ease",
            }}
          >
            {group.text}
          </span>
        )
      )}
    </>
  );
}
```

**Step 2: Update playground-chat.tsx to import from the new file**

Remove the `AGE_COLORS`, `MAX_AGE`, and `DiffusionText` definitions from `playground-chat.tsx`. Add:

```tsx
import { DiffusionText, AGE_COLORS, MAX_AGE } from "./diffusion-text";
```

Remove the inline definitions of `AGE_COLORS` (lines 25-32), `MAX_AGE` (line 33), and `DiffusionText` (lines 35-73).

**Step 3: Verify the existing chat still works**

Run: `npm run build:web`
Expected: Build succeeds, no import errors.

**Step 4: Commit**

```bash
git add apps/web/src/app/\(dashboard\)/admin/playground/diffusion-text.tsx apps/web/src/app/\(dashboard\)/admin/playground/playground-chat.tsx
git commit -m "refactor: extract DiffusionText into shared component"
```

---

### Task 3: Create the reasoning API route

This is the server-side orchestrator. It handles all three phases in a single SSE stream.

**Files:**
- Create: `apps/web/src/app/api/playground/reason/route.ts`

**Step 1: Create the route file**

```typescript
import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";

export const maxDuration = 120; // Allow up to 2 minutes for full pipeline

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

  if (
    !profile ||
    (profile.role !== "admin" && profile.role !== "super_admin")
  ) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const anthropicKey = process.env.ANTHROPIC_API_KEY;
  const inceptionKey = process.env.INCEPTION_API_KEY;

  if (!anthropicKey) {
    return NextResponse.json(
      { error: "ANTHROPIC_API_KEY not configured" },
      { status: 500 }
    );
  }
  if (!inceptionKey) {
    return NextResponse.json(
      { error: "INCEPTION_API_KEY not configured" },
      { status: 500 }
    );
  }

  const body = await req.json();
  const { query, clarification } = body;

  if (!query || typeof query !== "string") {
    return NextResponse.json(
      { error: "query string required" },
      { status: 400 }
    );
  }

  const anthropic = new Anthropic({ apiKey: anthropicKey });

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: string, data: unknown) => {
        controller.enqueue(
          encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
        );
      };

      try {
        // ─── PHASE 1: Understanding (Claude) ───
        send("phase", { phase: 1, status: "running", title: "Understanding" });

        const plan = await runPhase1(anthropic, query, clarification, send);

        // Check if clarification is needed
        if (plan.clarification_needed && !clarification) {
          send("clarification", {
            id: "clarify-1",
            question: plan.clarification_needed,
          });
          send("done", {});
          controller.close();
          return;
        }

        send("phase", { phase: 1, status: "done", title: "Understanding" });
        send("plan", {
          agents: plan.sub_questions.map(
            (sq: { id: string; title: string; question: string }) => ({
              id: sq.id,
              title: sq.title,
              question: sq.question,
            })
          ),
        });

        // ─── PHASE 2: Deep Research (Mercury 2) ───
        send("phase", {
          phase: 2,
          status: "running",
          title: "Deep Research",
        });

        const researchResults = await runPhase2(
          inceptionKey,
          plan.sub_questions,
          send
        );

        send("phase", { phase: 2, status: "done", title: "Deep Research" });

        // ─── PHASE 3: Synthesis (Claude) ───
        send("phase", { phase: 3, status: "running", title: "Synthesis" });

        await runPhase3(anthropic, query, researchResults, send);

        send("phase", { phase: 3, status: "done", title: "Synthesis" });
        send("done", {});
      } catch (err) {
        send("error", {
          message: err instanceof Error ? err.message : "Unknown error",
        });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}

// ─── Phase 1: Claude decomposes the query ───
interface SubQuestion {
  id: string;
  title: string;
  question: string;
  context: string;
}

interface ResearchPlan {
  analysis: string;
  clarification_needed: string | null;
  sub_questions: SubQuestion[];
}

async function runPhase1(
  anthropic: Anthropic,
  query: string,
  clarification: { questionId: string; answer: string } | undefined,
  send: (event: string, data: unknown) => void
): Promise<ResearchPlan> {
  const systemPrompt = `You are a research planning agent. Your job is to analyze a complex query and decompose it into 3-5 independent sub-questions that can be researched in parallel.

For each sub-question, provide:
- A short title (2-4 words)
- The full research question
- Context for why this angle matters

If the query is ambiguous, you may include ONE clarification question. Otherwise set clarification_needed to null.

Always call the research_plan tool with your analysis.`;

  const userContent = clarification
    ? `Original query: "${query}"\n\nUser clarification: "${clarification.answer}"\n\nNow decompose this into research sub-questions.`
    : query;

  const response = await anthropic.messages.create({
    model: "claude-sonnet-4-6",
    max_tokens: 4096,
    system: systemPrompt,
    tool_choice: { type: "tool", name: "research_plan" },
    tools: [
      {
        name: "research_plan",
        description: "Output a structured research plan with sub-questions",
        input_schema: {
          type: "object" as const,
          properties: {
            analysis: {
              type: "string",
              description:
                "Brief analysis of the query — what it's asking and why it's complex",
            },
            clarification_needed: {
              type: ["string", "null"],
              description:
                "If the query is ambiguous, a single clarification question. Otherwise null.",
            },
            sub_questions: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  id: { type: "string" },
                  title: {
                    type: "string",
                    description: "Short 2-4 word title",
                  },
                  question: {
                    type: "string",
                    description: "Full research question",
                  },
                  context: {
                    type: "string",
                    description: "Why this angle matters",
                  },
                },
                required: ["id", "title", "question", "context"],
              },
            },
          },
          required: ["analysis", "clarification_needed", "sub_questions"],
        },
      },
    ],
    messages: [{ role: "user", content: userContent }],
  });

  // Extract the tool call result
  const toolBlock = response.content.find(
    (block) => block.type === "tool_use"
  );
  if (!toolBlock || toolBlock.type !== "tool_use") {
    throw new Error("Claude did not return a research plan");
  }

  const plan = toolBlock.input as ResearchPlan;
  send("analysis", { content: plan.analysis });
  return plan;
}

// ─── Phase 2: Mercury 2 parallel research ───
interface ResearchResult {
  id: string;
  title: string;
  question: string;
  content: string;
  error?: string;
}

async function runPhase2(
  inceptionKey: string,
  subQuestions: SubQuestion[],
  send: (event: string, data: unknown) => void
): Promise<ResearchResult[]> {
  const results = await Promise.all(
    subQuestions.map(async (sq) => {
      send("agent-start", { agentId: sq.id });

      try {
        const response = await fetch(
          "https://api.inceptionlabs.ai/v1/chat/completions",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${inceptionKey}`,
            },
            body: JSON.stringify({
              model: "mercury-2",
              messages: [
                {
                  role: "user",
                  content: `Research the following question thoroughly and provide a detailed analysis:\n\n${sq.question}\n\nContext: ${sq.context}`,
                },
              ],
              max_tokens: 4096,
              stream: true,
              diffusing: true,
            }),
          }
        );

        if (!response.ok) {
          const errorText = await response.text();
          send("agent-done", {
            agentId: sq.id,
            finalContent: `Error: Mercury API returned ${response.status}`,
          });
          return {
            id: sq.id,
            title: sq.title,
            question: sq.question,
            content: "",
            error: errorText,
          };
        }

        const reader = response.body?.getReader();
        if (!reader) {
          send("agent-done", {
            agentId: sq.id,
            finalContent: "Error: No response body",
          });
          return {
            id: sq.id,
            title: sq.title,
            question: sq.question,
            content: "",
            error: "No response body",
          };
        }

        const decoder = new TextDecoder();
        let accumulated = "";
        let prevContent = "";
        let charAges: number[] = [];
        const MAX_AGE = 5;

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
                  // Diffusion mode: compare char-by-char
                  const newAges: number[] = [];
                  for (let i = 0; i < delta.length; i++) {
                    if (
                      i < prevContent.length &&
                      delta[i] === prevContent[i]
                    ) {
                      newAges.push(
                        Math.min((charAges[i] ?? 0) + 1, MAX_AGE)
                      );
                    } else {
                      newAges.push(0);
                    }
                  }
                  prevContent = delta;
                  charAges = newAges;
                  accumulated = delta;

                  send("agent-delta", {
                    agentId: sq.id,
                    content: accumulated,
                    charAges: [...newAges],
                  });
                }
              } catch {
                // Skip malformed JSON
              }
            }
          }
        }

        send("agent-done", { agentId: sq.id, finalContent: accumulated });
        return {
          id: sq.id,
          title: sq.title,
          question: sq.question,
          content: accumulated,
        };
      } catch (err) {
        const errorMsg =
          err instanceof Error ? err.message : "Unknown error";
        send("agent-done", {
          agentId: sq.id,
          finalContent: `Error: ${errorMsg}`,
        });
        return {
          id: sq.id,
          title: sq.title,
          question: sq.question,
          content: "",
          error: errorMsg,
        };
      }
    })
  );

  return results;
}

// ─── Phase 3: Claude synthesizes all research ───
async function runPhase3(
  anthropic: Anthropic,
  query: string,
  results: ResearchResult[],
  send: (event: string, data: unknown) => void
): Promise<void> {
  const researchSummary = results
    .map((r) => {
      if (r.error) return `## ${r.title}\n**Error:** Could not research this angle.`;
      return `## ${r.title}\n**Question:** ${r.question}\n\n${r.content}`;
    })
    .join("\n\n---\n\n");

  const stream = anthropic.messages.stream({
    model: "claude-sonnet-4-6",
    max_tokens: 8192,
    system: `You are a research synthesizer. You've been given the results of parallel research on multiple angles of a complex query. Your job is to:

1. Integrate all findings into a coherent, comprehensive answer
2. Resolve any contradictions between research angles
3. Note any areas where research was incomplete or errored
4. Provide a clear, well-structured response to the original query

Write in a clear, authoritative tone. Use markdown formatting for structure.`,
    messages: [
      {
        role: "user",
        content: `Original query: "${query}"\n\n# Research Findings\n\n${researchSummary}\n\nPlease synthesize these findings into a comprehensive answer to the original query.`,
      },
    ],
  });

  for await (const event of stream) {
    if (
      event.type === "content_block_delta" &&
      event.delta.type === "text_delta"
    ) {
      send("synthesis", { content: event.delta.text });
    }
  }
}
```

**Step 2: Verify the route compiles**

Run: `npm run build:web`
Expected: Build succeeds.

**Step 3: Commit**

```bash
git add apps/web/src/app/api/playground/reason/route.ts
git commit -m "feat: add multi-phase reasoning API route with Claude + Mercury 2"
```

---

### Task 4: Add tabs to the playground page

Convert the playground page from a single chat view to a tabbed layout.

**Files:**
- Modify: `apps/web/src/app/(dashboard)/admin/playground/page.tsx`

**Step 1: Update page.tsx with tabs**

Replace the entire contents of `page.tsx`:

```tsx
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PlaygroundChat } from "./playground-chat";
import { PlaygroundReasoning } from "./playground-reasoning";

export default function PlaygroundPage() {
  return (
    <div className="space-y-8">
      <div className="hidden md:block">
        <h1 className="text-3xl font-bold tracking-tight">Playground</h1>
        <p className="text-muted-foreground">
          Experiment with Mercury2 and multi-model reasoning.
        </p>
      </div>

      <Tabs defaultValue="chat">
        <TabsList>
          <TabsTrigger value="chat">Chat</TabsTrigger>
          <TabsTrigger value="reasoning">Deep Reasoning</TabsTrigger>
        </TabsList>
        <TabsContent value="chat">
          <PlaygroundChat />
        </TabsContent>
        <TabsContent value="reasoning">
          <PlaygroundReasoning />
        </TabsContent>
      </Tabs>
    </div>
  );
}
```

**Step 2: Create a placeholder PlaygroundReasoning component**

Create `playground-reasoning.tsx` with a minimal placeholder so the page compiles:

```tsx
"use client";

export function PlaygroundReasoning() {
  return (
    <div className="flex h-[calc(100vh-16rem)] items-center justify-center text-muted-foreground">
      <p>Deep Reasoning tool — coming soon</p>
    </div>
  );
}
```

**Step 3: Verify it builds**

Run: `npm run build:web`
Expected: Build succeeds. Tabs render on `/admin/playground`.

**Step 4: Commit**

```bash
git add apps/web/src/app/\(dashboard\)/admin/playground/page.tsx apps/web/src/app/\(dashboard\)/admin/playground/playground-reasoning.tsx
git commit -m "feat: add tabbed navigation to playground (Chat | Deep Reasoning)"
```

---

### Task 5: Build the timeline node component

Individual timeline node that renders phase headers, agent cards, and status badges.

**Files:**
- Create: `apps/web/src/app/(dashboard)/admin/playground/timeline-node.tsx`

**Step 1: Create timeline-node.tsx**

```tsx
"use client";

import { Check, Clock, Loader2, AlertCircle } from "lucide-react";
import { DiffusionText } from "./diffusion-text";
import { cn } from "@/lib/utils";

export type NodeStatus = "pending" | "running" | "streaming" | "done" | "error";

interface TimelineNodeProps {
  title: string;
  status: NodeStatus;
  content?: string;
  charAges?: number[];
  variant: "phase" | "agent";
  children?: React.ReactNode;
}

function StatusIndicator({ status }: { status: NodeStatus }) {
  switch (status) {
    case "pending":
      return (
        <div className="flex h-5 w-5 items-center justify-center rounded-full border-2 border-muted-foreground/30">
          <Clock className="h-3 w-3 text-muted-foreground/50" />
        </div>
      );
    case "running":
    case "streaming":
      return (
        <div className="relative flex h-5 w-5 items-center justify-center">
          <div className="absolute h-5 w-5 animate-ping rounded-full bg-green-500/20" />
          <div className="h-3 w-3 rounded-full bg-green-500" />
        </div>
      );
    case "done":
      return (
        <div className="flex h-5 w-5 items-center justify-center rounded-full bg-green-500/20">
          <Check className="h-3 w-3 text-green-600" />
        </div>
      );
    case "error":
      return (
        <div className="flex h-5 w-5 items-center justify-center rounded-full bg-destructive/20">
          <AlertCircle className="h-3 w-3 text-destructive" />
        </div>
      );
  }
}

function StatusBadge({ status }: { status: NodeStatus }) {
  const labels: Record<NodeStatus, string> = {
    pending: "pending",
    running: "running",
    streaming: "streaming",
    done: "done",
    error: "error",
  };

  return (
    <span
      className={cn(
        "text-xs font-medium",
        status === "done" && "text-green-600",
        status === "error" && "text-destructive",
        status === "pending" && "text-muted-foreground/50",
        (status === "running" || status === "streaming") && "text-green-500"
      )}
    >
      {status === "streaming" && (
        <Loader2 className="mr-1 inline h-3 w-3 animate-spin" />
      )}
      {labels[status]}
    </span>
  );
}

export function TimelineNode({
  title,
  status,
  content,
  charAges,
  variant,
  children,
}: TimelineNodeProps) {
  const isPhase = variant === "phase";

  return (
    <div className="relative flex gap-3">
      {/* Timeline line */}
      <div className="flex flex-col items-center">
        <StatusIndicator status={status} />
        <div className="w-px flex-1 bg-border" />
      </div>

      {/* Content */}
      <div className={cn("flex-1 pb-6", isPhase ? "pb-4" : "pb-6")}>
        <div className="flex items-center gap-2">
          <span
            className={cn(
              "font-medium",
              isPhase ? "text-sm" : "text-xs",
              status === "pending" && "text-muted-foreground/60"
            )}
          >
            {title}
          </span>
          <StatusBadge status={status} />
        </div>

        {content && (
          <div
            className={cn(
              "mt-2 rounded-md border px-3 py-2 text-sm",
              isPhase ? "bg-muted/30" : "bg-muted/50"
            )}
          >
            <pre className="whitespace-pre-wrap font-sans">
              {charAges && charAges.length > 0 ? (
                <DiffusionText content={content} charAges={charAges} />
              ) : (
                content
              )}
            </pre>
          </div>
        )}

        {children}
      </div>
    </div>
  );
}
```

**Step 2: Commit**

```bash
git add apps/web/src/app/\(dashboard\)/admin/playground/timeline-node.tsx
git commit -m "feat: add timeline node component with status indicators and diffusion text"
```

---

### Task 6: Build the reasoning timeline component

Renders the full vertical timeline from state.

**Files:**
- Create: `apps/web/src/app/(dashboard)/admin/playground/reasoning-timeline.tsx`

**Step 1: Create reasoning-timeline.tsx**

```tsx
"use client";

import { TimelineNode } from "./timeline-node";
import type { NodeStatus } from "./timeline-node";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Send } from "lucide-react";
import { useState } from "react";

interface Phase {
  phase: 1 | 2 | 3;
  status: "pending" | "running" | "done";
  content?: string;
}

interface Agent {
  id: string;
  title: string;
  question: string;
  status: "pending" | "streaming" | "done" | "error";
  content: string;
  charAges?: number[];
}

interface ClarificationData {
  id: string;
  question: string;
}

interface ReasoningTimelineProps {
  query: string;
  phases: Phase[];
  agents: Agent[];
  synthesis: { content: string; charAges?: number[] } | null;
  clarification: ClarificationData | null;
  onClarificationSubmit: (answer: string) => void;
}

export function ReasoningTimeline({
  query,
  phases,
  agents,
  synthesis,
  clarification,
  onClarificationSubmit,
}: ReasoningTimelineProps) {
  const [clarificationAnswer, setClarificationAnswer] = useState("");

  const phase1 = phases.find((p) => p.phase === 1);
  const phase2 = phases.find((p) => p.phase === 2);
  const phase3 = phases.find((p) => p.phase === 3);

  const handleClarificationSubmit = () => {
    const trimmed = clarificationAnswer.trim();
    if (!trimmed) return;
    onClarificationSubmit(trimmed);
    setClarificationAnswer("");
  };

  return (
    <div className="space-y-0">
      {/* Query node */}
      <TimelineNode
        title={`"${query.length > 80 ? query.slice(0, 80) + "..." : query}"`}
        status="done"
        variant="phase"
      />

      {/* Phase 1: Understanding */}
      {phase1 && (
        <TimelineNode
          title="Phase 1: Understanding"
          status={phase1.status as NodeStatus}
          content={phase1.content}
          variant="phase"
        >
          {/* Clarification inline */}
          {clarification && (
            <div className="mt-3 rounded-md border border-amber-500/30 bg-amber-500/5 p-3">
              <p className="text-sm font-medium text-amber-600 dark:text-amber-400">
                Clarification needed
              </p>
              <p className="mt-1 text-sm">{clarification.question}</p>
              <div className="mt-2 flex gap-2">
                <Textarea
                  value={clarificationAnswer}
                  onChange={(e) => setClarificationAnswer(e.target.value)}
                  placeholder="Your answer..."
                  className="min-h-[44px] max-h-[120px] resize-none text-sm"
                  rows={1}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      handleClarificationSubmit();
                    }
                  }}
                />
                <Button
                  size="icon"
                  className="h-[44px] w-[44px] shrink-0"
                  onClick={handleClarificationSubmit}
                  disabled={!clarificationAnswer.trim()}
                >
                  <Send className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}

          {/* Sub-questions count */}
          {agents.length > 0 && phase1.status === "done" && (
            <p className="mt-2 text-xs text-muted-foreground">
              Sub-questions identified: {agents.length}
            </p>
          )}
        </TimelineNode>
      )}

      {/* Phase 2 agents */}
      {agents.map((agent) => (
        <TimelineNode
          key={agent.id}
          title={agent.title}
          status={agent.status as NodeStatus}
          content={agent.content || undefined}
          charAges={agent.charAges}
          variant="agent"
        />
      ))}

      {/* Phase 3: Synthesis */}
      {phase3 && (
        <TimelineNode
          title="Phase 3: Synthesis"
          status={phase3.status as NodeStatus}
          content={synthesis?.content || undefined}
          charAges={synthesis?.charAges}
          variant="phase"
        />
      )}
    </div>
  );
}
```

**Step 2: Commit**

```bash
git add apps/web/src/app/\(dashboard\)/admin/playground/reasoning-timeline.tsx
git commit -m "feat: add reasoning timeline component with clarification support"
```

---

### Task 7: Build the main PlaygroundReasoning component

The main component that manages state, connects to the SSE endpoint, and processes events.

**Files:**
- Modify: `apps/web/src/app/(dashboard)/admin/playground/playground-reasoning.tsx`

**Step 1: Replace the placeholder with the full implementation**

```tsx
"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Send, RotateCcw, Brain, Loader2 } from "lucide-react";
import { ReasoningTimeline } from "./reasoning-timeline";

interface Phase {
  phase: 1 | 2 | 3;
  status: "pending" | "running" | "done";
  content?: string;
}

interface Agent {
  id: string;
  title: string;
  question: string;
  status: "pending" | "streaming" | "done" | "error";
  content: string;
  charAges?: number[];
}

interface ClarificationData {
  id: string;
  question: string;
}

type OverallStatus = "idle" | "running" | "clarifying" | "done" | "error";

export function PlaygroundReasoning() {
  const [query, setQuery] = useState("");
  const [submittedQuery, setSubmittedQuery] = useState("");
  const [status, setStatus] = useState<OverallStatus>("idle");
  const [phases, setPhases] = useState<Phase[]>([]);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [synthesis, setSynthesis] = useState<{
    content: string;
    charAges?: number[];
  } | null>(null);
  const [clarification, setClarification] =
    useState<ClarificationData | null>(null);
  const [error, setError] = useState<string | null>(null);

  const scrollRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const scrollToBottom = useCallback(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [phases, agents, synthesis, scrollToBottom]);

  const processSSE = async (
    response: Response,
    signal: AbortSignal
  ) => {
    const reader = response.body?.getReader();
    if (!reader) return;

    const decoder = new TextDecoder();
    let buffer = "";

    try {
      while (true) {
        if (signal.aborted) break;
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        let currentEvent = "";
        for (const line of lines) {
          if (line.startsWith("event: ")) {
            currentEvent = line.slice(7);
          } else if (line.startsWith("data: ") && currentEvent) {
            try {
              const data = JSON.parse(line.slice(6));
              handleEvent(currentEvent, data);
            } catch {
              // Skip malformed JSON
            }
            currentEvent = "";
          }
        }
      }
    } finally {
      reader.releaseLock();
    }
  };

  const handleEvent = (event: string, data: Record<string, unknown>) => {
    switch (event) {
      case "phase": {
        const { phase, status: phaseStatus, title } = data as {
          phase: number;
          status: string;
          title: string;
        };
        setPhases((prev) => {
          const existing = prev.find((p) => p.phase === phase);
          if (existing) {
            return prev.map((p) =>
              p.phase === phase
                ? { ...p, status: phaseStatus as Phase["status"] }
                : p
            );
          }
          return [
            ...prev,
            {
              phase: phase as 1 | 2 | 3,
              status: phaseStatus as Phase["status"],
            },
          ];
        });
        break;
      }

      case "analysis": {
        const { content } = data as { content: string };
        setPhases((prev) =>
          prev.map((p) => (p.phase === 1 ? { ...p, content } : p))
        );
        break;
      }

      case "plan": {
        const { agents: agentList } = data as {
          agents: { id: string; title: string; question: string }[];
        };
        setAgents(
          agentList.map((a) => ({
            ...a,
            status: "pending" as const,
            content: "",
          }))
        );
        break;
      }

      case "clarification": {
        const { id, question } = data as { id: string; question: string };
        setClarification({ id, question });
        setStatus("clarifying");
        break;
      }

      case "agent-start": {
        const { agentId } = data as { agentId: string };
        setAgents((prev) =>
          prev.map((a) =>
            a.id === agentId ? { ...a, status: "streaming" as const } : a
          )
        );
        break;
      }

      case "agent-delta": {
        const {
          agentId,
          content,
          charAges,
        } = data as {
          agentId: string;
          content: string;
          charAges: number[];
        };
        setAgents((prev) =>
          prev.map((a) =>
            a.id === agentId ? { ...a, content, charAges } : a
          )
        );
        break;
      }

      case "agent-done": {
        const { agentId, finalContent } = data as {
          agentId: string;
          finalContent: string;
        };
        setAgents((prev) =>
          prev.map((a) =>
            a.id === agentId
              ? {
                  ...a,
                  status: "done" as const,
                  content: finalContent,
                  charAges: undefined,
                }
              : a
          )
        );
        break;
      }

      case "synthesis": {
        const { content } = data as { content: string };
        setSynthesis((prev) => ({
          content: (prev?.content || "") + content,
        }));
        break;
      }

      case "done": {
        setStatus("done");
        // Clear diffusion ages on all agents
        setAgents((prev) =>
          prev.map((a) => ({ ...a, charAges: undefined }))
        );
        break;
      }

      case "error": {
        const { message } = data as { message: string };
        setError(message);
        setStatus("error");
        break;
      }
    }
  };

  const startReasoning = async (
    queryText: string,
    clarificationData?: { questionId: string; answer: string }
  ) => {
    if (!queryText.trim()) return;

    const controller = new AbortController();
    abortRef.current = controller;

    if (!clarificationData) {
      // Fresh start
      setSubmittedQuery(queryText);
      setStatus("running");
      setPhases([]);
      setAgents([]);
      setSynthesis(null);
      setClarification(null);
      setError(null);
    } else {
      // Resuming after clarification
      setStatus("running");
      setClarification(null);
    }

    try {
      const response = await fetch("/api/playground/reason", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: queryText,
          clarification: clarificationData,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const err = await response.json();
        setError(err.error || "Request failed");
        setStatus("error");
        return;
      }

      await processSSE(response, controller.signal);
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        setError(
          err instanceof Error ? err.message : "Connection failed"
        );
        setStatus("error");
      }
    } finally {
      abortRef.current = null;
    }
  };

  const handleSubmit = () => {
    const trimmed = query.trim();
    if (!trimmed || status === "running") return;
    setQuery("");
    startReasoning(trimmed);
  };

  const handleClarificationSubmit = (answer: string) => {
    startReasoning(submittedQuery, {
      questionId: clarification?.id || "clarify-1",
      answer,
    });
  };

  const handleNewQuery = () => {
    if (abortRef.current) abortRef.current.abort();
    setQuery("");
    setSubmittedQuery("");
    setStatus("idle");
    setPhases([]);
    setAgents([]);
    setSynthesis(null);
    setClarification(null);
    setError(null);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const isRunning = status === "running";

  return (
    <div className="flex h-[calc(100vh-16rem)] flex-col">
      {/* Input area */}
      <div className="flex items-center gap-2 border-b pb-4">
        <Textarea
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Ask a complex question for deep multi-phase reasoning..."
          className="min-h-[44px] max-h-[120px] resize-none"
          rows={1}
          disabled={isRunning || status === "clarifying"}
        />
        <Button
          onClick={handleSubmit}
          disabled={!query.trim() || isRunning || status === "clarifying"}
          size="icon"
          className="h-[44px] w-[44px] shrink-0"
        >
          {isRunning ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Send className="h-4 w-4" />
          )}
        </Button>
        {status !== "idle" && (
          <Button variant="outline" size="sm" onClick={handleNewQuery}>
            <RotateCcw className="mr-2 h-4 w-4" />
            New
          </Button>
        )}
      </div>

      {/* Timeline */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto py-4">
        {status === "idle" ? (
          <div className="flex h-full items-center justify-center text-muted-foreground">
            <div className="text-center">
              <Brain className="mx-auto h-12 w-12 mb-4 opacity-50" />
              <p className="text-lg font-medium">Deep Reasoning</p>
              <p className="text-sm">
                Ask a complex question and watch the multi-phase reasoning
                process unfold
              </p>
            </div>
          </div>
        ) : (
          <ReasoningTimeline
            query={submittedQuery}
            phases={phases}
            agents={agents}
            synthesis={synthesis}
            clarification={clarification}
            onClarificationSubmit={handleClarificationSubmit}
          />
        )}

        {error && (
          <div className="mt-4 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
            {error}
          </div>
        )}
      </div>
    </div>
  );
}
```

**Step 2: Verify everything builds**

Run: `npm run build:web`
Expected: Build succeeds.

**Step 3: Commit**

```bash
git add apps/web/src/app/\(dashboard\)/admin/playground/playground-reasoning.tsx
git commit -m "feat: implement PlaygroundReasoning with SSE event processing and timeline"
```

---

### Task 8: End-to-end testing and polish

**Step 1: Start the dev server and test**

Run: `npm run dev:web`

Test the full flow:
1. Navigate to `/admin/playground`
2. Verify tabs (Chat | Deep Reasoning) render
3. Verify existing Chat tab still works
4. Switch to Deep Reasoning tab
5. Submit a complex query like "What is the future of renewable energy and how will it impact global economics?"
6. Watch the timeline: Phase 1 analysis should appear, then agents should start streaming with diffusion
7. Verify Phase 3 synthesis streams after all agents complete

**Step 2: Test clarification flow**

Submit an ambiguous query like "Tell me about it" — Claude should request clarification, the inline input should appear, and submitting an answer should resume the pipeline.

**Step 3: Test error handling**

- Remove `ANTHROPIC_API_KEY` from `.env.local` and verify error message appears
- Test abort by clicking "New" during streaming

**Step 4: Fix any issues found during testing**

Address any streaming bugs, layout issues, or state management problems discovered.

**Step 5: Commit final polish**

```bash
git add -A
git commit -m "feat: complete deep reasoning tool with multi-phase timeline visualization"
```
