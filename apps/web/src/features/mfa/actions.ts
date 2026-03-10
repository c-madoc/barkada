"use server";

import crypto from "crypto";
import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { logActivity } from "@/features/activity/helpers";

// ---------------------------------------------------------------------------
// Internal helper — generate 10 random 8-hex-char recovery codes
// ---------------------------------------------------------------------------

async function generateRecoveryCodes(
  supabase: SupabaseClient,
  userId: string
): Promise<string[]> {
  const codes: string[] = [];
  const rows: { user_id: string; code_hash: string }[] = [];

  for (let i = 0; i < 10; i++) {
    const code = crypto.randomBytes(4).toString("hex"); // 8 hex chars
    codes.push(code);
    const hash = await bcrypt.hash(code, 10);
    rows.push({ user_id: userId, code_hash: hash });
  }

  const { error } = await supabase.from("mfa_recovery_codes").insert(rows);

  if (error) {
    throw new Error("Failed to store recovery codes");
  }

  return codes;
}

// ---------------------------------------------------------------------------
// getMfaFactors — get user's verified TOTP factors
// ---------------------------------------------------------------------------

export async function getMfaFactors() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Not authenticated" };
  }

  const { data, error } = await supabase.auth.mfa.listFactors();

  if (error) {
    return { error: error.message };
  }

  const verifiedFactors = data.totp.filter(
    (f) => f.status === "verified"
  );

  return { success: true, factors: verifiedFactors };
}

// ---------------------------------------------------------------------------
// enrollMfa — create unverified TOTP factor, return QR code URI + secret
// ---------------------------------------------------------------------------

export async function enrollMfa() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Not authenticated" };
  }

  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: "totp",
    friendlyName: "Authenticator App",
  });

  if (error) {
    return { error: error.message };
  }

  return {
    success: true,
    factorId: data.id,
    qrCode: data.totp.qr_code,
    secret: data.totp.secret,
    uri: data.totp.uri,
  };
}

// ---------------------------------------------------------------------------
// verifyMfaEnrollment — challenge + verify to activate factor, generate
//                       recovery codes
// ---------------------------------------------------------------------------

export async function verifyMfaEnrollment(factorId: string, code: string) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Not authenticated" };
  }

  // Create a challenge for this factor
  const { data: challengeData, error: challengeError } =
    await supabase.auth.mfa.challenge({ factorId });

  if (challengeError) {
    return { error: challengeError.message };
  }

  // Verify the TOTP code against the challenge
  const { error: verifyError } = await supabase.auth.mfa.verify({
    factorId,
    challengeId: challengeData.id,
    code,
  });

  if (verifyError) {
    return { error: verifyError.message };
  }

  // Generate recovery codes
  let recoveryCodes: string[];
  try {
    recoveryCodes = await generateRecoveryCodes(supabase, user.id);
  } catch (err) {
    return { error: (err as Error).message };
  }

  // Log activity
  await logActivity(supabase, {
    userId: user.id,
    actorId: user.id,
    category: "security",
    action: "mfa_enrolled",
    description: "Two-factor authentication enabled",
    targetType: "mfa",
  });

  revalidatePath("/settings", "layout");

  return { success: true, recoveryCodes };
}

// ---------------------------------------------------------------------------
// disableMfa — verify TOTP code, unenroll factor, delete recovery codes
// ---------------------------------------------------------------------------

export async function disableMfa(factorId: string, code: string) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Not authenticated" };
  }

  // Verify the TOTP code before allowing disable
  const { data: challengeData, error: challengeError } =
    await supabase.auth.mfa.challenge({ factorId });

  if (challengeError) {
    return { error: challengeError.message };
  }

  const { error: verifyError } = await supabase.auth.mfa.verify({
    factorId,
    challengeId: challengeData.id,
    code,
  });

  if (verifyError) {
    return { error: verifyError.message };
  }

  // Unenroll the factor
  const { error: unenrollError } = await supabase.auth.mfa.unenroll({
    factorId,
  });

  if (unenrollError) {
    return { error: unenrollError.message };
  }

  // Delete all recovery codes for this user
  const { error: deleteError } = await supabase
    .from("mfa_recovery_codes")
    .delete()
    .eq("user_id", user.id);

  if (deleteError) {
    console.error("Failed to delete recovery codes:", deleteError.message);
  }

  // Log activity
  await logActivity(supabase, {
    userId: user.id,
    actorId: user.id,
    category: "security",
    action: "mfa_disabled",
    description: "Two-factor authentication disabled",
    targetType: "mfa",
  });

  revalidatePath("/settings", "layout");

  return { success: true };
}

// ---------------------------------------------------------------------------
// verifyMfaChallenge — verify TOTP during sign-in
// ---------------------------------------------------------------------------

export async function verifyMfaChallenge(factorId: string, code: string) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Not authenticated" };
  }

  const { data: challengeData, error: challengeError } =
    await supabase.auth.mfa.challenge({ factorId });

  if (challengeError) {
    return { error: challengeError.message };
  }

  const { error: verifyError } = await supabase.auth.mfa.verify({
    factorId,
    challengeId: challengeData.id,
    code,
  });

  if (verifyError) {
    return { error: verifyError.message };
  }

  // Log activity
  await logActivity(supabase, {
    userId: user.id,
    actorId: user.id,
    category: "security",
    action: "mfa_verified",
    description: "Two-factor authentication verified at sign-in",
    targetType: "mfa",
  });

  revalidatePath("/", "layout");

  return { success: true };
}

// ---------------------------------------------------------------------------
// verifyRecoveryCode — check recovery code against bcrypt hashes, mark used
// ---------------------------------------------------------------------------

export async function verifyRecoveryCode(code: string) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Not authenticated" };
  }

  // Fetch all unused recovery codes for this user
  const { data: codes, error: fetchError } = await supabase
    .from("mfa_recovery_codes")
    .select("id, code_hash")
    .eq("user_id", user.id)
    .is("used_at", null);

  if (fetchError) {
    return { error: "Failed to verify recovery code" };
  }

  if (!codes || codes.length === 0) {
    return { error: "No recovery codes available" };
  }

  // Check each hash to find a match
  let matchedId: string | null = null;

  for (const entry of codes) {
    const isMatch = await bcrypt.compare(code, entry.code_hash);
    if (isMatch) {
      matchedId = entry.id;
      break;
    }
  }

  if (!matchedId) {
    return { error: "Invalid recovery code" };
  }

  // Mark the code as used
  const { error: updateError } = await supabase
    .from("mfa_recovery_codes")
    .update({ used_at: new Date().toISOString() })
    .eq("id", matchedId);

  if (updateError) {
    return { error: "Failed to mark recovery code as used" };
  }

  // Count remaining unused codes
  const { count } = await supabase
    .from("mfa_recovery_codes")
    .select("*", { count: "exact", head: true })
    .eq("user_id", user.id)
    .is("used_at", null);

  // Log activity
  await logActivity(supabase, {
    userId: user.id,
    actorId: user.id,
    category: "security",
    action: "recovery_code_used",
    description: "Recovery code used for two-factor authentication",
    targetType: "mfa",
    metadata: { remaining_codes: count ?? 0 },
  });

  revalidatePath("/", "layout");

  return { success: true, remainingCodes: count ?? 0 };
}

// ---------------------------------------------------------------------------
// regenerateRecoveryCodes — verify TOTP, delete old codes, generate new ones
// ---------------------------------------------------------------------------

export async function regenerateRecoveryCodes(
  factorId: string,
  code: string
) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Not authenticated" };
  }

  // Verify the TOTP code before regenerating
  const { data: challengeData, error: challengeError } =
    await supabase.auth.mfa.challenge({ factorId });

  if (challengeError) {
    return { error: challengeError.message };
  }

  const { error: verifyError } = await supabase.auth.mfa.verify({
    factorId,
    challengeId: challengeData.id,
    code,
  });

  if (verifyError) {
    return { error: verifyError.message };
  }

  // Delete all existing recovery codes
  const { error: deleteError } = await supabase
    .from("mfa_recovery_codes")
    .delete()
    .eq("user_id", user.id);

  if (deleteError) {
    return { error: "Failed to delete existing recovery codes" };
  }

  // Generate new recovery codes
  let recoveryCodes: string[];
  try {
    recoveryCodes = await generateRecoveryCodes(supabase, user.id);
  } catch (err) {
    return { error: (err as Error).message };
  }

  // Log activity
  await logActivity(supabase, {
    userId: user.id,
    actorId: user.id,
    category: "security",
    action: "recovery_codes_regenerated",
    description: "Recovery codes regenerated for two-factor authentication",
    targetType: "mfa",
  });

  revalidatePath("/settings", "layout");

  return { success: true, recoveryCodes };
}

// ---------------------------------------------------------------------------
// getRecoveryCodeCount — count unused recovery codes
// ---------------------------------------------------------------------------

export async function getRecoveryCodeCount() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Not authenticated" };
  }

  const { count, error } = await supabase
    .from("mfa_recovery_codes")
    .select("*", { count: "exact", head: true })
    .eq("user_id", user.id)
    .is("used_at", null);

  if (error) {
    return { error: "Failed to get recovery code count" };
  }

  return { success: true, count: count ?? 0 };
}

// ---------------------------------------------------------------------------
// getAssuranceLevel — get current AAL level
// ---------------------------------------------------------------------------

export async function getAssuranceLevel() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Not authenticated" };
  }

  const { data, error } =
    await supabase.auth.mfa.getAuthenticatorAssuranceLevel();

  if (error) {
    return { error: error.message };
  }

  return {
    success: true,
    currentLevel: data.currentLevel,
    nextLevel: data.nextLevel,
    currentAuthenticationMethods: data.currentAuthenticationMethods,
  };
}
