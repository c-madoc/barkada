# Onboarding Flow Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add a dismissible onboarding checklist modal (web) and bottom sheet (mobile) shown on first login after signup, with admin toggle and activity logging.

**Architecture:** Single `onboarding_completed_at` column on profiles tracks dismissal. Checklist items (email verified, avatar uploaded) are computed from existing data at render time. A database trigger sends a welcome notification on signup. Admin can disable the flow globally via `enable_onboarding` in app_settings.

**Tech Stack:** Supabase (migration + RPC), Next.js 16 server actions, ShadCN Dialog, React Native + @gorhom/bottom-sheet, existing notification system.

**Design Doc:** `docs/plans/2026-02-26-onboarding-design.md`

---

### Task 1: Add `onboarding_completed_at` column to profiles

**Files:**
- Create: `supabase/migrations/<timestamp>_add_onboarding_completed_at.sql`

**Step 1: Write the migration**

```sql
-- Add onboarding_completed_at to profiles
-- NULL = user has not dismissed onboarding, non-NULL = dismissed
ALTER TABLE public.profiles
ADD COLUMN onboarding_completed_at timestamptz;

-- Allow users to update their own onboarding_completed_at
-- (existing RLS policies already allow users to update their own profile row)

COMMENT ON COLUMN public.profiles.onboarding_completed_at IS
  'Timestamp when user dismissed the onboarding checklist. NULL means not yet dismissed.';
```

Apply this migration using the Supabase MCP tool `apply_migration` with name `add_onboarding_completed_at`.

**Step 2: Verify migration applied**

Run SQL to confirm the column exists:
```sql
SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_name = 'profiles' AND column_name = 'onboarding_completed_at';
```

Expected: one row with `timestamptz`, `YES` nullable.

**Step 3: Commit**

```bash
git add supabase/migrations/*_add_onboarding_completed_at.sql
git commit -m "feat(db): add onboarding_completed_at column to profiles"
```

---

### Task 2: Add welcome notification trigger on signup

**Files:**
- Create: `supabase/migrations/<timestamp>_add_welcome_notification_trigger.sql`

**Step 1: Write the migration**

This trigger fires after profile creation (which happens via `handle_new_user` trigger on `auth.users` insert). It sends a welcome notification using the existing `notify_user()` function.

```sql
-- Send a welcome notification when a new profile is created
CREATE OR REPLACE FUNCTION public.handle_welcome_notification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_enabled boolean;
  v_app_name text;
BEGIN
  -- Check if onboarding is enabled
  SELECT (value::text)::boolean INTO v_enabled
  FROM public.app_settings
  WHERE key = 'enable_onboarding';

  -- Default to true if setting doesn't exist yet
  IF v_enabled IS NULL THEN
    v_enabled := true;
  END IF;

  IF NOT v_enabled THEN
    RETURN NEW;
  END IF;

  -- Get app name for the notification
  SELECT value::text INTO v_app_name
  FROM public.app_settings
  WHERE key = 'app_name';

  IF v_app_name IS NULL THEN
    v_app_name := 'the app';
  END IF;

  -- Remove surrounding quotes if present (stored as JSON text)
  v_app_name := trim(both '"' from v_app_name);

  PERFORM notify_user(
    NEW.id,
    'system',
    'Welcome to ' || v_app_name || '!',
    'Complete your profile to get started.',
    '/dashboard',
    '{}'::jsonb
  );

  RETURN NEW;
END;
$$;

CREATE TRIGGER on_profile_created_welcome_notification
  AFTER INSERT ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_welcome_notification();
```

Apply via `apply_migration` with name `add_welcome_notification_trigger`.

**Step 2: Verify trigger exists**

```sql
SELECT trigger_name, event_manipulation, action_timing
FROM information_schema.triggers
WHERE trigger_name = 'on_profile_created_welcome_notification';
```

Expected: one row, `INSERT`, `AFTER`.

**Step 3: Commit**

```bash
git add supabase/migrations/*_add_welcome_notification_trigger.sql
git commit -m "feat(db): add welcome notification trigger on profile creation"
```

---

### Task 3: Add `enable_onboarding` to app settings defaults

**Files:**
- Modify: `apps/web/src/features/admin/settings-defaults.ts`

**Step 1: Add the setting**

Add `enable_onboarding: true` to the Features section of `APP_SETTINGS_DEFAULTS`, after `enable_cookie_consent`:

```ts
  enable_cookie_consent: false,
  enable_onboarding: true,
```

**Step 2: Commit**

```bash
git add apps/web/src/features/admin/settings-defaults.ts
git commit -m "feat(admin): add enable_onboarding to app settings defaults"
```

---

### Task 4: Add onboarding toggle to admin Features settings UI

**Files:**
- Modify: `apps/web/src/features/admin/components/feature-settings-form.tsx`

**Step 1: Add `enable_onboarding` to the interface and feature options**

In the `FeatureSettingsFormProps` interface, add:
```ts
enable_onboarding: boolean;
```

In the `featureOptions` array, add a new entry after the cookie consent one:
```ts
  {
    key: "enable_onboarding" as const,
    label: "Onboarding checklist",
    description: "Show a welcome checklist to new users on their first visit.",
  },
```

**Step 2: Update the admin settings page that passes props to this form**

Find the admin settings page that renders `<FeatureSettingsForm>` (likely `apps/web/src/app/(dashboard)/admin/settings/page.tsx` or similar). Add `enable_onboarding` to the settings object passed as props. Follow the pattern used for the other feature settings — it should already be fetching all app_settings and passing them.

**Step 3: Verify locally**

Visit `/admin/settings`, go to the Features tab, and confirm the "Onboarding checklist" toggle appears. Toggle it and check the toast confirms "Setting updated".

**Step 4: Commit**

```bash
git add apps/web/src/features/admin/components/feature-settings-form.tsx
git add apps/web/src/app/(dashboard)/admin/settings/  # if modified
git commit -m "feat(admin): add onboarding toggle to features settings"
```

---

### Task 5: Create web onboarding feature — server actions

**Files:**
- Create: `apps/web/src/features/onboarding/actions.ts`

**Step 1: Write the server actions**

```ts
"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function getOnboardingStatus() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { show: false, items: { emailVerified: false, avatarUploaded: false } };
  }

  // Check if onboarding is enabled globally
  const { data: setting } = await supabase
    .from("app_settings")
    .select("value")
    .eq("key", "enable_onboarding")
    .single();

  const enabled = setting ? setting.value === true : true;

  if (!enabled) {
    return { show: false, items: { emailVerified: false, avatarUploaded: false } };
  }

  // Get profile to check onboarding status and avatar
  const { data: profile } = await supabase
    .from("profiles")
    .select("onboarding_completed_at, avatar_url")
    .eq("id", user.id)
    .single();

  if (profile?.onboarding_completed_at) {
    return { show: false, items: { emailVerified: true, avatarUploaded: !!profile.avatar_url } };
  }

  return {
    show: true,
    items: {
      emailVerified: !!user.email_confirmed_at,
      avatarUploaded: !!profile?.avatar_url,
    },
  };
}

export async function dismissOnboarding() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Not authenticated" };
  }

  const { error } = await supabase
    .from("profiles")
    .update({ onboarding_completed_at: new Date().toISOString() })
    .eq("id", user.id);

  if (error) {
    return { error: error.message };
  }

  // Log to activity log
  await supabase.rpc("log_activity", {
    p_user_id: user.id,
    p_actor_id: user.id,
    p_category: "onboarding",
    p_action: "dismissed",
    p_description: "User dismissed onboarding checklist",
    p_target_type: "profile",
    p_metadata: {},
    p_ip_address: null,
  });

  revalidatePath("/dashboard");
  return { success: true };
}
```

**Step 2: Commit**

```bash
git add apps/web/src/features/onboarding/actions.ts
git commit -m "feat(onboarding): add server actions for onboarding status and dismiss"
```

---

### Task 6: Create web onboarding dialog component

**Files:**
- Create: `apps/web/src/features/onboarding/onboarding-dialog.tsx`

**Step 1: Write the dialog component**

```tsx
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Circle } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { dismissOnboarding } from "./actions";
import { APP_NAME } from "@/lib/config";

interface OnboardingDialogProps {
  items: {
    emailVerified: boolean;
    avatarUploaded: boolean;
  };
}

export function OnboardingDialog({ items }: OnboardingDialogProps) {
  const [open, setOpen] = useState(true);
  const [dismissing, setDismissing] = useState(false);
  const router = useRouter();

  const checklist = [
    {
      label: "Verify your email",
      done: items.emailVerified,
      action: null,
    },
    {
      label: "Upload a profile photo",
      done: items.avatarUploaded,
      action: "/dashboard/settings/account",
    },
  ];

  const completedCount = checklist.filter((item) => item.done).length;

  async function handleDismiss() {
    setDismissing(true);
    await dismissOnboarding();
    setOpen(false);
  }

  function handleItemClick(action: string | null) {
    if (action) {
      setOpen(false);
      router.push(action);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Welcome to {APP_NAME}!</DialogTitle>
          <DialogDescription>
            Here are a few things to get you started.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3 py-4">
          {checklist.map((item) => (
            <button
              key={item.label}
              className="flex w-full items-center gap-3 rounded-lg border p-3 text-left transition-colors hover:bg-accent disabled:cursor-default"
              onClick={() => handleItemClick(item.action)}
              disabled={item.done || !item.action}
            >
              {item.done ? (
                <Check className="h-5 w-5 shrink-0 text-green-500" />
              ) : (
                <Circle className="h-5 w-5 shrink-0 text-muted-foreground" />
              )}
              <span
                className={
                  item.done
                    ? "text-sm text-muted-foreground line-through"
                    : "text-sm"
                }
              >
                {item.label}
              </span>
            </button>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          {completedCount}/{checklist.length} complete
        </p>
        <DialogFooter>
          <Button onClick={handleDismiss} disabled={dismissing}>
            {dismissing ? "Saving..." : "Got it"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
```

**Step 2: Commit**

```bash
git add apps/web/src/features/onboarding/onboarding-dialog.tsx
git commit -m "feat(onboarding): add onboarding dialog component"
```

---

### Task 7: Integrate onboarding dialog into dashboard page

**Files:**
- Modify: `apps/web/src/app/(dashboard)/dashboard/page.tsx`

**Step 1: Add onboarding to the dashboard page**

The dashboard page is a server component. Fetch onboarding status server-side, then conditionally render the client dialog. Update the existing dashboard page to:

1. Import `getOnboardingStatus` from `@/features/onboarding/actions`
2. Import `OnboardingDialog` from `@/features/onboarding/onboarding-dialog`
3. Call `getOnboardingStatus()` after the existing profile fetch
4. Conditionally render `<OnboardingDialog items={onboarding.items} />` when `onboarding.show` is true

The updated page should look like:

```tsx
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { getOnboardingStatus } from "@/features/onboarding/actions";
import { OnboardingDialog } from "@/features/onboarding/onboarding-dialog";

export default async function DashboardPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/auth");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("first_name, last_name")
    .eq("id", user.id)
    .single();

  const displayName = profile?.first_name
    ? `${profile.first_name} ${profile.last_name ?? ""}`.trim()
    : user.email;

  const onboarding = await getOnboardingStatus();

  return (
    <div>
      <div className="hidden md:block">
        <h1 className="text-3xl font-bold">Welcome, {displayName}</h1>
        <p className="mt-2 text-muted-foreground">
          This is your dashboard. Start building something great.
        </p>
      </div>
      {onboarding.show && <OnboardingDialog items={onboarding.items} />}
    </div>
  );
}
```

**Step 2: Verify locally**

1. Start the web app: `npm run dev:web`
2. Sign up a new user (or clear `onboarding_completed_at` for an existing user)
3. Log in and navigate to `/dashboard`
4. Confirm the onboarding dialog appears
5. Confirm "Verify your email" shows as checked (green)
6. Confirm "Upload a profile photo" is clickable and navigates to `/dashboard/settings/account`
7. Click "Got it" — dialog closes and doesn't appear on refresh

**Step 3: Commit**

```bash
git add apps/web/src/app/(dashboard)/dashboard/page.tsx
git commit -m "feat(onboarding): integrate onboarding dialog into dashboard page"
```

---

### Task 8: Update mobile auth provider to include `onboarding_completed_at`

**Files:**
- Modify: `apps/mobile/providers/auth-provider.tsx`

**Step 1: Add `onboarding_completed_at` to the Profile type and query**

In the `Profile` type, add:
```ts
onboarding_completed_at: string | null;
```

In the `fetchProfile` function, update the select to include the new column:
```ts
.select("first_name, last_name, avatar_url, role, onboarding_completed_at")
```

**Step 2: Commit**

```bash
git add apps/mobile/providers/auth-provider.tsx
git commit -m "feat(mobile): include onboarding_completed_at in profile fetch"
```

---

### Task 9: Create mobile onboarding bottom sheet

**Files:**
- Create: `apps/mobile/components/onboarding-sheet.tsx`

**Step 1: Write the onboarding bottom sheet component**

Follow the pattern from `user-detail-sheet.tsx` — use `@gorhom/bottom-sheet`, `forwardRef`, snap points.

```tsx
import { forwardRef, useCallback, useMemo, useState } from "react";
import { View, Text, Pressable, ActivityIndicator } from "react-native";
import { useRouter } from "expo-router";
import { useColorScheme } from "nativewind";
import BottomSheet, { BottomSheetView } from "@gorhom/bottom-sheet";
import { Ionicons } from "@expo/vector-icons";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/providers/auth-provider";
import { APP_NAME } from "@procraft/shared";

export const OnboardingSheet = forwardRef<BottomSheet>(
  function OnboardingSheet(_props, ref) {
    const { colorScheme } = useColorScheme();
    const isDark = colorScheme === "dark";
    const { user, profile, refreshProfile } = useAuth();
    const router = useRouter();
    const [dismissing, setDismissing] = useState(false);

    const snapPoints = useMemo(() => ["45%"], []);

    const emailVerified = !!user?.email_confirmed_at;
    const avatarUploaded = !!profile?.avatar_url;
    const completedCount = [emailVerified, avatarUploaded].filter(Boolean).length;

    const handleDismiss = useCallback(async () => {
      if (!user) return;
      setDismissing(true);

      await supabase
        .from("profiles")
        .update({ onboarding_completed_at: new Date().toISOString() })
        .eq("id", user.id);

      // Log activity
      await supabase.rpc("log_activity", {
        p_user_id: user.id,
        p_actor_id: user.id,
        p_category: "onboarding",
        p_action: "dismissed",
        p_description: "User dismissed onboarding checklist",
        p_target_type: "profile",
        p_metadata: {},
        p_ip_address: null,
      });

      await refreshProfile();
      setDismissing(false);

      if (ref && "current" in ref && ref.current) {
        ref.current.close();
      }
    }, [user, ref, refreshProfile]);

    const checklist = [
      {
        label: "Verify your email",
        done: emailVerified,
        onPress: null,
      },
      {
        label: "Upload a profile photo",
        done: avatarUploaded,
        onPress: () => {
          if (ref && "current" in ref && ref.current) {
            ref.current.close();
          }
          router.push("/(app)/(tabs)/you/edit-profile");
        },
      },
    ];

    return (
      <BottomSheet
        ref={ref}
        index={0}
        snapPoints={snapPoints}
        enablePanDownToClose={false}
        backgroundStyle={{
          backgroundColor: isDark ? "#1c1c1e" : "#ffffff",
        }}
        handleIndicatorStyle={{
          backgroundColor: isDark ? "#636366" : "#d1d5db",
        }}
      >
        <BottomSheetView style={{ flex: 1, paddingHorizontal: 24, paddingTop: 8 }}>
          <Text
            style={{
              fontSize: 22,
              fontWeight: "700",
              color: isDark ? "#f5f5f5" : "#111",
              marginBottom: 4,
            }}
          >
            Welcome to {APP_NAME}!
          </Text>
          <Text
            style={{
              fontSize: 14,
              color: isDark ? "#8e8e93" : "#6b7280",
              marginBottom: 20,
            }}
          >
            Here are a few things to get you started.
          </Text>

          {checklist.map((item) => (
            <Pressable
              key={item.label}
              onPress={item.done ? undefined : (item.onPress ?? undefined)}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                paddingVertical: 14,
                paddingHorizontal: 12,
                borderRadius: 10,
                borderWidth: 1,
                borderColor: isDark ? "#3a3a3c" : "#e5e7eb",
                marginBottom: 10,
                opacity: item.done ? 0.6 : 1,
              }}
            >
              <Ionicons
                name={item.done ? "checkmark-circle" : "ellipse-outline"}
                size={22}
                color={item.done ? "#22c55e" : isDark ? "#8e8e93" : "#9ca3af"}
              />
              <Text
                style={{
                  fontSize: 15,
                  color: isDark ? "#f5f5f5" : "#111",
                  textDecorationLine: item.done ? "line-through" : "none",
                }}
              >
                {item.label}
              </Text>
            </Pressable>
          ))}

          <Text
            style={{
              fontSize: 12,
              color: isDark ? "#8e8e93" : "#9ca3af",
              marginTop: 4,
              marginBottom: 16,
            }}
          >
            {completedCount}/2 complete
          </Text>

          <Pressable
            onPress={handleDismiss}
            disabled={dismissing}
            style={{
              backgroundColor: isDark ? "#0a84ff" : "#111",
              borderRadius: 10,
              paddingVertical: 14,
              alignItems: "center",
              opacity: dismissing ? 0.6 : 1,
            }}
          >
            {dismissing ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={{ color: "#fff", fontSize: 16, fontWeight: "600" }}>
                Got it
              </Text>
            )}
          </Pressable>
        </BottomSheetView>
      </BottomSheet>
    );
  }
);
```

**Step 2: Commit**

```bash
git add apps/mobile/components/onboarding-sheet.tsx
git commit -m "feat(mobile): add onboarding bottom sheet component"
```

---

### Task 10: Integrate onboarding sheet into mobile Home tab

**Files:**
- Modify: `apps/mobile/app/(app)/(tabs)/index.tsx`

**Step 1: Add the onboarding sheet to the Home tab**

Import and conditionally render the `OnboardingSheet` when `profile.onboarding_completed_at` is null. Use a ref to control the bottom sheet.

```tsx
import { useRef } from "react";
import { View, Text } from "react-native";
import { useAuth } from "@/providers/auth-provider";
import { SafeAreaView } from "react-native-safe-area-context";
import BottomSheet from "@gorhom/bottom-sheet";
import { OnboardingSheet } from "@/components/onboarding-sheet";

export default function HomeScreen() {
  const { profile } = useAuth();
  const displayName = profile?.first_name || "there";
  const sheetRef = useRef<BottomSheet>(null);

  const showOnboarding = profile && !profile.onboarding_completed_at;

  return (
    <SafeAreaView className="flex-1 bg-background" edges={["top"]}>
      <View className="flex-1 px-6 pt-4">
        <Text className="text-2xl font-bold text-foreground">Dashboard</Text>
        <Text className="mt-1 text-base text-muted-foreground">
          Welcome, {displayName}
        </Text>
      </View>
      {showOnboarding && <OnboardingSheet ref={sheetRef} />}
    </SafeAreaView>
  );
}
```

**Step 2: Verify on mobile**

1. Start mobile dev: `npm run dev:mobile`
2. Sign up a new user or clear `onboarding_completed_at` for existing
3. Log in — Home tab should show the onboarding bottom sheet
4. Tap "Upload a profile photo" — navigates to edit-profile
5. Tap "Got it" — sheet closes, doesn't reappear on tab revisit

**Step 3: Commit**

```bash
git add apps/mobile/app/(app)/(tabs)/index.tsx
git commit -m "feat(mobile): integrate onboarding sheet into Home tab"
```

---

### Task 11: Add contextual CLAUDE.md for onboarding feature

**Files:**
- Create: `apps/web/src/features/onboarding/CLAUDE.md`

**Step 1: Write the CLAUDE.md**

```markdown
# Onboarding Feature

## Overview

Dismissible onboarding checklist shown as a modal dialog on the user's first dashboard visit.

## Architecture

- **State:** `profiles.onboarding_completed_at` — NULL = show, non-NULL = dismissed
- **Admin toggle:** `enable_onboarding` in `app_settings` (default true)
- **Checklist items:** Computed from existing data (email_confirmed_at, avatar_url), not stored separately
- **Welcome notification:** Database trigger `on_profile_created_welcome_notification` sends system notification on signup

## Files

- `actions.ts` — Server actions: `getOnboardingStatus()`, `dismissOnboarding()`
- `onboarding-dialog.tsx` — ShadCN Dialog component rendered on dashboard page

## Patterns

- Dialog opens automatically when `show` is true (controlled via `open` state initialized to `true`)
- Dismiss calls server action which sets `onboarding_completed_at` and logs to activity_log
- Checklist items link to relevant settings pages (e.g., avatar upload)

## Mobile Counterpart

- `apps/mobile/components/onboarding-sheet.tsx` — Bottom sheet on Home tab
- Uses `@gorhom/bottom-sheet` with same logic (check `profile.onboarding_completed_at`)
```

**Step 2: Commit**

```bash
git add apps/web/src/features/onboarding/CLAUDE.md
git commit -m "docs: add CLAUDE.md for onboarding feature"
```

---

### Task 12: Update root CLAUDE.md and roadmap

**Files:**
- Modify: `CLAUDE.md` (root)
- Modify: `docs/plans/2026-02-26-future-features-roadmap.md`

**Step 1: Add Onboarding section to root CLAUDE.md**

Add after the Notifications section:

```markdown
## Onboarding

Dismissible checklist modal/sheet shown on first login:

- **Database:** `profiles.onboarding_completed_at` — NULL = show onboarding, non-NULL = dismissed
- **Admin toggle:** `enable_onboarding` in `app_settings`
- **Checklist items:** Computed (email verified + avatar uploaded), not stored
- **Web:** ShadCN Dialog on dashboard page (`apps/web/src/features/onboarding/`)
- **Mobile:** Bottom sheet on Home tab (`apps/mobile/components/onboarding-sheet.tsx`)
- **Welcome notification:** DB trigger `on_profile_created_welcome_notification` sends system notification on signup
- **Activity logging:** Dismiss logged to `activity_log` with category `onboarding`
```

**Step 2: Update roadmap status**

In `docs/plans/2026-02-26-future-features-roadmap.md`, change the Onboarding Flow entry:
- `**Status:** Not started` → `**Status:** Complete`

**Step 3: Commit**

```bash
git add CLAUDE.md docs/plans/2026-02-26-future-features-roadmap.md
git commit -m "docs: update root CLAUDE.md and roadmap with onboarding system"
```

---

## Execution Order Summary

| Task | What | Platform |
|------|------|----------|
| 1 | Add `onboarding_completed_at` column | Database |
| 2 | Add welcome notification trigger | Database |
| 3 | Add `enable_onboarding` to settings defaults | Web |
| 4 | Add onboarding toggle to admin Features UI | Web |
| 5 | Create onboarding server actions | Web |
| 6 | Create onboarding dialog component | Web |
| 7 | Integrate dialog into dashboard page | Web |
| 8 | Update mobile auth provider with new field | Mobile |
| 9 | Create mobile onboarding bottom sheet | Mobile |
| 10 | Integrate sheet into Home tab | Mobile |
| 11 | Add onboarding CLAUDE.md | Docs |
| 12 | Update root CLAUDE.md and roadmap | Docs |

Tasks 1-2 are prerequisites for everything else. Tasks 3-7 (web) and 8-10 (mobile) can be done in parallel after the DB tasks. Tasks 11-12 are final documentation.
