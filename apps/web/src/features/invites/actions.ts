"use server";

import { revalidatePath } from "next/cache";
import { tasks } from "@trigger.dev/sdk";
import { createClient } from "@/lib/supabase/server";
import { logActivity } from "@/features/activity/helpers";

export async function sendInvite(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated" };

  const email = formData.get("email") as string;
  const role = (formData.get("role") as string) || "user";
  const firstName = (formData.get("first_name") as string)?.trim() || null;
  const lastName = (formData.get("last_name") as string)?.trim() || null;

  if (!email || !email.includes("@")) {
    return { error: "Please enter a valid email address" };
  }

  const { data, error } = await supabase.rpc("create_invite", {
    p_email: email.toLowerCase(),
    p_role: role,
    p_first_name: firstName,
    p_last_name: lastName,
  });

  if (error) {
    return { error: error.message };
  }

  const result = data as {
    error?: string;
    id?: string;
    token?: string;
    email?: string;
    expires_at?: string;
  };

  if (result.error) {
    return { error: result.error };
  }

  // Get inviter name for the email
  const { data: profile } = await supabase
    .from("profiles")
    .select("first_name, last_name")
    .eq("id", user.id)
    .single();

  const inviterName =
    [profile?.first_name, profile?.last_name].filter(Boolean).join(" ") ||
    "Someone";

  // Trigger invite email
  try {
    await tasks.trigger("send-invite-email", {
      inviterName,
      recipientEmail: result.email!,
      recipientFirstName: firstName || undefined,
      token: result.token!,
      expiresAt: result.expires_at!,
    });
  } catch (triggerError) {
    console.error("Failed to trigger invite email:", triggerError);
  }

  revalidatePath("/settings/invites");
  revalidatePath("/admin/invites");
  return { success: true };
}

export async function revokeInvite(inviteId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated" };

  const { error } = await supabase
    .from("invites")
    .update({ status: "revoked" })
    .eq("id", inviteId)
    .eq("status", "pending");

  if (error) {
    return { error: "Failed to revoke invite" };
  }

  await logActivity(supabase, {
    userId: user.id,
    actorId: user.id,
    category: "invite",
    action: "revoked",
    description: "Revoked invite " + inviteId,
    targetType: "invite",
    metadata: { invite_id: inviteId },
  });

  revalidatePath("/settings/invites");
  revalidatePath("/admin/invites");
  return { success: true };
}
