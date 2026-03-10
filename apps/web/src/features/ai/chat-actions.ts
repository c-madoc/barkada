"use server";

import { auth, tasks, runs, wait } from "@trigger.dev/sdk";
import type { AgentTaskPayload, AgentToolPreset } from "@procraft/shared";
import { TOOL_PRESETS } from "@procraft/shared";
import { createClient } from "@/lib/supabase/server";

interface StartChatResult {
  runId: string;
  publicAccessToken: string;
  conversationId: string;
}

export async function startChat(payload: {
  conversationId?: string;
  message: string;
  model: string;
  tools?: AgentToolPreset;
}): Promise<StartChatResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) throw new Error("Not authenticated");

  const toolPreset = payload.tools ?? "none";
  const enabledTools = TOOL_PRESETS[toolPreset];

  let resolvedConversationId: string;

  if (payload.conversationId) {
    resolvedConversationId = payload.conversationId;
  } else {
    const { data: conversation, error } = await supabase
      .from("agent_conversations")
      .insert({
        user_id: user.id,
        model: payload.model,
      })
      .select("id")
      .single();

    if (error || !conversation) {
      throw new Error("Failed to create conversation");
    }
    resolvedConversationId = conversation.id;
  }

  const taskPayload: AgentTaskPayload = {
    conversationId: resolvedConversationId,
    message: payload.message,
    model: payload.model,
    userId: user.id,
    enabledTools,
  };

  const handle = await tasks.trigger("ai-agent", taskPayload);

  const publicToken = await auth.createPublicToken({
    scopes: {
      read: { runs: [handle.id] },
    },
    expirationTime: "2h",
  });

  // Store run tracking for reconnection
  await supabase
    .from("agent_conversations")
    .update({
      active_run_id: handle.id,
      active_run_token: publicToken,
    })
    .eq("id", resolvedConversationId);

  return {
    runId: handle.id,
    publicAccessToken: publicToken,
    conversationId: resolvedConversationId,
  };
}

export async function stopChat(runId: string): Promise<void> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) throw new Error("Not authenticated");

  await runs.cancel(runId);
}

export async function confirmToolCall(
  tokenId: string,
  approved: boolean
): Promise<void> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) throw new Error("Not authenticated");

  await wait.completeToken<{ approved: boolean }>(tokenId, { approved });
}
