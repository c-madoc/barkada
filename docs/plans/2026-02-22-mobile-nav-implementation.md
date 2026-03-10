# Mobile Nav Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Replace the buggy desktop sidebar UI on mobile with a clean, flat mobile nav component.

**Architecture:** `AppSidebar` checks `isMobile` from `useSidebar()` and renders `<MobileNav>` inside the `<Sidebar>` wrapper on mobile, or the existing desktop content on desktop. The ShadCN `Sidebar` component still handles the Sheet drawer — `MobileNav` just replaces the children. Nav items and `UserInfo` type are exported from `app-sidebar.tsx` so both components share them.

**Tech Stack:** React, ShadCN UI (Sidebar, Sheet, Avatar, Separator), next-themes, Tailwind CSS v4, lucide-react

---

### Task 1: Create MobileNav component

**Files:**
- Create: `src/components/mobile-nav.tsx`

**Step 1: Create the MobileNav component**

Create `src/components/mobile-nav.tsx` with this content:

```tsx
"use client";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Separator } from "@/components/ui/separator";
import { useSidebar } from "@/components/ui/sidebar";
import {
  LayoutDashboard,
  Settings,
  LogOut,
  Sun,
  Moon,
  Monitor,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import { signOut } from "@/features/auth/actions";

const navItems = [
  { title: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { title: "Settings", href: "/settings", icon: Settings },
];

interface UserInfo {
  email: string;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
}

export function MobileNav({ user }: { user: UserInfo }) {
  const { setOpenMobile } = useSidebar();
  const { theme, setTheme } = useTheme();
  const pathname = usePathname();

  const fullName =
    [user.firstName, user.lastName].filter(Boolean).join(" ") || "User";
  const initials =
    [user.firstName, user.lastName]
      .filter(Boolean)
      .map((n) => n[0])
      .join("")
      .toUpperCase() || "U";

  return (
    <div className="flex h-full flex-col">
      {/* User info header */}
      <div className="flex items-center gap-3 p-4">
        <Avatar className="h-10 w-10">
          {user.avatarUrl && (
            <AvatarImage src={user.avatarUrl} alt={fullName} />
          )}
          <AvatarFallback>{initials}</AvatarFallback>
        </Avatar>
        <div className="flex flex-col">
          <span className="text-sm font-medium">{fullName}</span>
          <span className="text-xs text-muted-foreground">{user.email}</span>
        </div>
      </div>

      <Separator />

      {/* Navigation */}
      <nav className="flex-1 p-2">
        <ul className="space-y-1">
          {navItems.map((item) => {
            const isActive = pathname === item.href;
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

      {/* Theme toggle */}
      <Separator />
      <div className="flex items-center justify-between p-4">
        <span className="text-sm text-muted-foreground">Theme</span>
        <div className="flex items-center rounded-md border p-0.5">
          {[
            { value: "light" as const, icon: Sun, label: "Light" },
            { value: "dark" as const, icon: Moon, label: "Dark" },
            { value: "system" as const, icon: Monitor, label: "System" },
          ].map(({ value, icon: Icon, label }) => (
            <button
              key={value}
              onClick={() => setTheme(value)}
              className={`flex h-8 w-8 items-center justify-center rounded-sm transition-colors ${
                theme === value
                  ? "bg-accent text-accent-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
              aria-label={`${label} theme`}
            >
              <Icon className="size-4" />
            </button>
          ))}
        </div>
      </div>

      {/* Sign out */}
      <Separator />
      <div className="p-2">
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
```

**Step 2: Commit**

```bash
git add src/components/mobile-nav.tsx
git commit -m "feat: create MobileNav component for mobile sidebar"
```

---

### Task 2: Integrate MobileNav into AppSidebar

**Files:**
- Modify: `src/components/app-sidebar.tsx`

**Step 1: Add isMobile detection and conditional rendering**

In `src/components/app-sidebar.tsx`, make these changes:

1. Add `MobileNav` import at the top:

```tsx
import { MobileNav } from "@/components/mobile-nav";
```

2. In the `AppSidebar` function, destructure `isMobile` from `useSidebar()`. Change line 59 from:

```tsx
const { state, toggleSidebar } = useSidebar();
```

To:

```tsx
const { state, toggleSidebar, isMobile } = useSidebar();
```

3. Wrap the `<Sidebar>` children in a conditional. Replace the entire return statement (lines 72-197) with:

```tsx
  return (
    <Sidebar collapsible="icon">
      {isMobile ? (
        <MobileNav user={user} />
      ) : (
        <>
          {/* Header: branding */}
          <SidebarHeader className="border-b px-2 py-3">
            <div className="flex items-center overflow-hidden">
              <div className="flex w-10 shrink-0 items-center justify-center">
                <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary text-primary-foreground text-sm font-bold">
                  P
                </div>
              </div>
              <span className="ml-2 text-lg font-bold truncate">Procraft</span>
            </div>
          </SidebarHeader>

          {/* Navigation */}
          <SidebarContent>
            <SidebarMenu className="px-2 py-2">
              {navItems.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton asChild tooltip={item.title} className="px-0">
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

          {/* Footer: user menu */}
          <SidebarFooter className="px-2 py-2">
            <SidebarMenu>
              <SidebarMenuItem>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <SidebarMenuButton
                      size="lg"
                      className="px-0 data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
                    >
                      <div className="flex w-10 shrink-0 items-center justify-center">
                        <Avatar className="h-8 w-8">
                          {user.avatarUrl && (
                            <AvatarImage src={user.avatarUrl} alt={fullName} />
                          )}
                          <AvatarFallback className="text-xs">
                            {initials}
                          </AvatarFallback>
                        </Avatar>
                      </div>
                      <span className="truncate font-medium">{fullName}</span>
                      <ChevronsUpDown className="ml-auto size-4 shrink-0 mr-1" />
                    </SidebarMenuButton>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent
                    className="w-56"
                    side="right"
                    align="end"
                    sideOffset={4}
                  >
                    <DropdownMenuLabel>
                      <div className="flex flex-col">
                        <span className="text-sm font-medium">{fullName}</span>
                        <span className="text-xs text-muted-foreground">
                          {user.email}
                        </span>
                      </div>
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem asChild>
                      <Link href="/settings">
                        <Settings className="mr-2 h-4 w-4" />
                        Settings
                      </Link>
                    </DropdownMenuItem>
                    <div className="flex items-center gap-2 px-2 py-1.5">
                      <Palette className="mr-2 h-4 w-4 shrink-0 text-muted-foreground" />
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
                    <DropdownMenuItem onClick={() => signOut()}>
                      <LogOut className="mr-2 h-4 w-4" />
                      Sign out
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </SidebarMenuItem>
            </SidebarMenu>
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
        </>
      )}
    </Sidebar>
  );
```

**Step 2: Test on mobile viewport**

Open browser DevTools → responsive mode → 375px width → navigate to `/dashboard`.
- Tap hamburger in header → drawer slides in
- Should see: avatar + name at top, flat nav list, theme toggle, sign out button
- Tap "Dashboard" → drawer closes, navigates
- No DropdownMenu anywhere on mobile

At 768px+:
- Sidebar renders as before — desktop UI with collapse toggle and dropdown menu

**Step 3: Commit**

```bash
git add src/components/app-sidebar.tsx
git commit -m "feat: use MobileNav for mobile sidebar, keep desktop UI on larger screens"
```

---

### Task 3: Clean up unused imports from AppSidebar

**Files:**
- Modify: `src/components/app-sidebar.tsx`

**Step 1: Verify no unused imports**

After the conditional rendering change, all existing imports in `app-sidebar.tsx` are still used by the desktop branch. No cleanup needed — skip this task if imports are all used. If the linter flags any unused imports, remove them.

**Step 2: Verify build**

Run: `npm run build`
Expected: Compiles without errors or warnings.

**Step 3: Commit (only if changes were needed)**

```bash
git add src/components/app-sidebar.tsx
git commit -m "refactor: remove unused imports from app-sidebar"
```
