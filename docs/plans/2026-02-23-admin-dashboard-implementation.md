# Admin Dashboard Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add an admin dashboard page at `/admin/dashboard` showing user stats and app settings status.

**Architecture:** Server component page with direct Supabase queries for user counts and reuse of existing `getAppSettings()` for settings status. No new database tables or migrations needed.

**Tech Stack:** Next.js 16 App Router, Supabase, ShadCN UI (Card, Badge), Tailwind CSS v4, lucide-react icons.

---

### Task 1: Add Dashboard to Admin Nav

**Files:**
- Modify: `src/lib/nav.ts`

**Step 1: Add Dashboard nav item and page route**

In `src/lib/nav.ts`, add a `LayoutDashboard` import (already imported) and insert "Dashboard" as the first item in `adminNavItems`. Also add the page route entry.

```ts
export const adminNavItems: NavItem[] = [
  { title: "Dashboard", href: "/admin/dashboard", icon: LayoutDashboard },
  { title: "Users", href: "/admin/users", icon: Users },
  { title: "Settings", href: "/admin/settings", icon: Settings },
];
```

Add to `pageRoutes`:

```ts
"/admin/dashboard": {
  title: "Admin Dashboard",
  description: "Overview and system status",
},
```

**Step 2: Verify sidebar renders correctly**

Run: `npm run dev`
Navigate to any admin page, confirm "Dashboard" appears first in the admin nav section.

**Step 3: Commit**

```bash
git add src/lib/nav.ts
git commit -m "feat: add admin dashboard to sidebar nav"
```

---

### Task 2: Create Admin Dashboard Page

**Files:**
- Create: `src/app/(dashboard)/admin/dashboard/page.tsx`

**Step 1: Create the page file**

Create `src/app/(dashboard)/admin/dashboard/page.tsx` as an async server component. This page fetches user stats via Supabase count queries and app settings via `getAppSettings()`.

```tsx
import { createClient } from "@/lib/supabase/server";
import { getAppSettings } from "@/features/admin/queries";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Users, UserPlus, Shield, Settings } from "lucide-react";
import Link from "next/link";

async function getUserCounts() {
  const supabase = await createClient();
  const now = new Date();

  const [totalResult, last7dResult, last30dResult, last90dResult] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("*", { count: "exact", head: true }),
      supabase
        .from("profiles")
        .select("*", { count: "exact", head: true })
        .gte(
          "created_at",
          new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString()
        ),
      supabase
        .from("profiles")
        .select("*", { count: "exact", head: true })
        .gte(
          "created_at",
          new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString()
        ),
      supabase
        .from("profiles")
        .select("*", { count: "exact", head: true })
        .gte(
          "created_at",
          new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000).toISOString()
        ),
    ]);

  return {
    total: totalResult.count ?? 0,
    last7d: last7dResult.count ?? 0,
    last30d: last30dResult.count ?? 0,
    last90d: last90dResult.count ?? 0,
  };
}

export default async function AdminDashboardPage() {
  const [userCounts, settings] = await Promise.all([
    getUserCounts(),
    getAppSettings([
      "maintenance_mode",
      "allow_signups",
      "require_email_verification",
      "enable_notifications",
    ]),
  ]);

  const statCards = [
    {
      label: "Total Users",
      value: userCounts.total,
      icon: Users,
    },
    {
      label: "New Users (7d)",
      value: userCounts.last7d,
      icon: UserPlus,
    },
    {
      label: "New Users (30d)",
      value: userCounts.last30d,
      icon: UserPlus,
    },
    {
      label: "New Users (90d)",
      value: userCounts.last90d,
      icon: UserPlus,
    },
  ];

  const statusItems = [
    {
      label: "Maintenance Mode",
      enabled: settings.maintenance_mode as boolean,
      variant: settings.maintenance_mode ? "destructive" : "secondary",
    },
    {
      label: "Signups Enabled",
      enabled: settings.allow_signups as boolean,
      variant: settings.allow_signups ? "default" : "secondary",
    },
    {
      label: "Email Verification",
      enabled: settings.require_email_verification as boolean,
      variant: settings.require_email_verification ? "default" : "secondary",
    },
    {
      label: "Notifications",
      enabled: settings.enable_notifications as boolean,
      variant: settings.enable_notifications ? "default" : "secondary",
    },
  ];

  return (
    <div className="space-y-8">
      <div className="hidden md:block">
        <h1 className="text-3xl font-bold tracking-tight">Admin Dashboard</h1>
        <p className="text-muted-foreground">Overview and system status.</p>
      </div>

      {/* User Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map((stat) => (
          <Card key={stat.label}>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardDescription className="text-sm font-medium">
                {stat.label}
              </CardDescription>
              <stat.icon className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-bold">{stat.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* App Status */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Settings className="h-5 w-5" />
                App Status
              </CardTitle>
              <CardDescription>Current application settings</CardDescription>
            </div>
            <Link
              href="/admin/settings"
              className="text-sm text-muted-foreground hover:text-foreground underline-offset-4 hover:underline"
            >
              Manage settings
            </Link>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {statusItems.map((item) => (
              <div
                key={item.label}
                className="flex items-center justify-between rounded-md border p-3"
              >
                <span className="text-sm font-medium">{item.label}</span>
                <Badge
                  variant={
                    item.variant as
                      | "default"
                      | "secondary"
                      | "destructive"
                      | "outline"
                  }
                >
                  {item.enabled ? "On" : "Off"}
                </Badge>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
```

**Step 2: Verify the page renders**

Run: `npm run dev`
Navigate to `/admin/dashboard` as an admin user. Confirm:
- Stats cards show user counts
- App status card shows setting badges
- Responsive grid works (1 col mobile, 2 col sm, 4 col lg)
- Mobile header shows "Admin Dashboard" title

**Step 3: Commit**

```bash
git add src/app/(dashboard)/admin/dashboard/page.tsx
git commit -m "feat: add admin dashboard page with user stats and app status"
```
