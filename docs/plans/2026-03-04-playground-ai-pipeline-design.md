# Playground Chat: Use Centralized AI Pipeline

**Date:** 2026-03-04
**Status:** Approved

## Problem

The playground chat (`/admin/playground`) directly proxies to Inception Labs' API via `/api/playground/chat`, bypassing the centralized AI layer (Trigger.dev tasks, provider registry, usage logging via `ai_usage_log`). It only supports Mercury models.

## Solution

Rewire the playground chat to use the existing `useAIStream` hook, which routes through Trigger.dev tasks with full provider registry, Realtime streaming, and usage logging. Remove the Deep Reasoning tab entirely.

## Changes

### 1. `playground-chat.tsx` — Rewire to `useAIStream`

- Replace `fetch("/api/playground/chat")` + SSE parsing with `useAIStream({ model })`
- Model selector: populate from `AI_MODELS` registry (Claude Sonnet 4.6, Mercury 2, Mercury Coder Small)
- Auto-detect diffusion mode from model's `streamMode` (no manual toggle)
- Pass full message history to `send()` on each submission
- Remove `AbortController` logic (Trigger.dev handles lifecycle)

### 2. Diffusion visualization

- Keep `DiffusionText` component and `diffusion-text.tsx`
- Compute character ages in the component by comparing content snapshots on each update (same logic, fed from hook's content instead of raw SSE)

### 3. Remove dead code

- Delete `/api/playground/chat/route.ts`
- Delete `/api/playground/reason/route.ts`
- Delete `playground-reasoning.tsx`, `reasoning-timeline.tsx`, `timeline-node.tsx`

### 4. `page.tsx` — Simplify

- Remove tabs layout, render `PlaygroundChat` directly
- Update text from "Mercury2 Playground" to "AI Playground"

## Data Flow (After)

```
User sends message
  → PlaygroundChat calls useAIStream.send(messages)
    → triggerAIStream() server action
      → Trigger.dev "ai-stream" task
        → Provider registry selects provider
        → Streams chunks via Realtime
        → Logs usage to ai_usage_log
      → Realtime stream chunks back to useAIStream hook
        → PlaygroundChat renders with diffusion (Mercury) or markdown (Claude)
```

## What stays the same

- Chat UI layout (messages, input, toolbar)
- `DiffusionText` component for Mercury models
- Markdown rendering for Claude responses
- Admin-only access under `/admin/playground`
