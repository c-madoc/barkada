# Suspended User Experience — Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Force suspended users onto a dedicated "Account Suspended" screen with no navigation, real-time enforcement on both web and mobile.

**Architecture:** Web uses proxy-level redirect to `/dashboard/suspended` (inside dashboard layout so sidebar stays visible) plus a `SuspensionGuard` client component for real-time enforcement. Mobile adds `status`/`suspended_reason` to the AuthProvider Profile type and renders a full-screen overlay in the `(app)` layout when suspended. Both platforms react instantly via Supabase Realtime.

**Tech Stack:** Next.js 16 (proxy.ts, server components, client components), Supabase Realtime (postgres_changes), Expo Router (Stack.Protected, Slot), NativeWind, ShadCN UI

---

### Task 1: Add Suspension Check to Web Proxy

**Files:**
- Modify: `apps/web/src/lib/supabase/proxy.ts:77-108`

The proxy already fetches the profile for email verification (lines 93-97). Restructure so the profile is fetched once for both suspension and email verification checks. Add the suspension gate **before** the email verification gate (suspended users shouldn't see verify-email).

**Step 1: Modify proxy.ts — restructure the dashboard gate block**

Replace lines 77-108 (the email verification gate block) with:

```typescript
  // === Dashboard route gates (suspension + email verification) ===
  if (user && request.nextUrl.pathname.startsWith("/dashboard")) {
    // Fetch profile once for all gate checks
    const { data: profile } = await supabase
      .from("profiles")
      .select("role, status")
      .eq("id", user.id)
      .single();

    const isAdmin = profile?.role === "admin";

    // Suspension gate — admins are exempt (they can't be suspended via UI anyway)
    if (profile?.status === "suspended" && !isAdmin) {
      if (!request.nextUrl.pathname.startsWith("/dashboard/suspended")) {
        const url = request.nextUrl.clone();
        url.pathname = "/dashboard/suspended";
        return NextResponse.redirect(url);
      }
    }

    // Unsuspended users shouldn't be on the suspended page
    if (profile?.status !== "suspended" && request.nextUrl.pathname.startsWith("/dashboard/suspended")) {
      const url = request.nextUrl.clone();
      url.pathname = "/dashboard";
      return NextResponse.redirect(url);
    }

    // Email verification gate
    if (!user.email_confirmed_at) {
      const { data: setting } = await supabase
        .from("app_settings")
        .select("value")
        .eq("key", "require_email_verification")
        .single();

      const requireVerification = setting ? setting.value === true : true;

      if (requireVerification && !isAdmin) {
        const url = request.nextUrl.clone();
        url.pathname = "/verify-email";
        return NextResponse.redirect(url);
      }
    }
  }
```

**Step 2: Verify the proxy works**

Run: `npm run build:web`
Expected: Build succeeds with no errors.

**Step 3: Commit**

```bash
git add apps/web/src/lib/supabase/proxy.ts
git commit -m "feat(web): add suspension gate to proxy with admin exemption"
```

---

### Task 2: Create Web Suspended Page

**Files:**
- Create: `apps/web/src/app/(dashboard)/suspended/page.tsx`

This page lives inside the `(dashboard)` route group so it gets the sidebar layout. It's a server component that fetches the suspension reason and renders the locked screen. Reference the existing verify-email page pattern and the dashboard page template from `apps/web/src/app/CLAUDE.md`.

**Step 1: Create the suspended page**

Create `apps/web/src/app/(dashboard)/suspended/page.tsx`:

```tsx
import { ShieldOff } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { signOut } from "@/features/auth/actions";
import { Button } from "@/components/ui/button";
import { APP_NAME } from "@/lib/config";

export default async function SuspendedPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/auth");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("status, suspended_reason")
    .eq("id", user.id)
    .single();

  // If not actually suspended, redirect to dashboard
  if (profile?.status !== "suspended") {
    redirect("/dashboard");
  }

  return (
    <div className="flex flex-1 items-center justify-center p-4">
      <div className="mx-auto max-w-md text-center space-y-6">
        <div className="mx-auto flex size-16 items-center justify-center rounded-full bg-destructive/10">
          <ShieldOff className="size-8 text-destructive" />
        </div>

        <div className="space-y-2">
          <h1 className="text-3xl font-bold tracking-tight">
            Account Suspended
          </h1>
          <p className="text-muted-foreground">
            Your {APP_NAME} account has been suspended. You won&apos;t be able
            to access any features until your account is reactivated.
          </p>
        </div>

        {profile.suspended_reason && (
          <div className="rounded-lg border bg-muted/50 p-4 text-left">
            <p className="text-sm font-medium text-muted-foreground mb-1">
              Reason
            </p>
            <p className="text-sm">{profile.suspended_reason}</p>
          </div>
        )}

        <p className="text-sm text-muted-foreground">
          If you believe this is a mistake, please contact an administrator.
        </p>

        <form action={signOut}>
          <Button variant="outline" type="submit">
            Sign Out
          </Button>
        </form>
      </div>
    </div>
  );
}
```

**Step 2: Verify the page renders**

Run: `npm run build:web`
Expected: Build succeeds. Navigate to `/dashboard/suspended` manually (while not suspended) — should redirect to `/dashboard` (the proxy + page both guard this).

**Step 3: Commit**

```bash
git add apps/web/src/app/\(dashboard\)/suspended/page.tsx
git commit -m "feat(web): create suspended page with reason display and sign-out"
```

---

### Task 3: Create Web SuspensionGuard for Real-Time Enforcement

**Files:**
- Create: `apps/web/src/components/suspension-guard.tsx`
- Modify: `apps/web/src/app/(dashboard)/layout.tsx`

A client component that subscribes to Supabase Realtime `postgres_changes` on the current user's profile. When `status` changes to `suspended`, redirects to `/dashboard/suspended`. When it changes to `active` (and user is on the suspended page), redirects to `/dashboard`.

**Important:** Follow the Supabase Realtime safety pattern from `apps/web/CLAUDE.md` — await `supabase.auth.getSession()` before subscribing.

**Step 1: Create the SuspensionGuard component**

Create `apps/web/src/components/suspension-guard.tsx`:

```tsx
"use client";

import { useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export function SuspensionGuard({ userId }: { userId: string }) {
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!userId) return;

    const supabase = createClient();
    let channel: ReturnType<typeof supabase.channel> | null = null;

    async function subscribe() {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) return;

      channel = supabase
        .channel(`suspension:${userId}`)
        .on(
          "postgres_changes",
          {
            event: "UPDATE",
            schema: "public",
            table: "profiles",
            filter: `id=eq.${userId}`,
          },
          (payload) => {
            const status = (payload.new as Record<string, unknown>).status;
            if (status === "suspended") {
              router.replace("/dashboard/suspended");
            } else if (status === "active") {
              router.replace("/dashboard");
            }
          }
        )
        .subscribe((status, err) => {
          if (err) {
            console.error("[suspension-guard] Realtime error:", err.message);
          }
        });
    }

    subscribe();

    return () => {
      if (channel) {
        supabase.removeChannel(channel);
      }
    };
  }, [userId, router]);

  return null;
}
```

**Step 2: Add SuspensionGuard to the dashboard layout**

Modify `apps/web/src/app/(dashboard)/layout.tsx`. Add import and render the component inside the layout, passing the user ID:

Add import at top:
```typescript
import { SuspensionGuard } from "@/components/suspension-guard";
```

Add `<SuspensionGuard userId={user?.id ?? ""} />` inside the return, right after `<SidebarProvider>`:

```tsx
  return (
    <SidebarProvider>
      <SuspensionGuard userId={user?.id ?? ""} />
      <AppSidebar user={userInfo} viewAsRole={viewAsRole} />
      <main className="flex-1">
        <MobileHeader userId={user?.id ?? ""} />
        <div className="p-4 md:p-6">{children}</div>
      </main>
    </SidebarProvider>
  );
```

**Step 3: Verify it builds**

Run: `npm run build:web`
Expected: Build succeeds with no errors.

**Step 4: Commit**

```bash
git add apps/web/src/components/suspension-guard.tsx apps/web/src/app/\(dashboard\)/layout.tsx
git commit -m "feat(web): add real-time SuspensionGuard for instant suspension enforcement"
```

---

### Task 4: Update Mobile Profile Type and Realtime Subscription

**Files:**
- Modify: `apps/mobile/providers/auth-provider.tsx:17-23` (Profile type)
- Modify: `apps/mobile/providers/auth-provider.tsx:59-72` (fetchProfile)
- Modify: `apps/mobile/providers/auth-provider.tsx:120-132` (realtime payload mapping)

Add `status` and `suspended_reason` to the `Profile` type so the mobile app can detect suspension. Update `fetchProfile()` to select these fields and update the realtime subscription mapping.

**Step 1: Update the Profile type (lines 17-23)**

Replace the existing `Profile` type:

```typescript
export type Profile = {
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  role: string;
  onboarding_completed_at: string | null;
  status: string;
  suspended_reason: string | null;
};
```

**Step 2: Update fetchProfile to select new fields (line 62)**

Change the `.select()` call in `fetchProfile`:

```typescript
    const { data, error } = await supabase
      .from("profiles")
      .select("first_name, last_name, avatar_url, role, onboarding_completed_at, status, suspended_reason")
      .eq("id", userId)
      .single();
```

**Step 3: Update realtime subscription payload mapping (lines 122-131)**

Replace the `setProfile()` call inside the realtime handler:

```typescript
          setProfile({
            first_name: (updated.first_name as string) ?? null,
            last_name: (updated.last_name as string) ?? null,
            avatar_url: updated.avatar_url
              ? resolveLocalUrl(updated.avatar_url as string)
              : null,
            role: (updated.role as string) ?? "user",
            onboarding_completed_at:
              (updated.onboarding_completed_at as string) ?? null,
            status: (updated.status as string) ?? "active",
            suspended_reason: (updated.suspended_reason as string) ?? null,
          });
```

**Step 4: Commit**

```bash
git add apps/mobile/providers/auth-provider.tsx
git commit -m "feat(mobile): add status and suspended_reason to Profile type and realtime sync"
```

---

### Task 5: Create Mobile Suspended Overlay

**Files:**
- Create: `apps/mobile/components/suspended-overlay.tsx`
- Modify: `apps/mobile/app/(app)/_layout.tsx`

A full-screen absolute overlay that renders on top of the `<Slot />` when `profile.status === 'suspended'`. The `<Slot />` keeps rendering underneath (Expo Router requirement). Uses the mobile UI standards from `apps/mobile/UI_STANDARDS.md`.

**Step 1: Create the overlay component**

Create `apps/mobile/components/suspended-overlay.tsx`:

```tsx
import { View, Text, Pressable } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useThemeColor } from "@/hooks/use-theme-color";
import { supabase } from "@/lib/supabase";
import { APP_NAME } from "@procraft/shared";

interface SuspendedOverlayProps {
  reason?: string | null;
}

export function SuspendedOverlay({ reason }: SuspendedOverlayProps) {
  const destructiveColor = useThemeColor("destructive");
  const mutedForegroundColor = useThemeColor("mutedForeground");

  return (
    <View className="absolute inset-0 z-50 flex-1 items-center justify-center bg-background px-6">
      <View className="w-full max-w-sm items-center space-y-6">
        <View className="size-16 items-center justify-center rounded-full bg-destructive/10">
          <Feather name="shield-off" size={32} color={destructiveColor} />
        </View>

        <View className="items-center gap-2">
          <Text className="text-3xl font-bold text-foreground">
            Account Suspended
          </Text>
          <Text className="text-center text-sm text-muted-foreground">
            Your {APP_NAME} account has been suspended. You won&apos;t be able
            to access any features until your account is reactivated.
          </Text>
        </View>

        {reason ? (
          <View className="w-full rounded-lg border border-border bg-muted/50 p-4">
            <Text className="mb-1 text-sm font-medium text-muted-foreground">
              Reason
            </Text>
            <Text className="text-sm text-foreground">{reason}</Text>
          </View>
        ) : null}

        <Text className="text-center text-sm text-muted-foreground">
          If you believe this is a mistake, please contact an administrator.
        </Text>

        <Pressable
          onPress={() => supabase.auth.signOut()}
          className="flex-row items-center justify-center gap-2 rounded-lg border border-border px-6 py-3 active:opacity-80"
        >
          <Feather name="log-out" size={18} color={mutedForegroundColor} />
          <Text className="text-sm font-medium text-foreground">Sign Out</Text>
        </Pressable>
      </View>
    </View>
  );
}
```

**Step 2: Add the overlay to the (app) layout**

Modify `apps/mobile/app/(app)/_layout.tsx`. Import `useAuth` and `SuspendedOverlay`, render the overlay on top of `<Slot />` when suspended:

```tsx
import { useEffect } from "react";
import { View } from "react-native";
import { Slot, useRouter } from "expo-router";
import Constants, { ExecutionEnvironment } from "expo-constants";
import { useAuth } from "@/providers/auth-provider";
import { SuspendedOverlay } from "@/components/suspended-overlay";

export default function AppLayout() {
  const router = useRouter();
  const { profile } = useAuth();
  const isSuspended = profile?.status === "suspended";

  useEffect(() => {
    // Don't set up notification listeners in Expo Go (crashes on Android)
    const isExpoGo =
      Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
    if (isExpoGo) return;

    let Notifications: typeof import("expo-notifications") | null = null;
    try {
      Notifications = require("expo-notifications");
    } catch {
      return;
    }
    if (!Notifications) return;

    // Handle notification taps when app is already running
    const subscription =
      Notifications.addNotificationResponseReceivedListener((response) => {
        const data = response.notification.request.content.data;
        if (data?.action_url && typeof data.action_url === "string") {
          router.push(data.action_url as any);
        } else {
          router.push("/(app)/(tabs)/notifications");
        }
      });

    // Handle case where app was launched by tapping a notification
    Notifications.getLastNotificationResponseAsync().then((response) => {
      if (response) {
        const data = response.notification.request.content.data;
        if (data?.action_url && typeof data.action_url === "string") {
          router.push(data.action_url as any);
        } else {
          router.push("/(app)/(tabs)/notifications");
        }
      }
    });

    return () => subscription.remove();
  }, [router]);

  return (
    <View className="flex-1">
      <Slot />
      {isSuspended && (
        <SuspendedOverlay reason={profile?.suspended_reason} />
      )}
    </View>
  );
}
```

**Step 3: Commit**

```bash
git add apps/mobile/components/suspended-overlay.tsx apps/mobile/app/\(app\)/_layout.tsx
git commit -m "feat(mobile): add suspended overlay with real-time enforcement"
```

---

### Task 6: Manual End-to-End Testing

**Files:** None (testing only)

**Step 1: Start the dev servers**

Run: `npm run dev:web` (in one terminal) and ensure local Supabase is running (`npx supabase start`).

**Step 2: Test web suspension flow**

1. Sign in as a regular user in one browser
2. Sign in as an admin in another browser/incognito
3. As admin, go to Admin → Users → select the regular user → Suspend
4. Verify: the regular user's browser immediately shows the suspended page (real-time guard)
5. Verify: the sidebar is still visible but clicking any nav link redirects back to `/dashboard/suspended`
6. Verify: the suspension reason is displayed (if one was provided)
7. Verify: the sign out button works

**Step 3: Test web unsuspension flow**

1. As admin, unsuspend the user
2. Verify: the suspended user's browser immediately redirects to `/dashboard` (real-time guard)
3. Verify: navigation works normally again

**Step 4: Test web page refresh while suspended**

1. Suspend the user again
2. Have the suspended user refresh the page
3. Verify: proxy redirects to `/dashboard/suspended`

**Step 5: Test mobile suspension flow**

1. Start the mobile dev server (`npm run dev:mobile`)
2. Sign in as a regular user on mobile
3. As admin (on web), suspend the mobile user
4. Verify: the suspended overlay appears immediately over the app
5. Verify: the sign out button works
6. As admin, unsuspend the user
7. Verify: the overlay disappears immediately

**Step 6: Final commit**

```bash
git add -A
git commit -m "feat: suspended user experience with real-time enforcement on web and mobile"
```
