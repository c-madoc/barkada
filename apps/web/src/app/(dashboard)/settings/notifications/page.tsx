import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { NotificationForm } from "@/features/settings/components/notification-form";

export default async function SettingsNotificationsPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/auth");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("notification_preferences")
    .eq("id", user.id)
    .single();

  const defaults = {
    product_updates: true,
    marketing: true,
    security_alerts: true,
  };

  const preferences = profile?.notification_preferences
    ? { ...defaults, ...profile.notification_preferences }
    : defaults;

  return <NotificationForm preferences={preferences} />;
}
