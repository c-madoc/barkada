"use server";

import { createClient } from "@/lib/supabase/server";

interface CreateNotificationParams {
  userId: string;
  type: "admin" | "feedback" | "security" | "social" | "system";
  title: string;
  body: string;
  actionUrl?: string;
  metadata?: Record<string, unknown>;
  /** Set to false to skip push notification for this notification. Defaults to true. */
  sendPush?: boolean;
}

export async function createNotification(params: CreateNotificationParams) {
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("notify_user", {
    p_user_id: params.userId,
    p_type: params.type,
    p_title: params.title,
    p_body: params.body,
    p_action_url: params.actionUrl ?? null,
    p_metadata: params.metadata ?? {},
    p_send_push: params.sendPush ?? true,
  });

  if (error) {
    console.error("Failed to create notification:", error.message);
    return { error: error.message };
  }

  // Push notification is now triggered automatically via Postgres trigger + pg_net webhook
  return { notificationId: data };
}

export async function getUnreadNotificationCount() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return 0;

  const { count } = await supabase
    .from("notifications")
    .select("*", { count: "exact", head: true })
    .eq("user_id", user.id)
    .eq("is_read", false);

  return count ?? 0;
}
