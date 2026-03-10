import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { getOnboardingStatus } from "@/features/onboarding/actions";
import { OnboardingDialog } from "@/features/onboarding/onboarding-dialog";

export default async function DashboardPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/auth");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("first_name, last_name")
    .eq("id", user.id)
    .single();

  const displayName = profile?.first_name
    ? `${profile.first_name} ${profile.last_name ?? ""}`.trim()
    : user.email;

  const onboarding = await getOnboardingStatus();

  return (
    <div>
      <div className="hidden md:block">
        <h1 className="text-3xl font-bold">Welcome, {displayName}</h1>
        <p className="mt-2 text-muted-foreground">
          This is your dashboard. Start building something great.
        </p>
      </div>
      {onboarding.show && <OnboardingDialog items={onboarding.items} />}
    </div>
  );
}
