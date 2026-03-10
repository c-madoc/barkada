# Centralized AI Architecture Design

**Date:** 2026-03-04
**Status:** Approved

## Overview

Centralized, provider-agnostic AI layer that both web and mobile apps consume through Trigger.dev tasks. Supports streaming (transformer append + diffusion replace modes) and non-streaming completions, with usage logging.

## Decisions

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Location | `packages/shared/src/ai/` + `trigger/src/ai/` | Shared types/providers in shared package, orchestration in Trigger |
| Streaming transport | Trigger.dev Realtime Streams | Consistent cross-platform (web + mobile), no platform-specific transport code |
| History management | Caller-managed | AI layer is stateless — takes messages array, returns response |
| Persistence | Basic usage logging (`ai_usage_log` table) | Track model, tokens, cost per request. No conversation storage |
| Approach | Provider Registry (Approach A) | Clean abstraction, easy to add providers, thin orchestration layer |

## Architecture

```
@procraft/shared/src/ai/
  types.ts          → AIMessage, AIStreamChunk, AIProvider, etc
  config.ts         → AI_MODELS registry (model definitions + pricing)
  registry.ts       → getProvider(), registerProvider(), getProviderForModel()
  providers/
    anthropic.ts    → createAnthropicProvider(apiKey) → AIProvider
    inception.ts    → createInceptionProvider(apiKey) → AIProvider
  index.ts          → barrel export

trigger/src/ai/
  streams.ts        → aiOutputStream (Realtime Stream definition)
  complete.ts       → aiComplete task (non-streaming + log usage)
  stream.ts         → aiStream task (streaming + log usage)

supabase/migrations/
  XXXXXX_create_ai_usage_log.sql → usage tracking table
```

## Core Types

```ts
type StreamMode = 'append' | 'replace';
type AIProviderName = 'anthropic' | 'inception';

interface AIMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

interface AIModelConfig {
  model: string;
  messages: AIMessage[];
  temperature?: number;
  maxTokens?: number;
  systemPrompt?: string;
}

interface AIStreamChunk {
  content: string;      // delta for append, full text for replace
  mode: StreamMode;
  done: boolean;
  usage?: AIUsageInfo;  // populated on final chunk
}

interface AICompletionResult {
  content: string;
  usage: AIUsageInfo;
}

interface AIProvider {
  name: AIProviderName;
  streamMode: StreamMode;
  complete(config: AIModelConfig): Promise<AICompletionResult>;
  stream(config: AIModelConfig): AsyncIterable<AIStreamChunk>;
}
```

## Model Registry

```ts
const AI_MODELS: Record<string, ModelDefinition> = {
  'claude-sonnet-4-6': {
    provider: 'anthropic', streamMode: 'append',
    defaults: { temperature: 0.7, maxTokens: 4096 },
    pricing: { inputPerMillion: 3, outputPerMillion: 15 },
  },
  'mercury-2': {
    provider: 'inception', streamMode: 'replace',
    defaults: { temperature: 0.7, maxTokens: 4096 },
  },
  'mercury-coder-small': {
    provider: 'inception', streamMode: 'replace',
    defaults: { temperature: 0.3, maxTokens: 4096 },
  },
};
```

## Provider Implementations

### Anthropic

- Uses `@anthropic-ai/sdk`
- Factory: `createAnthropicProvider(apiKey)`
- Streaming: `client.messages.stream()` → yields deltas with `mode: 'append'`
- Final chunk includes `usage.input_tokens` and `usage.output_tokens`

### Inception Labs

- Uses OpenAI-compatible REST API at `https://api.inceptionlabs.ai/v1`
- Factory: `createInceptionProvider(apiKey)`
- Streaming: SSE with `diffusing: true` → yields full text with `mode: 'replace'`
- Each chunk is the complete current text (diffusion refinement)

## Trigger.dev Tasks

### `ai-complete` (non-streaming)

- Payload: `{ model, messages, temperature?, maxTokens?, systemPrompt?, userId? }`
- Registers providers from env vars, calls `provider.complete()`
- Logs usage to `ai_usage_log` if `userId` provided
- Returns `AICompletionResult`
- Retry: 3 attempts with exponential backoff

### `ai-stream` (streaming)

- Same payload as `ai-complete`
- Calls `provider.stream()`, pipes chunks to `aiOutputStream` Realtime Stream
- Logs usage from final chunk
- Clients subscribe via `useRealtimeStream(aiOutputStream, runId)`

## Client-Side Rendering

Both platforms use the same logic:

```ts
if (chunk.mode === 'replace') {
  setContent(chunk.content);       // diffusion: replace entire content
} else {
  setContent(prev => prev + chunk.content);  // transformer: append delta
}
```

## Database Schema

```sql
create table ai_usage_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles(id) on delete set null,
  provider text not null,
  model text not null,
  input_tokens int,
  output_tokens int,
  estimated_cost numeric(10, 6),
  created_at timestamptz not null default now()
);
```

RLS: users read own usage, admins read all, inserts via service role only.

## End-to-End Flow

```
Client (web or mobile)
  → Server action / API call triggers Trigger.dev task
  → Gets run ID back
  → Subscribes to Trigger Realtime Stream
  → Receives AIStreamChunk objects
  → Renders based on chunk.mode (append or replace)
  → Task logs usage to ai_usage_log on completion
```

## Not In Scope (v1)

- Conversation persistence / thread storage
- System prompt management
- Tool use / function calling abstraction
- Rate limiting / quotas per user
- Admin usage dashboard
- Migration of existing playground (continues working as-is)
