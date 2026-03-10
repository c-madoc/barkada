import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { InvitesPageClient } from "@/features/invites/components/invites-page-client";

export default async function SettingsInvitesPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: setting } = await supabase
    .from("app_settings")
    .select("value")
    .eq("key", "invites_enabled")
    .single();

  if (setting?.value === false) redirect("/settings");

  return <InvitesPageClient userId={user.id} />;
}
