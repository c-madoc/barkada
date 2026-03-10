# Notification System Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add a cross-platform notification system with in-app delivery via Supabase Realtime and mobile push via Expo Push Notifications.

**Architecture:** Database-centric — a `notifications` table is the single source of truth. Inserts trigger Supabase Realtime for instant in-app updates (web + mobile) and a Supabase Database Webhook → Trigger.dev task for push notification delivery via the Expo Push API.

**Tech Stack:** Supabase (Postgres + Realtime + Database Webhooks), Trigger.dev v3, Expo Push Notifications (`expo-notifications` + `expo-server-sdk`), ShadCN UI (Popover), React Native FlatList.

**Design Doc:** `docs/plans/2026-02-26-notification-system-design.md`

---

## Task 1: Database Migration — `notifications` table

**Files:**
- Create: `supabase/migrations/<timestamp>_create_notifications.sql`

**Step 1: Write the migration**

```sql
-- Create notifications table
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null check (type in ('admin', 'security', 'social', 'system')),
  title text not null,
  body text not null,
  action_url text,
  is_read boolean not null default false,
  metadata jsonb not null default '{}',
  created_at timestamptz not null default now()
);

-- Indexes
create index idx_notifications_user_created on public.notifications (user_id, created_at desc);
create index idx_notifications_user_unread on public.notifications (user_id, is_read) where is_read = false;

-- RLS
alter table public.notifications enable row level security;

-- Users can read their own notifications
create policy "Users can view own notifications"
  on public.notifications for select
  using (user_id = auth.uid());

-- Users can mark their own notifications as read
create policy "Users can update own notifications"
  on public.notifications for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Only service role can insert (server-side only)
-- No insert policy for anon/authenticated — inserts go through service role or DB triggers

-- Enable Realtime
alter publication supabase_realtime add table public.notifications;
```

**Step 2: Apply migration locally**

Run: `npx supabase migration new create_notifications`

Then replace the generated file content with the SQL above.

Run: `npx supabase db push --local`

Expected: Migration applies successfully.

**Step 3: Verify**

Run: `npx supabase db push --local` (idempotent check)

Expected: No new migrations to apply.

**Step 4: Commit**

```bash
git add supabase/migrations/
git commit -m "feat(db): create notifications table with RLS and Realtime"
```

---

## Task 2: Database Migration — `push_tokens` table

**Files:**
- Create: `supabase/migrations/<timestamp>_create_push_tokens.sql`

**Step 1: Write the migration**

```sql
-- Push token storage for Expo Push Notifications
create table public.push_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  expo_push_token text not null unique,
  device_name text,
  created_at timestamptz not null default now()
);

create index idx_push_tokens_user on public.push_tokens (user_id);

-- RLS
alter table public.push_tokens enable row level security;

-- Users can manage their own tokens
create policy "Users can view own push tokens"
  on public.push_tokens for select
  using (user_id = auth.uid());

create policy "Users can insert own push tokens"
  on public.push_tokens for insert
  with check (user_id = auth.uid());

create policy "Users can delete own push tokens"
  on public.push_tokens for delete
  using (user_id = auth.uid());
```

**Step 2: Apply migration locally**

Run: `npx supabase migration new create_push_tokens && npx supabase db push --local`

Expected: Migration applies successfully.

**Step 3: Commit**

```bash
git add supabase/migrations/
git commit -m "feat(db): create push_tokens table for Expo Push"
```

---

## Task 3: Database Migration — notification helper function

**Files:**
- Create: `supabase/migrations/<timestamp>_create_notify_user_function.sql`

**Step 1: Write the migration**

This creates a `notify_user` Postgres function that can be called from DB triggers or via RPC from server-side code. It runs with `security definer` so it can insert into the notifications table without an authenticated user context.

```sql
-- Helper function to create a notification (callable from triggers and RPC)
create or replace function public.notify_user(
  p_user_id uuid,
  p_type text,
  p_title text,
  p_body text,
  p_action_url text default null,
  p_metadata jsonb default '{}'
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_notification_id uuid;
begin
  insert into public.notifications (user_id, type, title, body, action_url, metadata)
  values (p_user_id, p_type, p_title, p_body, p_action_url, p_metadata)
  returning id into v_notification_id;

  return v_notification_id;
end;
$$;
```

**Step 2: Apply migration locally**

Run: `npx supabase migration new create_notify_user_function && npx supabase db push --local`

Expected: Migration applies successfully.

**Step 3: Commit**

```bash
git add supabase/migrations/
git commit -m "feat(db): add notify_user() helper function"
```

---

## Task 4: Database Migration — admin action notification triggers

**Files:**
- Create: `supabase/migrations/<timestamp>_add_notification_triggers.sql`

**Step 1: Write the migration**

```sql
-- Trigger: notify user when their role changes
create or replace function public.handle_role_change_notification()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if OLD.role is distinct from NEW.role then
    perform notify_user(
      NEW.id,
      'admin',
      'Role Updated',
      'Your role has been changed to ' || NEW.role || '.',
      '/settings/account',
      jsonb_build_object('old_role', OLD.role, 'new_role', NEW.role)
    );
  end if;
  return NEW;
end;
$$;

create trigger on_role_change_notification
  after update of role on public.profiles
  for each row
  execute function public.handle_role_change_notification();

-- Trigger: notify user when their account is suspended or reactivated
create or replace function public.handle_status_change_notification()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if OLD.status is distinct from NEW.status then
    if NEW.status = 'suspended' then
      perform notify_user(
        NEW.id,
        'admin',
        'Account Suspended',
        'Your account has been suspended.' ||
          case when NEW.suspended_reason is not null
            then ' Reason: ' || NEW.suspended_reason
            else ''
          end,
        null,
        jsonb_build_object('reason', NEW.suspended_reason)
      );
    elsif NEW.status = 'active' and OLD.status = 'suspended' then
      perform notify_user(
        NEW.id,
        'admin',
        'Account Reactivated',
        'Your account has been reactivated.',
        '/dashboard',
        '{}'::jsonb
      );
    end if;
  end if;
  return NEW;
end;
$$;

create trigger on_status_change_notification
  after update of status on public.profiles
  for each row
  execute function public.handle_status_change_notification();
```

**Step 2: Apply migration locally**

Run: `npx supabase migration new add_notification_triggers && npx supabase db push --local`

Expected: Migration applies successfully.

**Step 3: Verify triggers fire**

Use Supabase Studio (http://127.0.0.1:54323) to update a test user's role. Check the `notifications` table for a new row.

**Step 4: Commit**

```bash
git add supabase/migrations/
git commit -m "feat(db): add notification triggers for role and status changes"
```

---

## Task 5: Shared Types — notification types in `@procraft/shared`

**Files:**
- Modify: `packages/shared/src/types/index.ts`
- Modify: `packages/shared/src/index.ts`

**Step 1: Add notification types**

Replace the contents of `packages/shared/src/types/index.ts`:

```ts
/**
 * Shared type definitions.
 * Add Supabase generated types and shared interfaces here
 * when both web and mobile apps need them.
 */

export type NotificationType = "admin" | "security" | "social" | "system";

export interface Notification {
  id: string;
  user_id: string;
  type: NotificationType;
  title: string;
  body: string;
  action_url: string | null;
  is_read: boolean;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface PushToken {
  id: string;
  user_id: string;
  expo_push_token: string;
  device_name: string | null;
  created_at: string;
}
```

**Step 2: Update barrel export**

In `packages/shared/src/index.ts`, update to:

```ts
export { APP_NAME } from "./constants";
export type { Notification, NotificationType, PushToken } from "./types";
```

**Step 3: Verify build**

Run: `npm run build -w packages/shared` (or just verify no TypeScript errors)

**Step 4: Commit**

```bash
git add packages/shared/
git commit -m "feat(shared): add Notification and PushToken types"
```

---

## Task 6: Web — Install ShadCN Popover component

**Files:**
- Create: `apps/web/src/components/ui/popover.tsx` (generated by ShadCN CLI)

**Step 1: Install Popover**

Run: `cd apps/web && npx shadcn@latest add popover`

Expected: Popover component created in `src/components/ui/popover.tsx`.

**Step 2: Commit**

```bash
git add apps/web/src/components/ui/popover.tsx
git commit -m "feat(web): add ShadCN Popover component"
```

---

## Task 7: Web — `useNotifications` hook

**Files:**
- Create: `apps/web/src/features/notifications/use-notifications.ts`

**Step 1: Create the hook**

This hook subscribes to Supabase Realtime for the authenticated user's notifications. It provides the notification list, unread count, and actions to mark as read.

```ts
"use client";

import { useEffect, useState, useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Notification } from "@procraft/shared";

const NOTIFICATION_LIMIT = 20;

export function useNotifications(userId: string | undefined) {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const supabase = createClient();

  const fetchNotifications = useCallback(async () => {
    if (!userId) return;

    const { data } = await supabase
      .from("notifications")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(NOTIFICATION_LIMIT);

    if (data) {
      setNotifications(data as Notification[]);
      setUnreadCount(data.filter((n) => !n.is_read).length);
    }
    setLoading(false);
  }, [userId, supabase]);

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  // Subscribe to Realtime inserts
  useEffect(() => {
    if (!userId) return;

    const channel = supabase
      .channel(`notifications:${userId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          const newNotification = payload.new as Notification;
          setNotifications((prev) => [newNotification, ...prev].slice(0, NOTIFICATION_LIMIT));
          setUnreadCount((prev) => prev + 1);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, supabase]);

  const markAsRead = useCallback(
    async (notificationId: string) => {
      await supabase
        .from("notifications")
        .update({ is_read: true })
        .eq("id", notificationId);

      setNotifications((prev) =>
        prev.map((n) => (n.id === notificationId ? { ...n, is_read: true } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    },
    [supabase]
  );

  const markAllAsRead = useCallback(async () => {
    if (!userId) return;

    await supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("user_id", userId)
      .eq("is_read", false);

    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    setUnreadCount(0);
  }, [userId, supabase]);

  return { notifications, unreadCount, loading, markAsRead, markAllAsRead, refetch: fetchNotifications };
}
```

**Step 2: Commit**

```bash
git add apps/web/src/features/notifications/
git commit -m "feat(web): add useNotifications hook with Supabase Realtime"
```

---

## Task 8: Web — `NotificationBell` component

**Files:**
- Create: `apps/web/src/components/notification-bell.tsx`

**Step 1: Create the component**

This is a client component that renders the bell icon with badge and popover dropdown. It needs the user ID passed as a prop (from the server layout).

```tsx
"use client";

import { Bell, Shield, UserCog, Radio, Users } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { useNotifications } from "@/features/notifications/use-notifications";
import { useRouter } from "next/navigation";
import type { NotificationType } from "@procraft/shared";

const typeIcons: Record<NotificationType, typeof Bell> = {
  security: Shield,
  admin: UserCog,
  system: Radio,
  social: Users,
};

function timeAgo(dateStr: string): string {
  const seconds = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export function NotificationBell({ userId }: { userId: string }) {
  const { notifications, unreadCount, loading, markAsRead, markAllAsRead } =
    useNotifications(userId);
  const router = useRouter();

  function handleClick(notificationId: string, actionUrl: string | null) {
    markAsRead(notificationId);
    if (actionUrl) {
      router.push(actionUrl);
    }
  }

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button className="relative flex h-10 w-10 items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-accent transition-colors">
          <Bell className="h-5 w-5" />
          {unreadCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-medium text-destructive-foreground">
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-80 p-0" align="end">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <h4 className="text-sm font-semibold">Notifications</h4>
          {unreadCount > 0 && (
            <Button
              variant="ghost"
              size="sm"
              className="h-auto px-2 py-1 text-xs text-muted-foreground"
              onClick={() => markAllAsRead()}
            >
              Mark all as read
            </Button>
          )}
        </div>
        <div className="max-h-80 overflow-y-auto">
          {loading ? (
            <div className="px-4 py-8 text-center text-sm text-muted-foreground">
              Loading...
            </div>
          ) : notifications.length === 0 ? (
            <div className="px-4 py-8 text-center text-sm text-muted-foreground">
              No notifications yet
            </div>
          ) : (
            notifications.map((notification) => {
              const Icon = typeIcons[notification.type] ?? Bell;
              return (
                <button
                  key={notification.id}
                  className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-accent transition-colors"
                  onClick={() => handleClick(notification.id, notification.action_url)}
                >
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted">
                    <Icon className="h-4 w-4 text-muted-foreground" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className={`text-sm leading-tight ${!notification.is_read ? "font-semibold" : ""}`}>
                        {notification.title}
                      </p>
                      {!notification.is_read && (
                        <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary" />
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground line-clamp-2">
                      {notification.body}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground/70">
                      {timeAgo(notification.created_at)}
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
```

**Step 2: Commit**

```bash
git add apps/web/src/components/notification-bell.tsx
git commit -m "feat(web): add NotificationBell component with popover dropdown"
```

---

## Task 9: Web — Integrate NotificationBell into layout

**Files:**
- Modify: `apps/web/src/app/(dashboard)/layout.tsx` (pass userId)
- Modify: `apps/web/src/components/mobile-header.tsx` (add bell icon)
- Modify: `apps/web/src/components/app-sidebar.tsx` (add bell icon in sidebar header)

**Step 1: Pass userId to MobileHeader and AppSidebar**

In `apps/web/src/app/(dashboard)/layout.tsx`, add the userId to the component tree. The `userInfo` object already has the data; we just need the user ID.

Change the layout to pass `userId` to `MobileHeader`:

```tsx
// Add userId to return JSX:
<MobileHeader userId={user?.id ?? ""} />
```

And pass it to AppSidebar (add to the existing `user` prop or as a separate prop):

```tsx
const userInfo = {
  id: user?.id ?? "",  // ADD THIS LINE
  email: user?.email ?? "",
  firstName: profile?.first_name ?? "",
  // ... rest unchanged
};
```

**Step 2: Add NotificationBell to MobileHeader**

In `apps/web/src/components/mobile-header.tsx`, add the bell icon between the page title and the hamburger button:

```tsx
"use client";

import { usePathname } from "next/navigation";
import { useSidebar } from "@/components/ui/sidebar";
import { HamburgerButton } from "@/components/hamburger-button";
import { getPageRoute } from "@/lib/nav";
import { APP_NAME } from "@/lib/config";
import { NotificationBell } from "@/components/notification-bell";

export function MobileHeader({ userId }: { userId: string }) {
  const pathname = usePathname();
  const page = getPageRoute(pathname);
  const { openMobile, setOpenMobile } = useSidebar();

  return (
    <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b bg-background px-4 md:hidden">
      <div className="min-w-0">
        <h1 className="text-sm font-semibold leading-tight truncate">
          {page?.title ?? APP_NAME}
        </h1>
        {page?.description && (
          <p className="text-xs text-muted-foreground leading-tight truncate">
            {page.description}
          </p>
        )}
      </div>
      <div className="flex items-center gap-1">
        <NotificationBell userId={userId} />
        <HamburgerButton
          isOpen={openMobile}
          onClick={() => setOpenMobile(!openMobile)}
        />
      </div>
    </header>
  );
}
```

**Step 3: Add NotificationBell to AppSidebar header**

In `apps/web/src/components/app-sidebar.tsx`:

1. Add import: `import { NotificationBell } from "@/components/notification-bell";`
2. Add `id` to the `UserInfo` interface
3. In the desktop `SidebarHeader` (around line 99), add the bell icon:

Replace the SidebarHeader block:

```tsx
<SidebarHeader className="border-b px-2 py-3">
  <div className="flex items-center justify-between overflow-hidden">
    <div className="flex items-center overflow-hidden">
      <div className="flex w-10 shrink-0 items-center justify-center">
        <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary text-primary-foreground text-sm font-bold">
          {APP_NAME[0]}
        </div>
      </div>
      <span className="ml-2 text-lg font-bold truncate">{APP_NAME}</span>
    </div>
    <div className="group-data-[collapsible=icon]:hidden">
      <NotificationBell userId={user.id} />
    </div>
  </div>
</SidebarHeader>
```

The `group-data-[collapsible=icon]:hidden` class hides the bell when the sidebar is collapsed (icon mode).

**Step 4: Verify**

Run: `npm run dev:web`

Navigate to `/dashboard`. Verify:
- Desktop: Bell icon visible in sidebar header, next to app name
- Mobile (< 768px): Bell icon visible in sticky header, left of hamburger
- Click bell: Popover opens with "No notifications yet" empty state

**Step 5: Commit**

```bash
git add apps/web/src/app/(dashboard)/layout.tsx apps/web/src/components/mobile-header.tsx apps/web/src/components/app-sidebar.tsx
git commit -m "feat(web): integrate NotificationBell into dashboard layout"
```

---

## Task 10: Mobile — Rename Activity tab to Notifications

**Files:**
- Rename: `apps/mobile/app/(app)/(tabs)/activity.tsx` → `apps/mobile/app/(app)/(tabs)/notifications.tsx`
- Modify: `apps/mobile/app/(app)/(tabs)/_layout.tsx`

**Step 1: Rename the file**

```bash
cd apps/mobile
mv app/\(app\)/\(tabs\)/activity.tsx app/\(app\)/\(tabs\)/notifications.tsx
```

**Step 2: Update the tab layout**

In `apps/mobile/app/(app)/(tabs)/_layout.tsx`, change the Activity tab screen:

Replace lines 30-38:

```tsx
<Tabs.Screen
  name="notifications"
  options={{
    title: "Notifications",
    tabBarIcon: ({ color, size }) => (
      <Feather name="bell" size={size} color={color} />
    ),
  }}
/>
```

**Step 3: Verify**

Run: `npm run dev:mobile`

Verify the bottom tab bar shows "Notifications" with a bell icon instead of "Activity" with an activity icon.

**Step 4: Commit**

```bash
git add apps/mobile/
git commit -m "feat(mobile): rename Activity tab to Notifications with bell icon"
```

---

## Task 11: Mobile — `useNotifications` hook

**Files:**
- Create: `apps/mobile/hooks/use-notifications.ts`

**Step 1: Create the hook**

Similar to the web hook but uses the mobile Supabase client:

```ts
import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import type { Notification } from "@procraft/shared";

const NOTIFICATION_LIMIT = 20;

export function useNotifications(userId: string | undefined) {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const fetchNotifications = useCallback(async () => {
    if (!userId) return;

    const { data } = await supabase
      .from("notifications")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(NOTIFICATION_LIMIT);

    if (data) {
      setNotifications(data as Notification[]);
      setUnreadCount(data.filter((n: Notification) => !n.is_read).length);
    }
    setLoading(false);
  }, [userId]);

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  // Subscribe to Realtime inserts
  useEffect(() => {
    if (!userId) return;

    const channel = supabase
      .channel(`notifications:${userId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          const newNotification = payload.new as Notification;
          setNotifications((prev) => [newNotification, ...prev].slice(0, NOTIFICATION_LIMIT));
          setUnreadCount((prev) => prev + 1);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId]);

  const markAsRead = useCallback(
    async (notificationId: string) => {
      await supabase
        .from("notifications")
        .update({ is_read: true })
        .eq("id", notificationId);

      setNotifications((prev) =>
        prev.map((n) => (n.id === notificationId ? { ...n, is_read: true } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    },
    []
  );

  const markAllAsRead = useCallback(async () => {
    if (!userId) return;

    await supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("user_id", userId)
      .eq("is_read", false);

    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    setUnreadCount(0);
  }, [userId]);

  return { notifications, unreadCount, loading, markAsRead, markAllAsRead, refetch: fetchNotifications };
}
```

**Step 2: Commit**

```bash
git add apps/mobile/hooks/use-notifications.ts
git commit -m "feat(mobile): add useNotifications hook with Supabase Realtime"
```

---

## Task 12: Mobile — Notifications screen

**Files:**
- Modify: `apps/mobile/app/(app)/(tabs)/notifications.tsx`

**Step 1: Build the notifications list screen**

Replace the placeholder with a FlatList-based notification screen:

```tsx
import { View, Text, FlatList, TouchableOpacity, RefreshControl } from "react-native";
import { Feather } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "@/providers/auth-provider";
import { useNotifications } from "@/hooks/use-notifications";
import { useRouter } from "expo-router";
import { useColorScheme } from "nativewind";
import type { Notification, NotificationType } from "@procraft/shared";

const typeIcons: Record<NotificationType, keyof typeof Feather.glyphMap> = {
  security: "shield",
  admin: "user-check",
  system: "radio",
  social: "users",
};

function timeAgo(dateStr: string): string {
  const seconds = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

function NotificationRow({
  notification,
  onPress,
}: {
  notification: Notification;
  onPress: () => void;
}) {
  const { colorScheme } = useColorScheme();
  const isDark = colorScheme === "dark";
  const iconName = typeIcons[notification.type] ?? "bell";
  const iconColor = isDark ? "rgb(163, 163, 163)" : "rgb(115, 115, 115)";

  return (
    <TouchableOpacity
      className="flex-row items-start gap-3 px-6 py-3"
      activeOpacity={0.7}
      onPress={onPress}
    >
      <View className="mt-0.5 h-8 w-8 items-center justify-center rounded-full bg-muted">
        <Feather name={iconName} size={16} color={iconColor} />
      </View>
      <View className="flex-1">
        <View className="flex-row items-start justify-between gap-2">
          <Text
            className={`text-sm leading-tight text-foreground ${!notification.is_read ? "font-semibold" : ""}`}
            numberOfLines={1}
          >
            {notification.title}
          </Text>
          {!notification.is_read && (
            <View className="mt-1.5 h-2 w-2 rounded-full bg-primary" />
          )}
        </View>
        <Text className="mt-0.5 text-xs text-muted-foreground" numberOfLines={2}>
          {notification.body}
        </Text>
        <Text className="mt-1 text-xs text-muted-foreground/70">
          {timeAgo(notification.created_at)}
        </Text>
      </View>
    </TouchableOpacity>
  );
}

export default function NotificationsScreen() {
  const { user } = useAuth();
  const { notifications, unreadCount, loading, markAsRead, markAllAsRead, refetch } =
    useNotifications(user?.id);
  const router = useRouter();

  function handlePress(notification: Notification) {
    markAsRead(notification.id);
    // Mobile action_url navigation can be handled here
    // For now, just mark as read
  }

  return (
    <SafeAreaView className="flex-1 bg-background" edges={["top"]}>
      <View className="flex-row items-center justify-between px-6 pt-4 pb-2">
        <Text className="text-2xl font-bold text-foreground">Notifications</Text>
        {unreadCount > 0 && (
          <TouchableOpacity onPress={() => markAllAsRead()}>
            <Text className="text-sm text-primary">Mark all as read</Text>
          </TouchableOpacity>
        )}
      </View>
      <FlatList
        data={notifications}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <NotificationRow
            notification={item}
            onPress={() => handlePress(item)}
          />
        )}
        refreshControl={
          <RefreshControl refreshing={loading} onRefresh={refetch} />
        }
        ListEmptyComponent={
          !loading ? (
            <View className="flex-1 items-center justify-center gap-3 pt-32">
              <Feather name="bell" size={48} color="rgb(115, 115, 115)" />
              <Text className="text-base text-muted-foreground">
                You're all caught up
              </Text>
            </View>
          ) : null
        }
      />
    </SafeAreaView>
  );
}
```

**Step 2: Verify**

Run: `npm run dev:mobile`

Navigate to the Notifications tab. Verify:
- Empty state shows "You're all caught up" with bell icon
- Pull-to-refresh works

**Step 3: Commit**

```bash
git add apps/mobile/app/\(app\)/\(tabs\)/notifications.tsx
git commit -m "feat(mobile): build Notifications screen with FlatList"
```

---

## Task 13: Mobile — Tab badge for unread count

**Files:**
- Modify: `apps/mobile/app/(app)/(tabs)/_layout.tsx`

**Step 1: Add a notification badge provider**

The tab layout needs access to the unread count to show a badge. Since the tab layout is the parent of the notifications screen, we need to lift the unread count up.

Create a simple context in `apps/mobile/providers/notification-provider.tsx`:

```tsx
import { createContext, useContext, type ReactNode } from "react";
import { useAuth } from "@/providers/auth-provider";
import { useNotifications } from "@/hooks/use-notifications";

type NotificationContextType = {
  unreadCount: number;
};

const NotificationContext = createContext<NotificationContextType>({
  unreadCount: 0,
});

export function useNotificationBadge() {
  return useContext(NotificationContext);
}

export function NotificationProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { unreadCount } = useNotifications(user?.id);

  return (
    <NotificationContext.Provider value={{ unreadCount }}>
      {children}
    </NotificationContext.Provider>
  );
}
```

**Step 2: Wrap the tabs layout**

In `apps/mobile/app/(app)/(tabs)/_layout.tsx`, wrap with the provider and add the badge:

```tsx
import { Tabs } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { useColorScheme } from "nativewind";
import { NotificationProvider, useNotificationBadge } from "@/providers/notification-provider";

function TabsContent() {
  const { colorScheme } = useColorScheme();
  const isDark = colorScheme === "dark";
  const { unreadCount } = useNotificationBadge();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: isDark ? "rgb(250, 250, 250)" : "rgb(23, 23, 23)",
        tabBarInactiveTintColor: isDark ? "rgb(163, 163, 163)" : "rgb(115, 115, 115)",
        tabBarStyle: {
          backgroundColor: isDark ? "rgb(23, 23, 23)" : "rgb(255, 255, 255)",
          borderTopColor: isDark ? "rgb(55, 55, 55)" : "rgb(229, 229, 229)",
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Home",
          tabBarIcon: ({ color, size }) => (
            <Feather name="home" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="notifications"
        options={{
          title: "Notifications",
          tabBarIcon: ({ color, size }) => (
            <Feather name="bell" size={size} color={color} />
          ),
          tabBarBadge: unreadCount > 0 ? unreadCount : undefined,
        }}
      />
      <Tabs.Screen
        name="you"
        options={{
          title: "You",
          tabBarIcon: ({ color, size }) => (
            <Feather name="user" size={size} color={color} />
          ),
        }}
      />
    </Tabs>
  );
}

export default function TabsLayout() {
  return (
    <NotificationProvider>
      <TabsContent />
    </NotificationProvider>
  );
}
```

**Step 3: Verify**

Insert a test notification row in Supabase Studio. Verify the tab badge appears with the count.

**Step 4: Commit**

```bash
git add apps/mobile/providers/notification-provider.tsx apps/mobile/app/\(app\)/\(tabs\)/_layout.tsx
git commit -m "feat(mobile): add unread count badge to Notifications tab"
```

---

## Task 14: Mobile — Push notification setup (expo-notifications)

**Files:**
- Install: `expo-notifications` and `expo-device` packages
- Create: `apps/mobile/lib/push-notifications.ts`
- Modify: `apps/mobile/providers/auth-provider.tsx` (register token on auth, clean up on sign-out)

**Step 1: Install dependencies**

Run: `cd apps/mobile && npx expo install expo-notifications expo-device`

**Step 2: Create push notification utility**

Create `apps/mobile/lib/push-notifications.ts`:

```ts
import { Platform } from "react-native";
import * as Notifications from "expo-notifications";
import * as Device from "expo-device";
import { supabase } from "@/lib/supabase";

// Configure how notifications appear when app is in foreground
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

export async function registerForPushNotifications(): Promise<string | null> {
  if (!Device.isDevice) {
    console.warn("Push notifications require a physical device");
    return null;
  }

  // Check/request permissions
  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;

  if (existingStatus !== "granted") {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }

  if (finalStatus !== "granted") {
    return null;
  }

  // Android notification channel
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("default", {
      name: "Default",
      importance: Notifications.AndroidImportance.MAX,
    });
  }

  // Get Expo Push Token
  const { data: token } = await Notifications.getExpoPushTokenAsync();
  return token;
}

export async function savePushToken(userId: string, token: string) {
  const { error } = await supabase.from("push_tokens").upsert(
    {
      user_id: userId,
      expo_push_token: token,
      device_name: Device.modelName ?? null,
    },
    { onConflict: "expo_push_token" }
  );

  if (error) {
    console.warn("Failed to save push token:", error.message);
  }
}

export async function removePushToken(token: string) {
  const { error } = await supabase
    .from("push_tokens")
    .delete()
    .eq("expo_push_token", token);

  if (error) {
    console.warn("Failed to remove push token:", error.message);
  }
}
```

**Step 3: Integrate into AuthProvider**

In `apps/mobile/providers/auth-provider.tsx`, register the push token when the user signs in and remove it on sign-out.

Add to the imports:

```ts
import { registerForPushNotifications, savePushToken, removePushToken } from "@/lib/push-notifications";
```

Add a ref to track the current push token, and register/unregister in the auth state change handler:

```ts
// Inside AuthProvider, add state for push token:
const [pushToken, setPushToken] = useState<string | null>(null);

// Add a function to register push:
async function registerPush(userId: string) {
  const token = await registerForPushNotifications();
  if (token) {
    await savePushToken(userId, token);
    setPushToken(token);
  }
}

// In the onAuthStateChange handler, after fetchProfile:
if (session?.user) {
  fetchProfile(session.user.id);
  registerPush(session.user.id);
} else {
  setProfile(null);
  if (pushToken) {
    removePushToken(pushToken);
    setPushToken(null);
  }
}
```

Also do the same in the initial `getSession` block.

**Step 4: Verify**

Run on a physical device (push tokens don't work on simulators). Check `push_tokens` table in Supabase Studio for a new row.

**Step 5: Commit**

```bash
git add apps/mobile/lib/push-notifications.ts apps/mobile/providers/auth-provider.tsx apps/mobile/package.json
git commit -m "feat(mobile): add push notification registration with expo-notifications"
```

---

## Task 15: Trigger.dev — `send-push-notification` task

**Files:**
- Install: `expo-server-sdk` in root or trigger workspace
- Create: `trigger/send-push-notification.ts`

**Step 1: Install expo-server-sdk**

Run: `npm install expo-server-sdk -w trigger` (or at root if trigger tasks inherit from root)

Check the trigger package setup. If trigger tasks are at the repo root level (based on `trigger/send-email.ts` importing from `@/features/`), install at root:

Run: `npm install expo-server-sdk`

**Step 2: Create the task**

Create `trigger/send-push-notification.ts`:

```ts
import { task, logger } from "@trigger.dev/sdk";
import { Expo, type ExpoPushMessage } from "expo-server-sdk";
import { createClient } from "@supabase/supabase-js";

const expo = new Expo();

// Use service role key for server-side operations
const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

interface PushNotificationPayload {
  notification_id: string;
  user_id: string;
}

export const sendPushNotificationTask = task({
  id: "send-push-notification",
  retry: {
    maxAttempts: 3,
    factor: 2,
    minTimeoutInMs: 1000,
    maxTimeoutInMs: 10000,
  },
  run: async (payload: PushNotificationPayload) => {
    // 1. Fetch the notification
    const { data: notification, error: notifError } = await supabase
      .from("notifications")
      .select("*")
      .eq("id", payload.notification_id)
      .single();

    if (notifError || !notification) {
      logger.error("Notification not found", { id: payload.notification_id });
      return { sent: 0 };
    }

    // 2. Check user preferences
    const { data: profile } = await supabase
      .from("profiles")
      .select("notification_preferences")
      .eq("id", payload.user_id)
      .single();

    const prefs = profile?.notification_preferences as Record<string, boolean> | null;

    // Map notification type to preference key
    const prefMap: Record<string, string> = {
      security: "security_alerts",
      admin: "product_updates",
      system: "product_updates",
    };

    const prefKey = prefMap[notification.type];
    if (prefKey && prefs && prefs[prefKey] === false) {
      logger.info("User opted out of this notification type", {
        type: notification.type,
        prefKey,
      });
      return { sent: 0, reason: "opted_out" };
    }

    // 3. Fetch push tokens
    const { data: tokens } = await supabase
      .from("push_tokens")
      .select("expo_push_token")
      .eq("user_id", payload.user_id);

    if (!tokens || tokens.length === 0) {
      logger.info("No push tokens for user", { userId: payload.user_id });
      return { sent: 0, reason: "no_tokens" };
    }

    // 4. Build and send push messages
    const messages: ExpoPushMessage[] = tokens
      .filter((t) => Expo.isExpoPushToken(t.expo_push_token))
      .map((t) => ({
        to: t.expo_push_token,
        title: notification.title,
        body: notification.body,
        data: {
          notification_id: notification.id,
          action_url: notification.action_url,
          type: notification.type,
        },
        sound: "default" as const,
      }));

    if (messages.length === 0) {
      logger.warn("No valid Expo push tokens");
      return { sent: 0, reason: "no_valid_tokens" };
    }

    const chunks = expo.chunkPushNotifications(messages);
    let sent = 0;

    for (const chunk of chunks) {
      const ticketChunk = await expo.sendPushNotificationsAsync(chunk);

      for (let i = 0; i < ticketChunk.length; i++) {
        const ticket = ticketChunk[i];
        if (ticket.status === "ok") {
          sent++;
        } else if (ticket.status === "error" && ticket.details?.error === "DeviceNotRegistered") {
          // Clean up invalid token
          const invalidToken = (chunk[i] as ExpoPushMessage).to as string;
          logger.info("Removing invalid push token", { token: invalidToken });
          await supabase
            .from("push_tokens")
            .delete()
            .eq("expo_push_token", invalidToken);
        }
      }
    }

    logger.info("Push notifications sent", { sent, total: messages.length });
    return { sent };
  },
});
```

**Step 3: Commit**

```bash
git add trigger/send-push-notification.ts package.json package-lock.json
git commit -m "feat(trigger): add send-push-notification task with Expo Push API"
```

---

## Task 16: Database Webhook — trigger push on notification insert

**Files:**
- Create: `supabase/migrations/<timestamp>_add_push_notification_webhook.sql` (documentation only — webhook configured via Supabase Dashboard)

**Step 1: Configure the webhook**

Database webhooks in Supabase are configured through the Dashboard (or via the Management API), not through SQL migrations.

For local development, create a Supabase edge function or use `pg_net` to call the Trigger.dev API on notification insert. The simplest approach for now:

Create a database function that uses `pg_net` (Supabase's HTTP extension) to call the Trigger.dev API:

```sql
-- Enable pg_net extension (may already be enabled)
create extension if not exists pg_net with schema extensions;

-- Function to trigger push notification task
create or replace function public.handle_notification_push()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  trigger_url text;
  trigger_secret text;
begin
  -- These would be set via app_settings or environment
  -- For now, this is a placeholder that can be configured per environment
  trigger_url := current_setting('app.trigger_api_url', true);
  trigger_secret := current_setting('app.trigger_api_secret', true);

  -- Only attempt if configured
  if trigger_url is not null and trigger_secret is not null then
    perform extensions.http_post(
      trigger_url,
      jsonb_build_object(
        'notification_id', NEW.id,
        'user_id', NEW.user_id
      )::text,
      'application/json'
    );
  end if;

  return NEW;
end;
$$;

create trigger on_notification_insert_push
  after insert on public.notifications
  for each row
  execute function public.handle_notification_push();
```

**Note:** The exact webhook integration depends on your Trigger.dev deployment. For production, use Supabase Dashboard → Database → Webhooks to point at your Trigger.dev task URL. For local dev, you can trigger the task directly from your server actions when creating notifications.

**Alternative (simpler for now):** Skip the DB webhook entirely. Instead, when creating notifications from server actions or Trigger.dev tasks, also trigger the push notification task directly:

```ts
// In a server action or another Trigger.dev task:
import { tasks } from "@trigger.dev/sdk/v3";
import type { sendPushNotificationTask } from "@/trigger/send-push-notification";

await tasks.trigger<typeof sendPushNotificationTask>("send-push-notification", {
  notification_id: notificationId,
  user_id: userId,
});
```

This approach is recommended for the initial implementation. The DB webhook can be added later for notifications created by DB triggers.

**Step 2: Commit**

Create a documentation file noting the webhook setup approach:

```bash
git commit -m "docs: note push notification webhook strategy"
```

---

## Task 17: Web — Server action to create notifications

**Files:**
- Create: `apps/web/src/features/notifications/actions.ts`

**Step 1: Create notification server actions**

```ts
"use server";

import { createClient } from "@/lib/supabase/server";

interface CreateNotificationParams {
  userId: string;
  type: "admin" | "security" | "social" | "system";
  title: string;
  body: string;
  actionUrl?: string;
  metadata?: Record<string, unknown>;
}

export async function createNotification(params: CreateNotificationParams) {
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("notify_user", {
    p_user_id: params.userId,
    p_type: params.type,
    p_title: params.title,
    p_body: params.body,
    p_action_url: params.actionUrl ?? null,
    p_metadata: params.metadata ?? {},
  });

  if (error) {
    console.error("Failed to create notification:", error.message);
    return { error: error.message };
  }

  // Optionally trigger push notification via Trigger.dev
  // This is the direct trigger approach (no DB webhook needed)
  // Uncomment when Trigger.dev is configured:
  // await tasks.trigger("send-push-notification", {
  //   notification_id: data,
  //   user_id: params.userId,
  // });

  return { notificationId: data };
}

export async function getUnreadNotificationCount() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return 0;

  const { count } = await supabase
    .from("notifications")
    .select("*", { count: "exact", head: true })
    .eq("user_id", user.id)
    .eq("is_read", false);

  return count ?? 0;
}
```

**Step 2: Commit**

```bash
git add apps/web/src/features/notifications/actions.ts
git commit -m "feat(web): add notification server actions"
```

---

## Task 18: Update mobile CLAUDE.md

**Files:**
- Modify: `apps/mobile/CLAUDE.md`

**Step 1: Update navigation structure**

In the Navigation Structure section, replace "Activity" references with "Notifications":

```
app/(app)/(tabs)/_layout.tsx    — Tab bar (Home, Notifications, You)
app/(app)/(tabs)/index.tsx      — Home tab
app/(app)/(tabs)/notifications.tsx — Notifications tab
```

Add a new section:

```markdown
## Notifications

- Push notifications via `expo-notifications` + Expo Push API
- Push token registered in `push_tokens` table on auth sign-in, removed on sign-out
- Registration logic in `lib/push-notifications.ts`
- In-app notifications via Supabase Realtime subscription in `hooks/use-notifications.ts`
- Tab badge shows unread count via `NotificationProvider` in `providers/notification-provider.tsx`
```

**Step 2: Commit**

```bash
git add apps/mobile/CLAUDE.md
git commit -m "docs(mobile): update CLAUDE.md with notification system context"
```

---

## Task 19: End-to-end verification

**Step 1: Start local Supabase**

Run: `npx supabase start` (if not already running)

**Step 2: Insert a test notification**

In Supabase Studio (http://127.0.0.1:54323), go to the SQL Editor and run:

```sql
select notify_user(
  (select id from auth.users limit 1),
  'system',
  'Welcome!',
  'Your notification system is working.',
  '/dashboard',
  '{}'::jsonb
);
```

**Step 3: Verify web**

Run: `npm run dev:web`

- Navigate to `/dashboard`
- Bell icon should show "1" badge
- Click bell → dropdown shows the "Welcome!" notification
- Click notification → navigates to `/dashboard`, notification marked as read
- Badge disappears

**Step 4: Verify mobile**

Run: `npm run dev:mobile`

- Notifications tab should show "1" badge on the bell icon
- Tap Notifications tab → "Welcome!" notification appears
- Pull to refresh works
- Tap notification → marked as read, badge disappears

**Step 5: Verify Realtime**

With both apps running, insert another notification via SQL Editor. Both apps should update in real-time without refresh.

**Step 6: Commit any fixes**

If any fixes were needed during verification, commit them.

---

## Summary

| Task | What | Files |
|------|------|-------|
| 1 | `notifications` table migration | `supabase/migrations/` |
| 2 | `push_tokens` table migration | `supabase/migrations/` |
| 3 | `notify_user()` function | `supabase/migrations/` |
| 4 | Admin notification triggers | `supabase/migrations/` |
| 5 | Shared types | `packages/shared/src/types/` |
| 6 | ShadCN Popover | `apps/web/src/components/ui/` |
| 7 | Web useNotifications hook | `apps/web/src/features/notifications/` |
| 8 | Web NotificationBell component | `apps/web/src/components/` |
| 9 | Web layout integration | `apps/web/src/app/(dashboard)/layout.tsx`, sidebar, header |
| 10 | Mobile tab rename | `apps/mobile/app/(app)/(tabs)/` |
| 11 | Mobile useNotifications hook | `apps/mobile/hooks/` |
| 12 | Mobile Notifications screen | `apps/mobile/app/(app)/(tabs)/notifications.tsx` |
| 13 | Mobile tab badge | `apps/mobile/providers/`, `_layout.tsx` |
| 14 | Mobile push registration | `apps/mobile/lib/`, auth provider |
| 15 | Trigger.dev push task | `trigger/send-push-notification.ts` |
| 16 | Webhook/trigger strategy | Documentation |
| 17 | Web notification actions | `apps/web/src/features/notifications/` |
| 18 | Update CLAUDE.md | `apps/mobile/CLAUDE.md` |
| 19 | End-to-end verification | Manual testing |
