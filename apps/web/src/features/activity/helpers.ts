import type { SupabaseClient } from "@supabase/supabase-js";

interface LogActivityParams {
  userId: string;
  actorId: string;
  category: string;
  action: string;
  description: string;
  targetType?: string | null;
  metadata?: Record<string, unknown>;
}

export async function logActivity(
  supabase: SupabaseClient,
  params: LogActivityParams
) {
  const { error } = await supabase.rpc("log_activity", {
    p_user_id: params.userId,
    p_actor_id: params.actorId,
    p_category: params.category,
    p_action: params.action,
    p_description: params.description,
    p_target_type: params.targetType ?? null,
    p_metadata: params.metadata ?? {},
    p_ip_address: null,
  });

  if (error) {
    console.error("Failed to log activity:", error.message);
  }
}
