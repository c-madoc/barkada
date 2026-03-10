"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

async function getClientIp(): Promise<string | null> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim()
    || h.get("x-real-ip")
    || null;
}

export async function signIn(formData: FormData) {
  const supabase = await createClient();

  const data = {
    email: formData.get("email") as string,
    password: formData.get("password") as string,
  };

  const { error } = await supabase.auth.signInWithPassword(data);

  if (error) {
    return { error: error.message };
  }

  // Stamp the real client IP on the login activity entry
  const ip = await getClientIp();
  if (ip) {
    await supabase.rpc("stamp_auth_activity_ip", { p_ip_address: ip });
  }

  // Check if user has MFA enrolled
  const { data: aal } =
    await supabase.auth.mfa.getAuthenticatorAssuranceLevel();

  if (aal && aal.currentLevel === "aal1" && aal.nextLevel === "aal2") {
    // User has MFA — redirect to verification page
    revalidatePath("/", "layout");
    redirect("/auth/verify-mfa");
  }

  revalidatePath("/", "layout");
  redirect("/dashboard");
}

export async function signUp(formData: FormData) {
  const supabase = await createClient();

  const waitlistToken = formData.get("waitlist_token") as string | null;
  const inviteToken = formData.get("invite_token") as string | null;

  // Check if signups are allowed (skip check if invite or waitlist token present)
  if (!inviteToken && !waitlistToken) {
    const { data: setting } = await supabase
      .from("app_settings")
      .select("value")
      .eq("key", "allow_signups")
      .single();

    const signupsEnabled = setting?.value === true;
    if (!signupsEnabled) {
      return { error: "Signups are currently closed." };
    }
  }

  const data = {
    email: formData.get("email") as string,
    password: formData.get("password") as string,
    options: {
      data: {
        first_name: formData.get("first_name") as string,
        last_name: formData.get("last_name") as string,
      },
    },
  };

  const { error } = await supabase.auth.signUp(data);

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/", "layout");
  redirect("/auth?message=Check your email to confirm your account");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/");
}

export async function requestPasswordReset(
  _prev: { error?: string; message?: string } | null,
  formData: FormData
) {
  const supabase = await createClient();
  const email = formData.get("email") as string;

  if (!email) {
    return { error: "Email is required" };
  }

  const origin = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${origin}/auth/confirm?next=/reset-password`,
  });

  // Always show the same message to prevent email enumeration
  return {
    message:
      "If an account exists with that email, you'll receive a reset link.",
  };
}

export async function resetPassword(
  _prev: { error?: string } | null,
  formData: FormData
) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Not authenticated" };
  }

  const password = formData.get("password") as string;
  const confirmPassword = formData.get("confirm_password") as string;

  if (!password || password.length < 8) {
    return { error: "Password must be at least 8 characters" };
  }

  if (password !== confirmPassword) {
    return { error: "Passwords do not match" };
  }

  const { error } = await supabase.auth.updateUser({ password });

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/", "layout");
  redirect("/dashboard");
}

export async function resendVerificationEmail(
  _prev: { error?: string; message?: string } | null
) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user?.email) {
    return { error: "Not authenticated" };
  }

  const { error } = await supabase.auth.resend({
    type: "signup",
    email: user.email,
  });

  if (error) {
    return { error: error.message };
  }

  return { message: "Verification email sent. Check your inbox." };
}
