"use server";

import { auth, tasks } from "@trigger.dev/sdk";
import type { AITaskPayload, AIMessage } from "@procraft/shared";
import { createClient } from "@/lib/supabase/server";

interface TriggerAIResult {
  runId: string;
  publicAccessToken: string;
}

export async function triggerAIStream(payload: {
  model: string;
  messages: AIMessage[];
  temperature?: number;
  maxTokens?: number;
  systemPrompt?: string;
}): Promise<TriggerAIResult> {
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
}): Promise<TriggerAIResult> {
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
