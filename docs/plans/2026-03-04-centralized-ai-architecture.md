# Centralized AI Architecture Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Create a centralized, provider-agnostic AI layer with streaming support that both web and mobile apps consume through Trigger.dev tasks.

**Architecture:** Provider registry pattern. Types and model configs in `@procraft/shared` (mobile-safe, no runtime deps). Provider implementations and Trigger tasks in `trigger/ai/` (Node.js runtime only). Streaming via Trigger.dev Realtime Streams — clients subscribe with `useRealtimeStream`. Two streaming modes: `append` (transformer LLMs like Claude) and `replace` (diffusion models like Mercury).

**Tech Stack:** `@anthropic-ai/sdk`, Inception Labs REST API, Trigger.dev SDK v4 (tasks + Realtime Streams), `@trigger.dev/react-hooks`, Supabase (usage logging)

**Design doc:** `docs/plans/2026-03-04-centralized-ai-architecture-design.md`

---

### Task 1: Shared AI Types

Create the core type definitions in the shared package. These are pure TypeScript types with zero runtime dependencies — safe for both web and mobile.

**Files:**
- Create: `packages/shared/src/ai/types.ts`
- Create: `packages/shared/src/ai/config.ts`
- Create: `packages/shared/src/ai/index.ts`
- Modify: `packages/shared/src/index.ts`

**Step 1: Create `packages/shared/src/ai/types.ts`**

```ts
/** How streaming chunks should be rendered by clients */
export type StreamMode = "append" | "replace";

/** Supported AI providers */
export type AIProviderName = "anthropic" | "inception";

/** Message format (OpenAI-compatible) */
export interface AIMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

/** Configuration passed to any model call */
export interface AIModelConfig {
  model: string;
  messages: AIMessage[];
  temperature?: number;
  maxTokens?: number;
  systemPrompt?: string;
}

/** Metadata about a completed AI call (for usage logging) */
export interface AIUsageInfo {
  provider: AIProviderName;
  model: string;
  inputTokens?: number;
  outputTokens?: number;
  estimatedCost?: number;
}

/** A streaming chunk from any provider */
export interface AIStreamChunk {
  /** Text content — delta for 'append' mode, full text for 'replace' mode */
  content: string;
  /** How client should render: 'append' concatenates, 'replace' overwrites */
  mode: StreamMode;
  /** True on the final chunk */
  done: boolean;
  /** Populated on the final chunk */
  usage?: AIUsageInfo;
}

/** Non-streaming response */
export interface AICompletionResult {
  content: string;
  usage: AIUsageInfo;
}

/** What every provider must implement (used in trigger/ only, type exported for reference) */
export interface AIProvider {
  name: AIProviderName;
  streamMode: StreamMode;
  complete(config: AIModelConfig): Promise<AICompletionResult>;
  stream(config: AIModelConfig): AsyncIterable<AIStreamChunk>;
}

/** Payload for triggering AI tasks (used by both web and mobile callers) */
export interface AITaskPayload {
  model: string;
  messages: AIMessage[];
  temperature?: number;
  maxTokens?: number;
  systemPrompt?: string;
  userId?: string;
}
```

**Step 2: Create `packages/shared/src/ai/config.ts`**

```ts
import type { AIProviderName, StreamMode } from "./types";

export interface ModelDefinition {
  id: string;
  provider: AIProviderName;
  displayName: string;
  streamMode: StreamMode;
  defaults: {
    temperature: number;
    maxTokens: number;
  };
  pricing?: {
    inputPerMillion: number;
    outputPerMillion: number;
  };
}

export const AI_MODELS: Record<string, ModelDefinition> = {
  "claude-sonnet-4-6": {
    id: "claude-sonnet-4-6",
    provider: "anthropic",
    displayName: "Claude Sonnet 4.6",
    streamMode: "append",
    defaults: { temperature: 0.7, maxTokens: 4096 },
    pricing: { inputPerMillion: 3, outputPerMillion: 15 },
  },
  "mercury-2": {
    id: "mercury-2",
    provider: "inception",
    displayName: "Mercury 2",
    streamMode: "replace",
    defaults: { temperature: 0.7, maxTokens: 4096 },
  },
  "mercury-coder-small": {
    id: "mercury-coder-small",
    provider: "inception",
    displayName: "Mercury Coder",
    streamMode: "replace",
    defaults: { temperature: 0.3, maxTokens: 4096 },
  },
};

export function getModelDefinition(modelId: string): ModelDefinition {
  const model = AI_MODELS[modelId];
  if (!model) throw new Error(`Unknown AI model: "${modelId}"`);
  return model;
}
```

**Step 3: Create `packages/shared/src/ai/index.ts`**

```ts
export type {
  StreamMode,
  AIProviderName,
  AIMessage,
  AIModelConfig,
  AIUsageInfo,
  AIStreamChunk,
  AICompletionResult,
  AIProvider,
  AITaskPayload,
} from "./types";

export type { ModelDefinition } from "./config";

export { AI_MODELS, getModelDefinition } from "./config";
```

**Step 4: Update `packages/shared/src/index.ts`**

Add to the end of the existing exports:

```ts
// AI
export type {
  StreamMode,
  AIProviderName,
  AIMessage,
  AIModelConfig,
  AIUsageInfo,
  AIStreamChunk,
  AICompletionResult,
  AIProvider,
  AITaskPayload,
  ModelDefinition,
} from "./ai";

export { AI_MODELS, getModelDefinition } from "./ai";
```

**Step 5: Verify TypeScript compiles**

Run: `cd packages/shared && npx tsc --noEmit`
Expected: No errors

**Step 6: Commit**

```bash
git add packages/shared/src/ai/ packages/shared/src/index.ts
git commit -m "feat(shared): add AI types and model configuration"
```

---

### Task 2: Provider Registry and Implementations

Create the provider implementations and registry. These live in `trigger/ai/` because they depend on Node.js SDKs (`@anthropic-ai/sdk`, `fetch` for Inception) that only run server-side in Trigger.dev tasks.

**Files:**
- Create: `trigger/ai/registry.ts`
- Create: `trigger/ai/providers/anthropic.ts`
- Create: `trigger/ai/providers/inception.ts`

**Step 1: Create `trigger/ai/registry.ts`**

```ts
import type { AIProvider, AIProviderName } from "@procraft/shared";
import { getModelDefinition } from "@procraft/shared";

const providers = new Map<AIProviderName, AIProvider>();

export function registerProvider(provider: AIProvider): void {
  providers.set(provider.name, provider);
}

export function getProvider(providerName: AIProviderName): AIProvider {
  const provider = providers.get(providerName);
  if (!provider) {
    throw new Error(
      `AI provider "${providerName}" not registered. Check that the API key env var is set.`
    );
  }
  return provider;
}

export function getProviderForModel(modelId: string): AIProvider {
  const model = getModelDefinition(modelId);
  return getProvider(model.provider);
}

/** Call once at task startup to register all available providers */
export function initProviders(): void {
  // Lazy import to avoid loading SDKs when not needed
  if (process.env.ANTHROPIC_API_KEY && !providers.has("anthropic")) {
    const { createAnthropicProvider } = require("./providers/anthropic");
    registerProvider(createAnthropicProvider(process.env.ANTHROPIC_API_KEY));
  }
  if (process.env.INCEPTION_API_KEY && !providers.has("inception")) {
    const { createInceptionProvider } = require("./providers/inception");
    registerProvider(createInceptionProvider(process.env.INCEPTION_API_KEY));
  }
}
```

**Step 2: Create `trigger/ai/providers/anthropic.ts`**

```ts
import Anthropic from "@anthropic-ai/sdk";
import type {
  AIProvider,
  AIModelConfig,
  AIStreamChunk,
} from "@procraft/shared";

export function createAnthropicProvider(apiKey: string): AIProvider {
  const client = new Anthropic({ apiKey });

  return {
    name: "anthropic",
    streamMode: "append",

    async complete(config: AIModelConfig) {
      const messages = config.messages
        .filter((m) => m.role !== "system")
        .map((m) => ({
          role: m.role as "user" | "assistant",
          content: m.content,
        }));

      const response = await client.messages.create({
        model: config.model,
        max_tokens: config.maxTokens ?? 4096,
        temperature: config.temperature ?? 0.7,
        system: config.systemPrompt,
        messages,
      });

      const text = response.content
        .filter((b) => b.type === "text")
        .map((b) => b.text)
        .join("");

      return {
        content: text,
        usage: {
          provider: "anthropic",
          model: config.model,
          inputTokens: response.usage.input_tokens,
          outputTokens: response.usage.output_tokens,
        },
      };
    },

    async *stream(config: AIModelConfig): AsyncIterable<AIStreamChunk> {
      const messages = config.messages
        .filter((m) => m.role !== "system")
        .map((m) => ({
          role: m.role as "user" | "assistant",
          content: m.content,
        }));

      const stream = client.messages.stream({
        model: config.model,
        max_tokens: config.maxTokens ?? 4096,
        temperature: config.temperature ?? 0.7,
        system: config.systemPrompt,
        messages,
      });

      for await (const event of stream) {
        if (
          event.type === "content_block_delta" &&
          event.delta.type === "text_delta"
        ) {
          yield { content: event.delta.text, mode: "append", done: false };
        }
      }

      const finalMessage = await stream.finalMessage();
      yield {
        content: "",
        mode: "append",
        done: true,
        usage: {
          provider: "anthropic",
          model: config.model,
          inputTokens: finalMessage.usage.input_tokens,
          outputTokens: finalMessage.usage.output_tokens,
        },
      };
    },
  };
}
```

**Step 3: Create `trigger/ai/providers/inception.ts`**

```ts
import type {
  AIProvider,
  AIModelConfig,
  AIStreamChunk,
} from "@procraft/shared";

const INCEPTION_BASE_URL = "https://api.inceptionlabs.ai/v1";

export function createInceptionProvider(apiKey: string): AIProvider {
  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${apiKey}`,
  };

  return {
    name: "inception",
    streamMode: "replace",

    async complete(config: AIModelConfig) {
      const res = await fetch(`${INCEPTION_BASE_URL}/chat/completions`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          model: config.model,
          messages: config.messages,
          max_tokens: config.maxTokens ?? 4096,
          temperature: config.temperature ?? 0.7,
          stream: false,
        }),
      });

      if (!res.ok) {
        throw new Error(`Inception API error: ${res.status} ${await res.text()}`);
      }

      const data = await res.json();
      const choice = data.choices[0];

      return {
        content: choice.message.content,
        usage: {
          provider: "inception",
          model: config.model,
          inputTokens: data.usage?.prompt_tokens,
          outputTokens: data.usage?.completion_tokens,
        },
      };
    },

    async *stream(config: AIModelConfig): AsyncIterable<AIStreamChunk> {
      const res = await fetch(`${INCEPTION_BASE_URL}/chat/completions`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          model: config.model,
          messages: config.messages,
          max_tokens: config.maxTokens ?? 4096,
          temperature: config.temperature ?? 0.7,
          stream: true,
          diffusing: true,
        }),
      });

      if (!res.ok) {
        throw new Error(`Inception API error: ${res.status} ${await res.text()}`);
      }

      const reader = res.body!.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop()!;

        for (const line of lines) {
          if (!line.startsWith("data: ") || line === "data: [DONE]") continue;
          try {
            const parsed = JSON.parse(line.slice(6));
            const delta = parsed.choices?.[0]?.delta?.content;
            if (delta != null) {
              yield { content: delta, mode: "replace", done: false };
            }
          } catch {
            // Skip malformed JSON chunks
          }
        }
      }

      yield { content: "", mode: "replace", done: true };
    },
  };
}
```

**Step 4: Commit**

```bash
git add trigger/ai/
git commit -m "feat(trigger): add AI provider registry and implementations

Anthropic (append streaming) and Inception Labs (diffusion replace streaming)"
```

---

### Task 3: Database Migration for Usage Logging

Create the `ai_usage_log` table for tracking AI usage and costs.

**Files:**
- Create: `supabase/migrations/XXXXXX_create_ai_usage_log.sql` (via Supabase MCP or CLI)

**Step 1: Apply migration via Supabase MCP**

Use the `mcp__supabase__apply_migration` tool with name `create_ai_usage_log` and this SQL:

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

create index idx_ai_usage_log_user_id on ai_usage_log(user_id);
create index idx_ai_usage_log_created_at on ai_usage_log(created_at);

alter table ai_usage_log enable row level security;

create policy "Users can view own usage"
  on ai_usage_log for select
  using (auth.uid() = user_id);

create policy "Admins can view all usage"
  on ai_usage_log for select
  using (
    exists (
      select 1 from profiles
      where profiles.id = auth.uid()
      and profiles.role = 'admin'
    )
  );
```

**Step 2: Apply migration locally**

Run: `npx supabase db push --local`
Expected: Migration applies successfully

**Step 3: Commit**

```bash
git add supabase/migrations/
git commit -m "feat(db): add ai_usage_log table for tracking AI usage and costs"
```

---

### Task 4: Trigger.dev AI Tasks

Create the Realtime Stream definition, usage logging helper, and the two core tasks (complete + stream).

**Files:**
- Create: `trigger/ai/streams.ts`
- Create: `trigger/ai/usage.ts`
- Create: `trigger/ai/complete.ts`
- Create: `trigger/ai/stream.ts`

**Step 1: Create `trigger/ai/streams.ts`**

```ts
import { streams } from "@trigger.dev/sdk";
import type { AIStreamChunk } from "@procraft/shared";

/** Realtime stream that clients subscribe to for AI output */
export const aiOutputStream = streams.define<AIStreamChunk>({
  id: "ai-output",
});
```

**Step 2: Create `trigger/ai/usage.ts`**

```ts
import { createClient } from "@supabase/supabase-js";
import { AI_MODELS, type AIUsageInfo } from "@procraft/shared";

export async function logUsage(
  userId: string,
  usage: AIUsageInfo
): Promise<void> {
  const supabase = createClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  const modelDef = AI_MODELS[usage.model];
  const estimatedCost =
    modelDef?.pricing && usage.inputTokens != null && usage.outputTokens != null
      ? (usage.inputTokens * modelDef.pricing.inputPerMillion +
          usage.outputTokens * modelDef.pricing.outputPerMillion) /
        1_000_000
      : null;

  const { error } = await supabase.from("ai_usage_log").insert({
    user_id: userId,
    provider: usage.provider,
    model: usage.model,
    input_tokens: usage.inputTokens,
    output_tokens: usage.outputTokens,
    estimated_cost: estimatedCost,
  });

  if (error) {
    console.error("Failed to log AI usage:", error);
  }
}
```

**Step 3: Create `trigger/ai/complete.ts`**

```ts
import { task } from "@trigger.dev/sdk";
import type { AITaskPayload } from "@procraft/shared";
import { getModelDefinition } from "@procraft/shared";
import { initProviders, getProviderForModel } from "./registry";
import { logUsage } from "./usage";

export const aiComplete = task({
  id: "ai-complete",
  retry: { maxAttempts: 3, factor: 2, minTimeoutInMs: 1000 },
  run: async (payload: AITaskPayload) => {
    initProviders();

    const modelDef = getModelDefinition(payload.model);
    const provider = getProviderForModel(payload.model);

    const result = await provider.complete({
      model: payload.model,
      messages: payload.messages,
      temperature: payload.temperature ?? modelDef.defaults.temperature,
      maxTokens: payload.maxTokens ?? modelDef.defaults.maxTokens,
      systemPrompt: payload.systemPrompt,
    });

    if (payload.userId) {
      await logUsage(payload.userId, result.usage);
    }

    return result;
  },
});
```

**Step 4: Create `trigger/ai/stream.ts`**

```ts
import { task } from "@trigger.dev/sdk";
import type { AITaskPayload } from "@procraft/shared";
import { getModelDefinition } from "@procraft/shared";
import { initProviders, getProviderForModel } from "./registry";
import { logUsage } from "./usage";
import { aiOutputStream } from "./streams";

export const aiStream = task({
  id: "ai-stream",
  run: async (payload: AITaskPayload) => {
    initProviders();

    const modelDef = getModelDefinition(payload.model);
    const provider = getProviderForModel(payload.model);

    const stream = provider.stream({
      model: payload.model,
      messages: payload.messages,
      temperature: payload.temperature ?? modelDef.defaults.temperature,
      maxTokens: payload.maxTokens ?? modelDef.defaults.maxTokens,
      systemPrompt: payload.systemPrompt,
    });

    for await (const chunk of stream) {
      aiOutputStream.write(chunk);

      if (chunk.done && chunk.usage && payload.userId) {
        await logUsage(payload.userId, chunk.usage);
      }
    }
  },
});
```

**Step 5: Commit**

```bash
git add trigger/ai/
git commit -m "feat(trigger): add AI complete and stream tasks with Realtime Streams"
```

---

### Task 5: Web Integration

Install Trigger React hooks, create a server action to trigger AI tasks (creates public token for Realtime subscription), and create a reusable `useAIStream` hook.

**Files:**
- Create: `apps/web/src/features/ai/actions.ts`
- Create: `apps/web/src/features/ai/use-ai-stream.ts`
- Create: `apps/web/src/features/ai/use-ai-complete.ts`

**Step 1: Install `@trigger.dev/react-hooks`**

Run: `npm install @trigger.dev/react-hooks -w apps/web`

**Step 2: Create `apps/web/src/features/ai/actions.ts`**

Server action that triggers an AI task and returns the run ID + public access token for Realtime subscription.

```ts
"use server";

import { auth } from "@trigger.dev/sdk";
import { tasks } from "@trigger.dev/sdk";
import type { AITaskPayload, AIMessage } from "@procraft/shared";
import { createClient } from "@/lib/supabase/server";

interface TriggerAIStreamResult {
  runId: string;
  publicAccessToken: string;
}

export async function triggerAIStream(payload: {
  model: string;
  messages: AIMessage[];
  temperature?: number;
  maxTokens?: number;
  systemPrompt?: string;
}): Promise<TriggerAIStreamResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) throw new Error("Not authenticated");

  const taskPayload: AITaskPayload = {
    ...payload,
    userId: user.id,
  };

  const handle = await tasks.trigger("ai-stream", taskPayload);

  const publicToken = await auth.createPublicToken({
    scopes: {
      read: { runs: [handle.id] },
    },
    expirationTime: "1h",
  });

  return {
    runId: handle.id,
    publicAccessToken: publicToken,
  };
}

export async function triggerAIComplete(payload: {
  model: string;
  messages: AIMessage[];
  temperature?: number;
  maxTokens?: number;
  systemPrompt?: string;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) throw new Error("Not authenticated");

  const taskPayload: AITaskPayload = {
    ...payload,
    userId: user.id,
  };

  const handle = await tasks.trigger("ai-complete", taskPayload);

  const publicToken = await auth.createPublicToken({
    scopes: {
      read: { runs: [handle.id] },
    },
    expirationTime: "1h",
  });

  return {
    runId: handle.id,
    publicAccessToken: publicToken,
  };
}
```

**Step 3: Create `apps/web/src/features/ai/use-ai-stream.ts`**

```ts
"use client";

import { useState, useEffect, useCallback } from "react";
import { useRealtimeRun } from "@trigger.dev/react-hooks";
import type { AIStreamChunk, AIMessage } from "@procraft/shared";
import { triggerAIStream } from "./actions";

interface UseAIStreamOptions {
  model: string;
  systemPrompt?: string;
  temperature?: number;
  maxTokens?: number;
}

interface UseAIStreamReturn {
  content: string;
  isStreaming: boolean;
  error: string | null;
  send: (messages: AIMessage[]) => Promise<void>;
  reset: () => void;
}

export function useAIStream(options: UseAIStreamOptions): UseAIStreamReturn {
  const [content, setContent] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [runInfo, setRunInfo] = useState<{
    runId: string;
    accessToken: string;
  } | null>(null);

  // Subscribe to the run when we have a runId
  const { run } = useRealtimeRun(runInfo?.runId ?? null, {
    accessToken: runInfo?.accessToken ?? "",
    enabled: !!runInfo,
  });

  // Watch run status for completion/failure
  useEffect(() => {
    if (!run) return;

    if (run.status === "COMPLETED") {
      setIsStreaming(false);
    } else if (run.status === "FAILED") {
      setIsStreaming(false);
      setError("AI task failed");
    }
  }, [run?.status]);

  const send = useCallback(
    async (messages: AIMessage[]) => {
      setIsStreaming(true);
      setError(null);
      setContent("");

      try {
        const result = await triggerAIStream({
          model: options.model,
          messages,
          systemPrompt: options.systemPrompt,
          temperature: options.temperature,
          maxTokens: options.maxTokens,
        });

        setRunInfo({
          runId: result.runId,
          accessToken: result.publicAccessToken,
        });
      } catch (e) {
        setIsStreaming(false);
        setError(e instanceof Error ? e.message : "Failed to start AI stream");
      }
    },
    [options.model, options.systemPrompt, options.temperature, options.maxTokens]
  );

  const reset = useCallback(() => {
    setContent("");
    setIsStreaming(false);
    setError(null);
    setRunInfo(null);
  }, []);

  return { content, isStreaming, error, send, reset };
}
```

> **Note:** The `useRealtimeStream` hook (from Trigger.dev) is the ideal approach for consuming `aiOutputStream` stream data. However, at the time of writing, verify whether `@trigger.dev/react-hooks` exports `useRealtimeStream` in v4.4.x. If not available, the `useRealtimeRun` hook with metadata-based streaming is the fallback. The implementer should check the installed version's exports and adapt accordingly. See `trigger-realtime` skill for both patterns.

**Step 4: Create `apps/web/src/features/ai/use-ai-complete.ts`**

```ts
"use client";

import { useState, useCallback } from "react";
import { useRealtimeRun } from "@trigger.dev/react-hooks";
import type { AIMessage, AICompletionResult } from "@procraft/shared";
import { triggerAIComplete } from "./actions";

interface UseAICompleteOptions {
  model: string;
  systemPrompt?: string;
  temperature?: number;
  maxTokens?: number;
}

interface UseAICompleteReturn {
  result: AICompletionResult | null;
  isLoading: boolean;
  error: string | null;
  send: (messages: AIMessage[]) => Promise<void>;
  reset: () => void;
}

export function useAIComplete(
  options: UseAICompleteOptions
): UseAICompleteReturn {
  const [result, setResult] = useState<AICompletionResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [runInfo, setRunInfo] = useState<{
    runId: string;
    accessToken: string;
  } | null>(null);

  const { run } = useRealtimeRun(runInfo?.runId ?? null, {
    accessToken: runInfo?.accessToken ?? "",
    enabled: !!runInfo,
    onComplete: (completedRun) => {
      setResult(completedRun.output as AICompletionResult);
      setIsLoading(false);
    },
  });

  const send = useCallback(
    async (messages: AIMessage[]) => {
      setIsLoading(true);
      setError(null);
      setResult(null);

      try {
        const res = await triggerAIComplete({
          model: options.model,
          messages,
          systemPrompt: options.systemPrompt,
          temperature: options.temperature,
          maxTokens: options.maxTokens,
        });

        setRunInfo({
          runId: res.runId,
          accessToken: res.publicAccessToken,
        });
      } catch (e) {
        setIsLoading(false);
        setError(
          e instanceof Error ? e.message : "Failed to start AI completion"
        );
      }
    },
    [options.model, options.systemPrompt, options.temperature, options.maxTokens]
  );

  const reset = useCallback(() => {
    setResult(null);
    setIsLoading(false);
    setError(null);
    setRunInfo(null);
  }, []);

  return { result, isLoading, error, send, reset };
}
```

**Step 5: Commit**

```bash
git add apps/web/src/features/ai/ apps/web/package.json package-lock.json
git commit -m "feat(web): add AI server actions and streaming hooks

triggerAIStream/triggerAIComplete server actions + useAIStream/useAIComplete hooks"
```

---

### Task 6: Mobile Integration

Create an API endpoint the mobile app can call to trigger AI tasks (mobile can't use server actions). Install Trigger React hooks in mobile. Create matching hooks.

**Files:**
- Create: `apps/web/src/app/api/ai/trigger/route.ts`
- Create: `apps/mobile/hooks/use-ai-stream.ts`
- Create: `apps/mobile/hooks/use-ai-complete.ts`

**Step 1: Install `@trigger.dev/react-hooks` in mobile**

Run: `npm install @trigger.dev/react-hooks -w apps/mobile`

**Step 2: Create `apps/web/src/app/api/ai/trigger/route.ts`**

API endpoint for mobile to trigger AI tasks. Authenticates via Supabase auth header.

```ts
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { auth, tasks } from "@trigger.dev/sdk";
import type { AITaskPayload } from "@procraft/shared";

export async function POST(req: NextRequest) {
  // Authenticate via Authorization header (mobile sends Supabase access token)
  const authHeader = req.headers.get("authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const token = authHeader.slice(7);
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser(token);

  if (authError || !user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const { model, messages, temperature, maxTokens, systemPrompt, stream } =
    body;

  if (!model || !messages) {
    return NextResponse.json(
      { error: "model and messages are required" },
      { status: 400 }
    );
  }

  const taskPayload: AITaskPayload = {
    model,
    messages,
    temperature,
    maxTokens,
    systemPrompt,
    userId: user.id,
  };

  const taskId = stream !== false ? "ai-stream" : "ai-complete";
  const handle = await tasks.trigger(taskId, taskPayload);

  const publicToken = await auth.createPublicToken({
    scopes: {
      read: { runs: [handle.id] },
    },
    expirationTime: "1h",
  });

  return NextResponse.json({
    runId: handle.id,
    publicAccessToken: publicToken,
  });
}
```

**Step 3: Create `apps/mobile/hooks/use-ai-stream.ts`**

```ts
import { useState, useEffect, useCallback } from "react";
import { useRealtimeRun } from "@trigger.dev/react-hooks";
import type { AIMessage, AIStreamChunk } from "@procraft/shared";
import { useAuth } from "@/contexts/auth-context";

const API_BASE = process.env.EXPO_PUBLIC_SITE_URL;

interface UseAIStreamOptions {
  model: string;
  systemPrompt?: string;
  temperature?: number;
  maxTokens?: number;
}

interface UseAIStreamReturn {
  content: string;
  isStreaming: boolean;
  error: string | null;
  send: (messages: AIMessage[]) => Promise<void>;
  reset: () => void;
}

export function useAIStream(options: UseAIStreamOptions): UseAIStreamReturn {
  const { session } = useAuth();
  const [content, setContent] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [runInfo, setRunInfo] = useState<{
    runId: string;
    accessToken: string;
  } | null>(null);

  const { run } = useRealtimeRun(runInfo?.runId ?? null, {
    accessToken: runInfo?.accessToken ?? "",
    enabled: !!runInfo,
  });

  useEffect(() => {
    if (!run) return;

    if (run.status === "COMPLETED") {
      setIsStreaming(false);
    } else if (run.status === "FAILED") {
      setIsStreaming(false);
      setError("AI task failed");
    }
  }, [run?.status]);

  const send = useCallback(
    async (messages: AIMessage[]) => {
      if (!session?.access_token) {
        setError("Not authenticated");
        return;
      }

      setIsStreaming(true);
      setError(null);
      setContent("");

      try {
        const res = await fetch(`${API_BASE}/api/ai/trigger`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({
            model: options.model,
            messages,
            systemPrompt: options.systemPrompt,
            temperature: options.temperature,
            maxTokens: options.maxTokens,
            stream: true,
          }),
        });

        if (!res.ok) throw new Error(`API error: ${res.status}`);

        const data = await res.json();
        setRunInfo({
          runId: data.runId,
          accessToken: data.publicAccessToken,
        });
      } catch (e) {
        setIsStreaming(false);
        setError(e instanceof Error ? e.message : "Failed to start AI stream");
      }
    },
    [
      session?.access_token,
      options.model,
      options.systemPrompt,
      options.temperature,
      options.maxTokens,
    ]
  );

  const reset = useCallback(() => {
    setContent("");
    setIsStreaming(false);
    setError(null);
    setRunInfo(null);
  }, []);

  return { content, isStreaming, error, send, reset };
}
```

**Step 4: Create `apps/mobile/hooks/use-ai-complete.ts`**

```ts
import { useState, useCallback } from "react";
import { useRealtimeRun } from "@trigger.dev/react-hooks";
import type { AIMessage, AICompletionResult } from "@procraft/shared";
import { useAuth } from "@/contexts/auth-context";

const API_BASE = process.env.EXPO_PUBLIC_SITE_URL;

interface UseAICompleteOptions {
  model: string;
  systemPrompt?: string;
  temperature?: number;
  maxTokens?: number;
}

interface UseAICompleteReturn {
  result: AICompletionResult | null;
  isLoading: boolean;
  error: string | null;
  send: (messages: AIMessage[]) => Promise<void>;
  reset: () => void;
}

export function useAIComplete(
  options: UseAICompleteOptions
): UseAICompleteReturn {
  const { session } = useAuth();
  const [result, setResult] = useState<AICompletionResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [runInfo, setRunInfo] = useState<{
    runId: string;
    accessToken: string;
  } | null>(null);

  const { run } = useRealtimeRun(runInfo?.runId ?? null, {
    accessToken: runInfo?.accessToken ?? "",
    enabled: !!runInfo,
    onComplete: (completedRun) => {
      setResult(completedRun.output as AICompletionResult);
      setIsLoading(false);
    },
  });

  const send = useCallback(
    async (messages: AIMessage[]) => {
      if (!session?.access_token) {
        setError("Not authenticated");
        return;
      }

      setIsLoading(true);
      setError(null);
      setResult(null);

      try {
        const res = await fetch(`${API_BASE}/api/ai/trigger`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({
            model: options.model,
            messages,
            systemPrompt: options.systemPrompt,
            temperature: options.temperature,
            maxTokens: options.maxTokens,
            stream: false,
          }),
        });

        if (!res.ok) throw new Error(`API error: ${res.status}`);

        const data = await res.json();
        setRunInfo({
          runId: data.runId,
          accessToken: data.publicAccessToken,
        });
      } catch (e) {
        setIsLoading(false);
        setError(
          e instanceof Error ? e.message : "Failed to start AI completion"
        );
      }
    },
    [
      session?.access_token,
      options.model,
      options.systemPrompt,
      options.temperature,
      options.maxTokens,
    ]
  );

  const reset = useCallback(() => {
    setResult(null);
    setIsLoading(false);
    setError(null);
    setRunInfo(null);
  }, []);

  return { result, isLoading, error, send, reset };
}
```

**Step 5: Add `EXPO_PUBLIC_SITE_URL` to mobile env example**

Modify: `apps/mobile/.env.example` — add:

```bash
EXPO_PUBLIC_SITE_URL=http://localhost:3000
```

**Step 6: Commit**

```bash
git add apps/web/src/app/api/ai/ apps/mobile/hooks/use-ai-stream.ts apps/mobile/hooks/use-ai-complete.ts apps/mobile/.env.example apps/mobile/package.json package-lock.json
git commit -m "feat(mobile): add AI API endpoint and mobile hooks

API endpoint at /api/ai/trigger for mobile auth, useAIStream + useAIComplete hooks"
```

---

### Task 7: Documentation Updates

Update CLAUDE.md files and env examples to document the new AI architecture.

**Files:**
- Modify: `CLAUDE.md` (root)
- Modify: `packages/shared/CLAUDE.md`
- Create: `apps/web/src/features/ai/CLAUDE.md`

**Step 1: Add AI section to root `CLAUDE.md`**

Add after the Blog section:

```markdown
## AI / LLM Integration

Centralized, provider-agnostic AI layer consumed by both web and mobile through Trigger.dev tasks:

- **Shared types:** `packages/shared/src/ai/` — `AIMessage`, `AIStreamChunk`, `AIProvider`, `AITaskPayload`, model definitions
- **Provider implementations:** `trigger/ai/providers/` — Anthropic (append streaming), Inception Labs (diffusion replace streaming)
- **Registry:** `trigger/ai/registry.ts` — `initProviders()`, `getProviderForModel()`
- **Trigger tasks:** `trigger/ai/complete.ts` (non-streaming), `trigger/ai/stream.ts` (streaming via Realtime Streams)
- **Usage logging:** `ai_usage_log` table — tracks provider, model, tokens, estimated cost per request
- **Web hooks:** `apps/web/src/features/ai/` — `useAIStream()`, `useAIComplete()` + server actions
- **Mobile hooks:** `apps/mobile/hooks/use-ai-stream.ts`, `use-ai-complete.ts` — via `/api/ai/trigger` endpoint
- **Streaming modes:** `append` (transformer LLMs — concatenate deltas) vs `replace` (diffusion models — overwrite full text)

To call an AI model from the web app:
\`\`\`tsx
import { useAIStream } from "@/features/ai/use-ai-stream";

const { content, isStreaming, send } = useAIStream({ model: "claude-sonnet-4-6" });
await send([{ role: "user", content: "Hello" }]);
\`\`\`

To add a new model: add an entry to `AI_MODELS` in `packages/shared/src/ai/config.ts`.
To add a new provider: create `trigger/ai/providers/<name>.ts` implementing `AIProvider`, register in `trigger/ai/registry.ts`.
```

**Step 2: Update `packages/shared/CLAUDE.md`**

Add a section about the AI types:

```markdown
## AI Types

`src/ai/` contains types and model configuration for the centralized AI layer:

- `types.ts` — Core interfaces: `AIMessage`, `AIStreamChunk`, `AIProvider`, `AITaskPayload`, `AICompletionResult`
- `config.ts` — `AI_MODELS` registry with model definitions, defaults, and pricing. `getModelDefinition()` helper
- No runtime dependencies — safe for both web and mobile import
- Provider implementations live in `trigger/ai/providers/` (Node.js only, not in this package)
```

**Step 3: Create `apps/web/src/features/ai/CLAUDE.md`**

```markdown
# AI Feature

Centralized AI integration using Trigger.dev tasks with Realtime Streams.

## Files

- `actions.ts` — Server actions: `triggerAIStream()`, `triggerAIComplete()`. Creates Trigger task + public access token
- `use-ai-stream.ts` — Hook for streaming AI responses. Handles both append (transformer) and replace (diffusion) modes
- `use-ai-complete.ts` — Hook for non-streaming AI completions. Returns full result on completion

## Usage

```tsx
const { content, isStreaming, send } = useAIStream({ model: "claude-sonnet-4-6" });
await send([{ role: "user", content: "Hello" }]);
// content updates in real-time via Trigger Realtime
```

## Architecture

1. Hook calls server action → triggers Trigger.dev task
2. Server action returns `{ runId, publicAccessToken }`
3. Hook subscribes to Trigger Realtime using the token
4. Streaming chunks flow back to the hook
5. Hook updates `content` state based on `StreamMode` (append vs replace)

## Mobile Equivalent

Mobile uses the same Trigger tasks but triggers via `/api/ai/trigger` API endpoint instead of server actions. See `apps/mobile/hooks/use-ai-stream.ts`.
```

**Step 4: Commit**

```bash
git add CLAUDE.md packages/shared/CLAUDE.md apps/web/src/features/ai/CLAUDE.md
git commit -m "docs: add AI architecture documentation to CLAUDE.md files"
```

---

### Task 8: Verify End-to-End

Smoke test the full stack to make sure everything connects.

**Step 1: Start local Supabase and verify migration**

Run: `npx supabase db push --local`
Expected: All migrations apply, including `create_ai_usage_log`

**Step 2: Verify TypeScript compilation**

Run: `npm run build:web`
Expected: No type errors related to AI imports

**Step 3: Start Trigger.dev dev server**

Run: `npm run dev:trigger`
Expected: `ai-complete` and `ai-stream` tasks registered successfully

**Step 4: Commit any fixes**

If any compilation or integration issues are found, fix and commit:

```bash
git commit -m "fix: resolve AI integration issues found during verification"
```
