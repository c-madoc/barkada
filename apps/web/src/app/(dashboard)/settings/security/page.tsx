import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { PasswordForm } from "@/features/settings/components/password-form";
import { EmailCard } from "@/features/settings/components/email-card";
import { MfaSetupCard } from "@/features/mfa/components/mfa-setup-card";
import { SessionsCard } from "@/features/settings/components/sessions-card";
import { getMfaFactors, getRecoveryCodeCount } from "@/features/mfa/actions";

export default async function SettingsSecurityPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/auth");

  const [factorsResult, countResult] = await Promise.all([
    getMfaFactors(),
    getRecoveryCodeCount(),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight">Security</h2>
        <p className="text-sm text-muted-foreground">
          Manage your password, email, and account security settings.
        </p>
      </div>
      <PasswordForm />
      <EmailCard email={user.email ?? ""} />
      <MfaSetupCard
        initialFactors={factorsResult.factors ?? []}
        initialRecoveryCount={countResult.count ?? 0}
      />
      <SessionsCard />
    </div>
  );
}
