# Deep Reasoning Tool — Design Document

## Overview

A multi-phase reasoning tool in the admin playground that uses Claude (Anthropic SDK) as the orchestrator brain and Mercury 2 (Inception Labs) as the parallel research engine with diffusion visualization. Users submit a complex query and watch the entire reasoning process unfold in a vertical timeline.

## Architecture

### Hybrid Model Strategy

| Phase | Model | Purpose |
|-------|-------|---------|
| Phase 1: Understanding | Claude Sonnet (Anthropic SDK) | Decompose query into sub-questions, optional clarification |
| Phase 2: Deep Research | Mercury 2 (Inception Labs) | Parallel diffusion-enabled research streams |
| Phase 3: Synthesis | Claude Sonnet (Anthropic SDK) | Combine all research into unified answer |

### API Design

**Endpoint:** `POST /api/playground/reason`

**Request body:**
```json
{
  "query": "string",
  "clarification": { "questionId": "string", "answer": "string" }  // optional
}
```

**SSE Event Protocol:**
```
event: phase          → { phase: 1|2|3, status: "running"|"done", title: string }
event: analysis       → { content: string }
event: plan           → { agents: [{ id, title, question }] }
event: clarification  → { id: string, question: string }
event: agent-start    → { agentId: string }
event: agent-delta    → { agentId: string, content: string, charAges: number[] }
event: agent-done     → { agentId: string, finalContent: string }
event: synthesis      → { content: string }
event: done           → {}
event: error          → { message: string }
```

### Server Orchestration Flow

1. **Phase 1:** Call Claude with `tool_choice: { type: "tool", name: "research_plan" }` forcing structured output. Stream analysis text as `analysis` events. Extract sub-questions from tool call result.

2. **Clarification check:** If Claude includes a clarification question, emit `clarification` event and end stream. Client re-POSTs with the answer.

3. **Phase 2:** Fire all Mercury 2 calls in parallel via `Promise.all()`. Each call uses `diffusing: true`. Process each SSE stream, computing character ages for diffusion visualization, and emit `agent-delta` events with `agentId` for multiplexing.

4. **Phase 3:** Call Claude with the original query + all research results. Stream synthesis text as `synthesis` events.

### Environment

- `ANTHROPIC_API_KEY` — new, server-side only
- `INCEPTION_API_KEY` — existing, server-side only

## UI Design

### Navigation

Tabs added to existing playground page: **Chat** | **Reasoning**. Both live under `/admin/playground`.

### Timeline Visualization

Vertical scrollable timeline showing the entire reasoning process:

```
○─── Query received
│
●─── Phase 1: Understanding                    ✓ done
│    ┌──────────────────────────────────────┐
│    │ Claude's analysis text streams here  │
│    └──────────────────────────────────────┘
│    Sub-questions identified: 4
│
├─●─ Economic viability                    ◉ streaming
│ │  ┌──────────────────────────────────────┐
│ │  │ :::diffusion text with green fade::: │
│ │  └──────────────────────────────────────┘
│
├─●─ Environmental impact                  ◉ streaming
│ │  ┌──────────────────────────────────────┐
│ │  │ :::diffusion text streaming:::       │
│ │  └──────────────────────────────────────┘
│
├─○─ Policy & regulation                   ⏳ pending
│
├─○─ Technological innovation              ⏳ pending
│
●─── Phase 3: Synthesis                    ◉ streaming
│    ┌──────────────────────────────────────┐
│    │ Final synthesized answer streams...  │
│    └──────────────────────────────────────┘
```

**Node states:** pending (○ muted), active/done (● filled), streaming (◉ pulsing)

**Status badges:** checkmark (done), animated pulse (streaming), clock (pending), red X (error)

**Diffusion visualization:** Reuses existing character-age green fade from DiffusionText component

**Clarification:** Inline in timeline — question text + textarea + submit button

**Auto-scroll:** Follows active streaming content

### Input Area

Top of the page: textarea with send button. Disabled during reasoning. "New Query" button to reset.

## Component Structure

```
apps/web/src/app/(dashboard)/admin/playground/
├── page.tsx                    # Modified — add tab navigation
├── playground-chat.tsx         # Existing chat component (unchanged)
├── playground-reasoning.tsx    # NEW: Main reasoning component
├── reasoning-timeline.tsx      # NEW: Timeline visualization
├── reasoning-input.tsx         # NEW: Query input area
└── timeline-node.tsx           # NEW: Individual timeline node

apps/web/src/app/api/playground/
├── chat/route.ts               # Existing (unchanged)
└── reason/route.ts             # NEW: Multi-phase orchestration
```

### State Shape

```typescript
interface ReasoningState {
  query: string;
  status: "idle" | "running" | "clarifying" | "done" | "error";
  phases: Phase[];
  agents: Agent[];
  synthesis: { content: string; charAges?: number[] } | null;
  clarification: { id: string; question: string } | null;
}

interface Phase {
  phase: 1 | 2 | 3;
  status: "pending" | "running" | "done";
  content?: string;
}

interface Agent {
  id: string;
  title: string;
  question: string;
  status: "pending" | "streaming" | "done";
  content: string;
  charAges?: number[];
}
```

### Shared Components

- `DiffusionText` — extracted from `playground-chat.tsx` into reusable component for both views
- ShadCN: `Tabs`, `Button`, `Textarea`

## Error Handling

- API key missing → clear error message in timeline
- Mercury 2 agent fails → mark that agent as errored, continue with others, note in synthesis
- Claude API fails → show error in timeline, allow retry
- Network disconnect → abort all streams, show reconnect option
- Individual agent timeout (30s no data) → mark as timed out, continue

## Non-Goals

- No persistence / history
- No token counting or cost tracking
- No system prompt customization
- No model selection (Claude Sonnet + Mercury 2 fixed)
- No mobile UI
