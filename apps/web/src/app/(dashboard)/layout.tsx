import { SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/app-sidebar";
import { MobileHeader } from "@/components/mobile-header";
import { SuspensionGuard } from "@/components/suspension-guard";
import { ViewAsToggle } from "@/components/view-as-toggle";
import { createClient } from "@/lib/supabase/server";
import { getViewAsRole } from "@/features/auth/view-as";
import { hasUnreadUpdates } from "@/features/changelog/queries";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: profile } = await supabase
    .from("profiles")
    .select("first_name, last_name, avatar_url, role")
    .eq("id", user?.id ?? "")
    .single();

  const userInfo = {
    id: user?.id ?? "",
    email: user?.email ?? "",
    firstName: profile?.first_name ?? "",
    lastName: profile?.last_name ?? "",
    avatarUrl: profile?.avatar_url ?? null,
    role: (profile?.role as string) ?? "user",
  };

  const [viewAsRole, hasUnread, feedbackSetting] = await Promise.all([
    getViewAsRole(),
    hasUnreadUpdates(user?.id ?? ""),
    supabase
      .from("app_settings")
      .select("value")
      .eq("key", "feedback_enabled")
      .single(),
  ]);

  const feedbackEnabled = feedbackSetting.data?.value !== false;

  return (
    <SidebarProvider>
      <SuspensionGuard userId={user?.id ?? ""} />
      <AppSidebar user={userInfo} viewAsRole={viewAsRole} hasUnread={hasUnread} feedbackEnabled={feedbackEnabled} />
      <main className="flex-1">
        <MobileHeader userId={user?.id ?? ""} />
        <div className="p-4 md:p-6">{children}</div>
      </main>
      <ViewAsToggle userId={userInfo.id} userRole={userInfo.role} viewAsRole={viewAsRole} />
    </SidebarProvider>
  );
}
