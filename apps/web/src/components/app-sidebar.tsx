"use client";

import { useState, useEffect } from "react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { MobileNavDrawer } from "@/components/mobile-nav-drawer";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  ChevronsLeft,
  ChevronsRight,
  Settings,
  LogOut,
  Sun,
  Moon,
  Monitor,
  Palette,
  Shield,
  ChevronDown,
  Megaphone,
  LifeBuoy,
} from "lucide-react";
import { adminNavItems } from "@/lib/nav";
import { isAdmin } from "@/features/auth/role-utils";
import { usePathname } from "next/navigation";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import Link from "next/link";
import { useTheme } from "next-themes";
import { signOut } from "@/features/auth/actions";
import { MobileNav } from "@/components/mobile-nav";
import { navItems } from "@/lib/nav";
import { APP_NAME } from "@/lib/config";
import { NotificationBell } from "@/components/notification-bell";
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

export function AppSidebar({
  user,
  viewAsRole,
  hasUnread: hasUnreadInitial,
  feedbackEnabled = true,
}: {
  user: UserInfo;
  viewAsRole: string | null;
  hasUnread: boolean;
  feedbackEnabled?: boolean;
}) {
  const { state, toggleSidebar, isMobile, openMobile, setOpenMobile } =
    useSidebar();
  const { theme, setTheme } = useTheme();
  const isCollapsed = state === "collapsed";
  const pathname = usePathname();

  // Real-time profile — merges server props with live Realtime updates
  const profile = useProfile(user.id, {
    firstName: user.firstName,
    lastName: user.lastName,
    avatarUrl: user.avatarUrl,
    role: user.role,
  });
  const liveUser = profile.loaded
    ? { ...user, firstName: profile.firstName, lastName: profile.lastName, avatarUrl: profile.avatarUrl, role: profile.role }
    : user;

  // Real-time changelog unread — shares subscription across sidebar + mobile-nav
  const { hasUnread: liveHasUnread } = useChangelogUnread(hasUnreadInitial);

  const effectiveIsAdmin = isAdmin(liveUser.role) && viewAsRole !== "user";

  const [userMenuOpen, setUserMenuOpen] = useState(false);

  // Auto-close user accordion on navigation
  useEffect(() => {
    setUserMenuOpen(false);
  }, [pathname]);

  const fullName =
    [liveUser.firstName, liveUser.lastName].filter(Boolean).join(" ") || "User";
  const initials =
    [liveUser.firstName, liveUser.lastName]
      .filter(Boolean)
      .map((n) => n[0])
      .join("")
      .toUpperCase() || "U";

  if (isMobile) {
    return (
      <MobileNavDrawer open={openMobile} onOpenChange={setOpenMobile}>
        <MobileNav user={liveUser} viewAsRole={viewAsRole} hasUnread={liveHasUnread} feedbackEnabled={feedbackEnabled} />
      </MobileNavDrawer>
    );
  }

  return (
    <Sidebar collapsible="icon">
      {/* Header: branding + notification bell */}
      <SidebarHeader className="border-b px-2 py-3">
        <div className="flex items-center overflow-visible group-data-[collapsible=icon]:justify-center">
          {/* Logo: shrinks and fades out when collapsed */}
          <div className="flex w-10 shrink-0 items-center justify-center overflow-hidden transition-[width,opacity] duration-200 ease-linear group-data-[collapsible=icon]:w-0 group-data-[collapsible=icon]:opacity-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground text-sm font-bold">
              {APP_NAME[0]}
            </div>
          </div>
          {/* App name: hidden when collapsed */}
          <span className="ml-2 text-lg font-bold truncate group-data-[collapsible=icon]:hidden">{APP_NAME}</span>
          {/* Bell: right-aligned when expanded, centered when collapsed */}
          <div className="ml-auto shrink-0 group-data-[collapsible=icon]:ml-0">
            <NotificationBell userId={user.id} />
          </div>
        </div>
      </SidebarHeader>

      {/* Navigation */}
      <SidebarContent>
        <SidebarMenu className="px-2 py-2">
          {navItems.map((item) => (
            <SidebarMenuItem key={item.title}>
              <SidebarMenuButton asChild tooltip={item.title} className="px-0" isActive={pathname === item.href || pathname.startsWith(item.href + "/")}>
                <Link href={item.href}>
                  <div className="flex w-10 shrink-0 items-center justify-center">
                    <item.icon className="size-4" />
                  </div>
                  <span>{item.title}</span>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
      </SidebarContent>

      {/* Changelog — above admin section and user footer */}
      <div className="px-2 pb-1">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild tooltip="Updates" className="px-0" isActive={pathname === "/dashboard/updates" || pathname.startsWith("/dashboard/updates/")}>
              <Link href="/dashboard/updates">
                <div className="flex w-10 shrink-0 items-center justify-center">
                  <Megaphone className="size-4" />
                </div>
                <span>Updates</span>
                {liveHasUnread && (
                  <span className="ml-auto mr-2 size-2 rounded-full bg-destructive group-data-[collapsible=icon]:hidden" />
                )}
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </div>

      {/* Support — below Updates */}
      {feedbackEnabled && (
        <div className="px-2 pb-1">
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton asChild tooltip="Support" className="px-0" isActive={pathname === "/dashboard/support" || pathname.startsWith("/dashboard/support/")}>
                <Link href="/dashboard/support">
                  <div className="flex w-10 shrink-0 items-center justify-center">
                    <LifeBuoy className="size-4" />
                  </div>
                  <span>Support</span>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </div>
      )}

      {/* Admin section — bottom of content, above footer */}
      {effectiveIsAdmin && (
        <div className="px-2 pb-2">
          {isCollapsed ? (
            /* Collapsed: dropdown menu pops out to the right */
            <SidebarMenu>
              <SidebarMenuItem>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <SidebarMenuButton tooltip="Admin" className="px-0">
                      <div className="flex w-10 shrink-0 items-center justify-center">
                        <Shield className="size-4" />
                      </div>
                      <span className="font-medium">Admin</span>
                    </SidebarMenuButton>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent side="right" align="start" sideOffset={4}>
                    <DropdownMenuLabel>Admin</DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    <DropdownMenuGroup>
                      {adminNavItems.map((item) => (
                        <DropdownMenuItem key={item.title} asChild>
                          <Link href={item.href}>
                            <item.icon className="size-4" />
                            <span>{item.title}</span>
                          </Link>
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuGroup>
                  </DropdownMenuContent>
                </DropdownMenu>
              </SidebarMenuItem>
            </SidebarMenu>
          ) : (
            /* Expanded: inline collapsible sub-menu */
            <Collapsible defaultOpen={pathname.startsWith("/admin")}>
              <SidebarMenu>
                <SidebarMenuItem>
                  <CollapsibleTrigger asChild>
                    <SidebarMenuButton tooltip="Admin" className="group px-0">
                      <div className="flex w-10 shrink-0 items-center justify-center">
                        <Shield className="size-4" />
                      </div>
                      <span className="font-medium">Admin</span>
                      <ChevronDown className="ml-auto size-4 shrink-0 mr-1 transition-transform duration-200 group-data-[state=open]:rotate-180" />
                    </SidebarMenuButton>
                  </CollapsibleTrigger>
                  <CollapsibleContent className="overflow-hidden data-[state=open]:animate-collapsible-down data-[state=closed]:animate-collapsible-up">
                    <SidebarMenuSub>
                      {adminNavItems.map((item) => (
                        <SidebarMenuSubItem key={item.title}>
                          <SidebarMenuSubButton asChild isActive={pathname === item.href || pathname.startsWith(item.href + "/")}>
                            <Link href={item.href}>
                              <item.icon className="size-4" />
                              <span>{item.title}</span>
                            </Link>
                          </SidebarMenuSubButton>
                        </SidebarMenuSubItem>
                      ))}
                    </SidebarMenuSub>
                  </CollapsibleContent>
                </SidebarMenuItem>
              </SidebarMenu>
            </Collapsible>
          )}
        </div>
      )}

      {/* Footer: user menu */}
      <SidebarFooter className="px-2 py-2">
        {isCollapsed ? (
          /* Collapsed: dropdown menu pops out to the right */
          <SidebarMenu>
            <SidebarMenuItem>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <SidebarMenuButton size="lg" tooltip={fullName} className="px-0">
                    <div className="flex w-10 shrink-0 items-center justify-center">
                      <Avatar className="h-8 w-8">
                        {liveUser.avatarUrl && (
                          <AvatarImage src={liveUser.avatarUrl} alt={fullName} />
                        )}
                        <AvatarFallback className="text-xs">
                          {initials}
                        </AvatarFallback>
                      </Avatar>
                    </div>
                    <span className="truncate font-medium">{fullName}</span>
                  </SidebarMenuButton>
                </DropdownMenuTrigger>
                <DropdownMenuContent side="right" align="end" sideOffset={4} className="w-56">
                  <DropdownMenuLabel>
                    <div className="flex flex-col">
                      <span>{fullName}</span>
                      <span className="text-xs font-normal text-muted-foreground">{user.email}</span>
                    </div>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuGroup>
                    <DropdownMenuItem asChild>
                      <Link href="/settings">
                        <Settings className="size-4" />
                        <span>Settings</span>
                      </Link>
                    </DropdownMenuItem>
                  </DropdownMenuGroup>
                  <DropdownMenuSeparator />
                  <div className="flex items-center gap-2 px-2 py-1.5">
                    <Palette className="size-4 shrink-0 text-muted-foreground" />
                    <span className="text-sm mr-auto">Theme</span>
                    <div className="flex items-center rounded-md border p-0.5">
                      {[
                        { value: "light", icon: Sun },
                        { value: "dark", icon: Moon },
                        { value: "system", icon: Monitor },
                      ].map(({ value, icon: Icon }) => (
                        <button
                          key={value}
                          onClick={() => setTheme(value)}
                          className={`flex h-7 w-7 items-center justify-center rounded-sm transition-colors ${
                            theme === value
                              ? "bg-accent text-accent-foreground"
                              : "text-muted-foreground hover:text-foreground"
                          }`}
                          aria-label={`${value} theme`}
                        >
                          <Icon className="h-3.5 w-3.5" />
                        </button>
                      ))}
                    </div>
                  </div>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    variant="destructive"
                    onClick={() => signOut()}
                  >
                    <LogOut className="size-4" />
                    <span>Sign out</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </SidebarMenuItem>
          </SidebarMenu>
        ) : (
          /* Expanded: inline collapsible sub-menu */
          <Collapsible open={userMenuOpen} onOpenChange={setUserMenuOpen}>
            <SidebarMenu>
              <SidebarMenuItem>
                <CollapsibleTrigger asChild>
                  <SidebarMenuButton
                    size="lg"
                    tooltip={fullName}
                    className="group px-0"
                  >
                    <div className="flex w-10 shrink-0 items-center justify-center">
                      <Avatar className="h-8 w-8">
                        {liveUser.avatarUrl && (
                          <AvatarImage src={liveUser.avatarUrl} alt={fullName} />
                        )}
                        <AvatarFallback className="text-xs">
                          {initials}
                        </AvatarFallback>
                      </Avatar>
                    </div>
                    <span className="truncate font-medium">{fullName}</span>
                    <ChevronDown className="ml-auto size-4 shrink-0 mr-1 transition-transform duration-200 group-data-[state=open]:rotate-180" />
                  </SidebarMenuButton>
                </CollapsibleTrigger>
                <CollapsibleContent className="overflow-hidden data-[state=open]:animate-collapsible-down data-[state=closed]:animate-collapsible-up">
                  <SidebarMenuSub>
                    <SidebarMenuSubItem>
                      <div className="px-2 py-1.5">
                        <span className="text-xs text-muted-foreground">
                          {user.email}
                        </span>
                      </div>
                    </SidebarMenuSubItem>
                    <SidebarMenuSubItem>
                      <SidebarMenuSubButton
                        asChild
                        isActive={pathname.startsWith("/settings")}
                      >
                        <Link href="/settings">
                          <Settings className="size-4" />
                          <span>Settings</span>
                        </Link>
                      </SidebarMenuSubButton>
                    </SidebarMenuSubItem>
                    <SidebarMenuSubItem>
                      <div className="flex items-center gap-2 px-2 py-1.5">
                        <Palette className="size-4 shrink-0 text-muted-foreground" />
                        <span className="text-sm mr-auto">Theme</span>
                        <div className="flex items-center rounded-md border p-0.5">
                          {[
                            { value: "light", icon: Sun },
                            { value: "dark", icon: Moon },
                            { value: "system", icon: Monitor },
                          ].map(({ value, icon: Icon }) => (
                            <button
                              key={value}
                              onClick={() => setTheme(value)}
                              className={`flex h-7 w-7 items-center justify-center rounded-sm transition-colors ${
                                theme === value
                                  ? "bg-accent text-accent-foreground"
                                  : "text-muted-foreground hover:text-foreground"
                              }`}
                              aria-label={`${value} theme`}
                            >
                              <Icon className="h-3.5 w-3.5" />
                            </button>
                          ))}
                        </div>
                      </div>
                    </SidebarMenuSubItem>
                    <SidebarMenuSubItem>
                      <SidebarMenuSubButton
                        onClick={() => signOut()}
                        className="text-destructive hover:text-destructive cursor-pointer"
                      >
                        <LogOut className="size-4" />
                        <span>Sign out</span>
                      </SidebarMenuSubButton>
                    </SidebarMenuSubItem>
                  </SidebarMenuSub>
                </CollapsibleContent>
              </SidebarMenuItem>
            </SidebarMenu>
          </Collapsible>
        )}
      </SidebarFooter>

      {/* Floating collapse toggle on sidebar edge */}
      <button
        onClick={toggleSidebar}
        className="absolute -right-3 top-1/2 z-20 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full border bg-background text-muted-foreground shadow-sm hover:text-foreground transition-colors"
        aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
      >
        {isCollapsed ? (
          <ChevronsRight className="h-3 w-3" />
        ) : (
          <ChevronsLeft className="h-3 w-3" />
        )}
      </button>
    </Sidebar>
  );
}
