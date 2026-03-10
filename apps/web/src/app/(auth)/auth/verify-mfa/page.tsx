import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { MfaChallengeForm } from "@/features/mfa/components/mfa-challenge-form";

export default async function VerifyMfaPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/auth");
  }

  // Check if user already has the required assurance level
  const { data: aal } =
    await supabase.auth.mfa.getAuthenticatorAssuranceLevel();

  if (aal && aal.currentLevel === aal.nextLevel) {
    redirect("/dashboard");
  }

  // Find the user's verified TOTP factor
  const { data: factors } = await supabase.auth.mfa.listFactors();
  const totpFactor = factors?.totp?.find((f) => f.status === "verified");

  if (!totpFactor) {
    redirect("/dashboard");
  }

  return <MfaChallengeForm factorId={totpFactor.id} />;
}
