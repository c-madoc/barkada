import { AuthPanel } from "@/features/auth/components/auth-panel";
import { createClient } from "@/lib/supabase/server";

export default async function AuthPage({
  searchParams,
}: {
  searchParams: Promise<{
    message?: string;
    mode?: string;
    invite?: string;
    email?: string;
    first_name?: string;
    last_name?: string;
    waitlist_token?: string;
  }>;
}) {
  const { message, mode, invite, email, first_name, last_name, waitlist_token } =
    await searchParams;

  const supabase = await createClient();

  // Check if signups are allowed (anon-readable via RLS policy)
  const { data: setting } = await supabase
    .from("app_settings")
    .select("value")
    .eq("key", "allow_signups")
    .single();

  const signupsEnabled = setting?.value === true;

  // Validate waitlist token if present
  let waitlistEntry: {
    email: string;
    first_name: string;
    last_name: string;
  } | null = null;

  if (waitlist_token) {
    const { data: entry } = await supabase
      .from("waitlist")
      .select("email, first_name, last_name")
      .eq("token", waitlist_token)
      .eq("status", "approved")
      .single();

    if (entry) {
      waitlistEntry = entry;
    }
  }

  return (
    <AuthPanel
      message={message}
      mode={mode}
      inviteToken={invite}
      inviteEmail={email}
      inviteFirstName={first_name}
      inviteLastName={last_name}
      signupsEnabled={signupsEnabled}
      waitlistToken={waitlist_token}
      waitlistEntry={waitlistEntry}
    />
  );
}
