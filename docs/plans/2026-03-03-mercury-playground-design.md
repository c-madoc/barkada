# Mercury2 Playground Design

## Overview

Admin-only chat playground page for experimenting with Inception Labs' Mercury2 diffusion language model. Features a ChatGPT-style chat interface with streaming and diffusion visualization.

## Route & Navigation

- **Route:** `/admin/playground`
- **Sidebar:** "Playground" item in `adminNavItems` with `FlaskConical` icon
- **Access:** Admin-only (inherits from admin layout role check)

## Architecture

Next.js API route as proxy + client-side chat UI.

### Data Flow

```
Browser → POST /api/playground/chat (messages + model + diffusing)
       → API route adds Bearer token, proxies to Inception API
       → Inception streams SSE chunks back
       → API route pipes chunks as ReadableStream
       → Browser reads stream, updates chat UI
```

### API Proxy

- **Route:** `apps/web/src/app/api/playground/chat/route.ts`
- **Purpose:** Keep `INCEPTION_API_KEY` server-side
- **Auth:** Verify user is admin before proxying
- **Target:** `https://api.inceptionlabs.ai/v1/chat/completions`
- **Streaming:** Pipe Inception's SSE response back as a ReadableStream

### Mercury2 API Details

- **Base URL:** `https://api.inceptionlabs.ai/v1`
- **Auth:** `Authorization: Bearer $INCEPTION_API_KEY`
- **OpenAI-compatible:** Standard chat completions format
- **Models:** `mercury-2` (general), `mercury-coder-small` (code)
- **Unique parameter:** `diffusing: true` enables diffusion visualization (requires `stream: true`)
- **Note:** `max_tokens` must be generous (150+ minimum) or responses may be empty

## Chat UI

Full-height chat interface filling the admin content area:

- Message list with user/assistant message bubbles
- Sticky input bar at bottom with textarea + send button
- Auto-scroll to latest message
- Model selector dropdown (mercury-2, mercury-coder-small)
- Toggle switch for "Show Diffusion" mode
- "New Chat" button to clear conversation

### Diffusion Visualization

When "Show Diffusion" is enabled (`diffusing: true`):

- Intermediate noisy tokens stream in and progressively refine into coherent text
- Use lower opacity or subtle styling for intermediate tokens to distinguish from final output
- The text "materializes" from garbled characters into coherent output across refinement passes
- Noisy intermediate tokens are not billed by Inception

## Environment

- New env var: `INCEPTION_API_KEY` in `apps/web/.env.local`
- Add placeholder to `apps/web/.env.example`

## Out of Scope

- No conversation persistence (in-memory, resets on reload)
- No token counting or usage tracking
- No system prompt customization (hardcoded default)
- No mobile UI needed (admin tool)
