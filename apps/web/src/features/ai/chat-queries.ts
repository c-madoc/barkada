"use server";

import { createClient } from "@/lib/supabase/server";
import type { AgentConversation, AgentMessage } from "@procraft/shared";

export async function getConversations(): Promise<AgentConversation[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("agent_conversations")
    .select("*")
    .order("updated_at", { ascending: false });

  if (error) return [];

  return (data ?? []).map((c: any) => ({
    id: c.id,
    userId: c.user_id,
    title: c.title,
    model: c.model,
    systemPrompt: c.system_prompt,
    scratchPad: c.scratch_pad,
    activeRunId: c.active_run_id,
    activeRunToken: c.active_run_token,
    createdAt: c.created_at,
    updatedAt: c.updated_at,
  }));
}

export async function getConversationMessages(
  conversationId: string
): Promise<AgentMessage[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("agent_messages")
    .select("*")
    .eq("conversation_id", conversationId)
    .order("sort_order", { ascending: true });

  if (error) return [];

  return (data ?? []).map((m: any) => ({
    id: m.id,
    conversationId: m.conversation_id,
    type: m.type,
    role: m.role,
    content: m.content,
    metadata: m.metadata,
    sortOrder: m.sort_order,
    createdAt: m.created_at,
  }));
}

export async function getConversationContext(
  conversationId: string
): Promise<{
  systemPrompt: string | null;
  messages: AgentMessage[];
}> {
  const supabase = await createClient();

  const { data: conv } = await supabase
    .from("agent_conversations")
    .select("system_prompt")
    .eq("id", conversationId)
    .single();

  let systemPrompt = conv?.system_prompt ?? null;

  if (!systemPrompt) {
    const { data: setting } = await supabase
      .from("app_settings")
      .select("value")
      .eq("key", "agent_system_prompt")
      .maybeSingle();
    systemPrompt = setting?.value ?? null;
  }

  const { data: messages } = await supabase
    .from("agent_messages")
    .select("*")
    .eq("conversation_id", conversationId)
    .order("sort_order", { ascending: true });

  return {
    systemPrompt,
    messages: (messages ?? []).map((m: any) => ({
      id: m.id,
      conversationId: m.conversation_id,
      type: m.type,
      role: m.role,
      content: m.content,
      metadata: m.metadata,
      sortOrder: m.sort_order,
      createdAt: m.created_at,
    })),
  };
}

export async function deleteConversation(conversationId: string): Promise<void> {
  const supabase = await createClient();
  await supabase
    .from("agent_conversations")
    .delete()
    .eq("id", conversationId);
}
