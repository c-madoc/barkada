import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { VerifyEmailCard } from "@/features/auth/components/verify-email-card";

export default async function VerifyEmailPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // If not logged in, go to auth
  if (!user) {
    redirect("/auth");
  }

  // If already verified, go to dashboard
  if (user.email_confirmed_at) {
    redirect("/dashboard");
  }

  return <VerifyEmailCard />;
}
