import { AdminSettingsNav } from "@/features/admin/components/admin-settings-nav";

export default function AdminSettingsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-8">
      <div className="hidden md:block">
        <h1 className="text-3xl font-bold tracking-tight">App Settings</h1>
        <p className="text-muted-foreground">
          Configure application-wide settings.
        </p>
      </div>
      <div className="flex flex-col gap-4 md:flex-row md:gap-8">
        <aside className="md:w-48 lg:w-56 shrink-0">
          <AdminSettingsNav />
        </aside>
        <div className="flex-1 min-w-0">{children}</div>
      </div>
    </div>
  );
}
