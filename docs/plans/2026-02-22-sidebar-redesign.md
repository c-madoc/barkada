# Sidebar Redesign Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Redesign the dashboard sidebar to use icon-collapse mode, move the toggle inside the sidebar, replace the sign-out button with a user menu popover, add theme switching, and remove the top header bar.

**Architecture:** Refactor within existing ShadCN sidebar primitives. Switch from `offcanvas` to `collapsible="icon"` mode. Fetch user profile server-side in the dashboard layout and pass down. Use `next-themes` for theme management.

**Tech Stack:** Next.js 16, ShadCN UI (sidebar, dropdown-menu, avatar), next-themes, Supabase (server client for profile fetching)

---

### Task 1: Install next-themes

**Files:**
- Modify: `package.json`

**Step 1: Install the package**

Run: `npm install next-themes`

**Step 2: Verify installation**

Run: `npm ls next-themes`
Expected: Shows `next-themes@x.x.x`

**Step 3: Commit**

```bash
git add package.json package-lock.json
git commit -m "feat: install next-themes for theme switching"
```

---

### Task 2: Add ThemeProvider to root layout

**Files:**
- Modify: `src/app/layout.tsx` (lines 27-35)

**Step 1: Add ThemeProvider import and wrap children**

Replace the current `RootLayout` return in `src/app/layout.tsx` (lines 27-35):

```tsx
// Before:
return (
  <html lang="en" suppressHydrationWarning>
    <body
      className={`${geistSans.variable} ${geistMono.variable} antialiased`}
    >
      <TooltipProvider>{children}</TooltipProvider>
    </body>
  </html>
);

// After:
import { ThemeProvider } from "next-themes";

return (
  <html lang="en" suppressHydrationWarning>
    <body
      className={`${geistSans.variable} ${geistMono.variable} antialiased`}
    >
      <ThemeProvider
        attribute="class"
        defaultTheme="system"
        enableSystem
        disableTransitionOnChange
      >
        <TooltipProvider>{children}</TooltipProvider>
      </ThemeProvider>
    </body>
  </html>
);
```

Note: `suppressHydrationWarning` is already on `<html>` which is required by next-themes. `attribute="class"` toggles the `.dark` class which our `globals.css` already targets.

**Step 2: Verify the dev server starts without errors**

Run: `npm run dev` (check for build/hydration errors in browser console)

**Step 3: Commit**

```bash
git add src/app/layout.tsx
git commit -m "feat: add ThemeProvider to root layout"
```

---

### Task 3: Update dashboard layout — remove header, fetch profile

**Files:**
- Modify: `src/app/(dashboard)/layout.tsx` (full rewrite, currently 20 lines)

**Step 1: Rewrite the dashboard layout**

Replace the entire contents of `src/app/(dashboard)/layout.tsx`:

```tsx
import { SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/app-sidebar";
import { createClient } from "@/lib/supabase/server";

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
    .select("first_name, last_name, avatar_url")
    .eq("id", user?.id ?? "")
    .single();

  const userInfo = {
    email: user?.email ?? "",
    firstName: profile?.first_name ?? "",
    lastName: profile?.last_name ?? "",
    avatarUrl: profile?.avatar_url ?? null,
  };

  return (
    <SidebarProvider>
      <AppSidebar user={userInfo} />
      <main className="flex-1">
        <div className="p-6">{children}</div>
      </main>
    </SidebarProvider>
  );
}
```

Key changes:
- Function is now `async` (server component fetching data)
- Removed the entire `<header>` element (top bar with SidebarTrigger)
- Removed `SidebarTrigger` import
- Added Supabase profile fetching using `getUser()` (per CLAUDE.md: never use `getSession()`)
- Passes `user` prop to `AppSidebar`

**Step 2: This will have a type error until Task 4 updates AppSidebar — that's expected. Commit anyway.**

```bash
git add src/app/(dashboard)/layout.tsx
git commit -m "feat: remove top header bar, fetch user profile in dashboard layout"
```

---

### Task 4: Rewrite AppSidebar with new structure

**Files:**
- Modify: `src/components/app-sidebar.tsx` (full rewrite, currently 68 lines)

This is the main task. The new sidebar has:
1. Header with branding (icon + text, collapsible)
2. Nav items without group label
3. Collapse toggle button in footer
4. User menu button with dropdown

**Step 1: Write the new AppSidebar**

Replace the entire contents of `src/components/app-sidebar.tsx`:

```tsx
"use client";

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuPortal,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  LayoutDashboard,
  ChevronsLeft,
  ChevronsRight,
  Settings,
  LogOut,
  Sun,
  ChevronsUpDown,
} from "lucide-react";
import Link from "next/link";
import { useTheme } from "next-themes";
import { signOut } from "@/features/auth/actions";

const navItems = [
  {
    title: "Dashboard",
    href: "/dashboard",
    icon: LayoutDashboard,
  },
];

interface UserInfo {
  email: string;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
}

export function AppSidebar({ user }: { user: UserInfo }) {
  const { state, toggleSidebar } = useSidebar();
  const { theme, setTheme } = useTheme();
  const isCollapsed = state === "collapsed";

  const fullName = [user.firstName, user.lastName].filter(Boolean).join(" ") || "User";
  const initials = [user.firstName, user.lastName]
    .filter(Boolean)
    .map((n) => n[0])
    .join("")
    .toUpperCase() || "U";

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="border-b p-4">
        <div className="flex items-center gap-2">
          <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground text-xs font-bold">
            P
          </div>
          <span className="text-lg font-bold group-data-[collapsible=icon]:hidden">
            Procraft
          </span>
        </div>
      </SidebarHeader>

      <SidebarContent>
        <SidebarMenu className="px-2 py-2">
          {navItems.map((item) => (
            <SidebarMenuItem key={item.title}>
              <SidebarMenuButton asChild tooltip={item.title}>
                <Link href={item.href}>
                  <item.icon />
                  <span>{item.title}</span>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu>
          {/* Collapse/expand toggle */}
          <SidebarMenuItem>
            <SidebarMenuButton
              onClick={toggleSidebar}
              tooltip={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              {isCollapsed ? <ChevronsRight /> : <ChevronsLeft />}
              <span>Collapse</span>
            </SidebarMenuButton>
          </SidebarMenuItem>

          {/* User menu */}
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton
                  size="lg"
                  className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
                  tooltip={fullName}
                >
                  <Avatar className="h-6 w-6">
                    {user.avatarUrl && <AvatarImage src={user.avatarUrl} alt={fullName} />}
                    <AvatarFallback className="text-[10px]">{initials}</AvatarFallback>
                  </Avatar>
                  <span className="truncate font-medium">{fullName}</span>
                  <ChevronsUpDown className="ml-auto size-4" />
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
                    <span className="text-xs text-muted-foreground">{user.email}</span>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link href="/settings">
                    <Settings className="mr-2 h-4 w-4" />
                    Settings
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger>
                    <Sun className="mr-2 h-4 w-4" />
                    Theme
                  </DropdownMenuSubTrigger>
                  <DropdownMenuPortal>
                    <DropdownMenuSubContent>
                      <DropdownMenuRadioGroup value={theme} onValueChange={setTheme}>
                        <DropdownMenuRadioItem value="light">Light</DropdownMenuRadioItem>
                        <DropdownMenuRadioItem value="dark">Dark</DropdownMenuRadioItem>
                        <DropdownMenuRadioItem value="system">System</DropdownMenuRadioItem>
                      </DropdownMenuRadioGroup>
                    </DropdownMenuSubContent>
                  </DropdownMenuPortal>
                </DropdownMenuSub>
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
    </Sidebar>
  );
}
```

Key implementation notes:
- `collapsible="icon"` on `<Sidebar>` enables the icon-only collapse mode (3rem wide)
- `group-data-[collapsible=icon]:hidden` on the "Procraft" text hides it when collapsed (ShadCN convention)
- `tooltip` prop on `SidebarMenuButton` shows tooltips when collapsed
- `useSidebar()` hook gives access to `state` ("expanded"/"collapsed") and `toggleSidebar()`
- `useTheme()` from next-themes gives current theme and setter
- DropdownMenu with `side="right"` opens the popover to the right of the sidebar
- Avatar uses initials fallback when no avatar_url is set

**Step 2: Verify the dev server compiles and the sidebar renders correctly**

Run: `npm run dev`
Check:
- Sidebar shows with "P Procraft" header
- Dashboard nav item with icon
- Collapse button at bottom toggles between expanded/collapsed
- Collapsed mode shows only icons (3rem wide)
- User menu button shows avatar + name
- Clicking user menu opens dropdown with Settings, Theme sub-menu, Sign out
- Theme switching works (Light/Dark/System)
- No top header bar

**Step 3: Commit**

```bash
git add src/components/app-sidebar.tsx
git commit -m "feat: redesign sidebar with icon-collapse mode, user menu, and theme toggle"
```

---

### Task 5: Final verification and cleanup

**Step 1: Full check of all states**

Verify in browser:
- [ ] Expanded sidebar: branding, nav items, toggle, user menu all visible
- [ ] Collapsed sidebar: icons only, tooltips on hover, "P" icon for branding
- [ ] Toggle button works (click + keyboard Ctrl/B)
- [ ] User menu dropdown opens with name, email, Settings, Theme, Sign out
- [ ] Theme sub-menu switches between Light/Dark/System
- [ ] Sign out works (redirects to /)
- [ ] Mobile responsive (sidebar becomes sheet drawer)
- [ ] No top header bar visible
- [ ] Page content fills full width

**Step 2: Run the build to check for type errors**

Run: `npm run build`
Expected: Build succeeds with no type errors

**Step 3: Commit any fixes needed, then final commit**

```bash
git add -A
git commit -m "feat: complete sidebar redesign"
```
