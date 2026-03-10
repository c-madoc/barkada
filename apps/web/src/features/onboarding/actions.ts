"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function getOnboardingStatus() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { show: false, items: { emailVerified: false, avatarUploaded: false } };
  }

  // Check if onboarding is enabled globally
  const { data: setting } = await supabase
    .from("app_settings")
    .select("value")
    .eq("key", "enable_onboarding")
    .single();

  const enabled = setting ? setting.value === true : true;

  if (!enabled) {
    return { show: false, items: { emailVerified: false, avatarUploaded: false } };
  }

  // Get profile to check onboarding status and avatar
  const { data: profile } = await supabase
    .from("profiles")
    .select("onboarding_completed_at, avatar_url")
    .eq("id", user.id)
    .single();

  if (profile?.onboarding_completed_at) {
    return { show: false, items: { emailVerified: true, avatarUploaded: !!profile.avatar_url } };
  }

  return {
    show: true,
    items: {
      emailVerified: !!user.email_confirmed_at,
      avatarUploaded: !!profile?.avatar_url,
    },
  };
}

export async function dismissOnboarding() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Not authenticated" };
  }

  const { error } = await supabase
    .from("profiles")
    .update({ onboarding_completed_at: new Date().toISOString() })
    .eq("id", user.id);

  if (error) {
    return { error: error.message };
  }

  // Log to activity log
  const { error: logError } = await supabase.rpc("log_activity", {
    p_user_id: user.id,
    p_actor_id: user.id,
    p_category: "onboarding",
    p_action: "dismissed",
    p_description: "User dismissed onboarding checklist",
    p_target_type: "profile",
    p_metadata: {},
    p_ip_address: null,
  });

  if (logError) {
    console.error("Failed to log onboarding dismiss activity:", logError.message);
  }

  revalidatePath("/dashboard");
  return { success: true };
}
