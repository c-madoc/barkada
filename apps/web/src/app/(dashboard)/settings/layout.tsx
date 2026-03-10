import { SettingsNav } from "@/features/settings/components/settings-nav";
import { createClient } from "@/lib/supabase/server";

export default async function SettingsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("app_settings")
    .select("key, value")
    .in("key", ["invites_enabled"]);

  const settings = Object.fromEntries(
    (data ?? []).map((row) => [row.key, row.value])
  );
  const invitesEnabled = settings.invites_enabled ?? true;

  return (
    <div className="space-y-8">
      <div className="hidden md:block">
        <h1 className="text-3xl font-bold tracking-tight">Settings</h1>
        <p className="text-muted-foreground">
          Manage your account and preferences.
        </p>
      </div>
      <div className="flex flex-col gap-4 md:flex-row md:gap-8">
        <aside className="md:w-48 lg:w-56 shrink-0">
          <SettingsNav invitesEnabled={invitesEnabled} />
        </aside>
        <div className="flex-1 min-w-0">{children}</div>
      </div>
    </div>
  );
}
