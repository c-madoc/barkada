"use client";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Separator } from "@/components/ui/separator";
import { useSidebar } from "@/components/ui/sidebar";
import { HamburgerButton } from "@/components/hamburger-button";
import { LogOut, Sun, Moon, Monitor, Settings, Shield, Megaphone, LifeBuoy } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import { signOut } from "@/features/auth/actions";
import { navItems, adminNavItems } from "@/lib/nav";
import { isAdmin } from "@/features/auth/role-utils";
import { useProfile } from "@/hooks/use-profile";
import { useChangelogUnread } from "@/features/changelog/use-changelog-unread";

interface UserInfo {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
  role: string;
}

export function MobileNav({
  user,
  viewAsRole,
  hasUnread: hasUnreadInitial,
  feedbackEnabled = true,
}: {
  user: UserInfo;
  viewAsRole: string | null;
  hasUnread?: boolean;
  feedbackEnabled?: boolean;
}) {
  const { setOpenMobile } = useSidebar();
  const { theme, setTheme } = useTheme();
  const pathname = usePathname();

  // Real-time profile — shares subscription with AppSidebar via singleton store
  const profile = useProfile(user.id);
  const liveUser = profile.loaded
    ? { ...user, firstName: profile.firstName, lastName: profile.lastName, avatarUrl: profile.avatarUrl, role: profile.role }
    : user;

  const fullName =
    [liveUser.firstName, liveUser.lastName].filter(Boolean).join(" ") || "User";
  const initials =
    [liveUser.firstName, liveUser.lastName]
      .filter(Boolean)
      .map((n) => n[0])
      .join("")
      .toUpperCase() || "U";

  // Real-time changelog unread — shares subscription with AppSidebar via singleton store
  const { hasUnread: liveHasUnread } = useChangelogUnread(hasUnreadInitial);

  const effectiveIsAdmin = isAdmin(liveUser.role) && viewAsRole !== "user";

  return (
    <div className="flex h-full flex-col">
      {/* Header bar: user info + animated close button */}
      <div className="flex h-14 shrink-0 items-center gap-3 border-b px-4">
        <Avatar className="h-8 w-8">
          {liveUser.avatarUrl && (
            <AvatarImage src={liveUser.avatarUrl} alt={fullName} />
          )}
          <AvatarFallback className="text-xs">{initials}</AvatarFallback>
        </Avatar>
        <div className="flex min-w-0 flex-col">
          <span className="text-sm font-medium leading-tight truncate">{fullName}</span>
          <span className="text-xs text-muted-foreground leading-tight truncate">{user.email}</span>
        </div>
        <div className="ml-auto">
          <HamburgerButton
            isOpen={true}
            onClick={() => setOpenMobile(false)}
          />
        </div>
      </div>

      <Separator />

      {/* Navigation + Admin (scrollable together) */}
      <div className="min-h-0 flex-1 overflow-y-auto">
        <nav className="p-2">
          <ul className="space-y-1">
            {navItems.map((item) => {
              const isActive = pathname === item.href || pathname.startsWith(item.href + "/");
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={() => setOpenMobile(false)}
                    className={`flex h-12 items-center gap-3 rounded-md px-3 text-base transition-colors ${
                      isActive
                        ? "bg-accent text-accent-foreground font-medium"
                        : "text-foreground hover:bg-accent hover:text-accent-foreground"
                    }`}
                  >
                    <item.icon className="size-5" />
                    <span>{item.title}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        {/* Admin section */}
        {effectiveIsAdmin && (
          <>
            <Separator className="mx-2" />
            <div className="p-2">
              <div className="flex items-center gap-2 px-3 py-2">
                <Shield className="size-4 text-muted-foreground" />
                <span className="text-sm font-medium text-muted-foreground">Admin</span>
              </div>
              <ul className="space-y-1">
                {adminNavItems.map((item) => {
                  const isActive = pathname.startsWith(item.href);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={() => setOpenMobile(false)}
                        className={`flex h-12 items-center gap-3 rounded-md px-3 text-base transition-colors ${
                          isActive
                            ? "bg-accent text-accent-foreground font-medium"
                            : "text-foreground hover:bg-accent hover:text-accent-foreground"
                        }`}
                      >
                        <item.icon className="size-5" />
                        <span>{item.title}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          </>
        )}
      </div>

      {/* Theme toggle */}
      <Separator />
      <div className="space-y-2 p-4">
        <span className="text-sm text-muted-foreground">Theme</span>
        <div className="flex items-center gap-1 rounded-md border p-1">
          {[
            { value: "light" as const, icon: Sun, label: "Light" },
            { value: "dark" as const, icon: Moon, label: "Dark" },
            { value: "system" as const, icon: Monitor, label: "System" },
          ].map(({ value, icon: Icon, label }) => (
            <button
              key={value}
              onClick={() => setTheme(value)}
              className={`flex h-10 flex-1 items-center justify-center gap-2 rounded-sm transition-colors ${
                theme === value
                  ? "bg-accent text-accent-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
              aria-label={`${label} theme`}
            >
              <Icon className="size-4" />
              <span className="text-sm">{label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Changelog, Settings & Sign out */}
      <Separator />
      <div className="p-2">
        <Link
          href="/dashboard/updates"
          onClick={() => setOpenMobile(false)}
          className={`flex h-12 items-center gap-3 rounded-md px-3 text-base transition-colors ${
            pathname === "/dashboard/updates" || pathname.startsWith("/dashboard/updates/")
              ? "bg-accent text-accent-foreground font-medium"
              : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
          }`}
        >
          <Megaphone className="size-5" />
          <span>Updates</span>
          {liveHasUnread && (
            <span className="ml-auto mr-2 size-2 rounded-full bg-destructive" />
          )}
        </Link>
        {feedbackEnabled && (
          <Link
            href="/dashboard/support"
            onClick={() => setOpenMobile(false)}
            className={`flex h-12 items-center gap-3 rounded-md px-3 text-base transition-colors ${
              pathname === "/dashboard/support" || pathname.startsWith("/dashboard/support/")
                ? "bg-accent text-accent-foreground font-medium"
                : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
            }`}
          >
            <LifeBuoy className="size-5" />
            <span>Support</span>
          </Link>
        )}
        <Link
          href="/settings"
          onClick={() => setOpenMobile(false)}
          className={`flex h-12 items-center gap-3 rounded-md px-3 text-base transition-colors ${
            pathname.startsWith("/settings")
              ? "bg-accent text-accent-foreground font-medium"
              : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
          }`}
        >
          <Settings className="size-5" />
          <span>Settings</span>
        </Link>
        <button
          onClick={() => signOut()}
          className="flex h-12 w-full items-center gap-3 rounded-md px-3 text-base text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
        >
          <LogOut className="size-5" />
          <span>Sign out</span>
        </button>
      </div>
    </div>
  );
}
