# Real-time `allow_signups` Toggle — Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Make the auth page swap between signup and waitlist forms in real-time when an admin toggles the `allow_signups` setting.

**Architecture:** Subscribe to Supabase Realtime `postgres_changes` on the `app_settings` table (filtered to `key=eq.allow_signups`) from both web and mobile auth pages. No auth wait needed — the anon key provides sufficient RLS access for this unauthenticated page.

**Tech Stack:** Supabase Realtime, React state, existing `createClient` utilities

---

### Task 1: Web — Add real-time subscription to `AuthPanel`

**Files:**
- Modify: `apps/web/src/features/auth/components/auth-panel.tsx`

**Step 1: Add `createClient` import and state**

At the top of the file, add the Supabase client import:

```tsx
import { createClient } from "@/lib/supabase/client";
```

Inside the `AuthPanel` component, convert `signupsEnabled` from a static prop to reactive state:

```tsx
const [signupsEnabled, setSignupsEnabled] = useState(
  signupsEnabledProp ?? true
);
```

Rename the prop in the destructuring from `signupsEnabled` to `signupsEnabled: signupsEnabledProp = true`:

```tsx
export function AuthPanel({
  message,
  mode,
  inviteToken,
  inviteEmail,
  signupsEnabled: signupsEnabledProp = true,
  waitlistToken,
  waitlistEntry,
}: {
  // ... types stay the same
}) {
```

**Step 2: Add the Realtime subscription useEffect**

Add after the existing `useEffect(() => setMounted(true), [])`:

```tsx
// Subscribe to real-time changes to allow_signups setting
useEffect(() => {
  const supabase = createClient();
  const channel = supabase
    .channel(`allow-signups:${Date.now()}`)
    .on(
      "postgres_changes",
      {
        event: "UPDATE",
        schema: "public",
        table: "app_settings",
        filter: "key=eq.allow_signups",
      },
      (payload) => {
        const newValue = (payload.new as { value: boolean }).value;
        setSignupsEnabled(newValue === true);
      }
    )
    .subscribe((status, err) => {
      if (err) console.error("[allow-signups] Realtime error:", err);
    });

  return () => {
    supabase.removeChannel(channel);
  };
}, []);
```

**Step 3: Remove the default value from the existing `signupsEnabled` destructuring**

The old code has `signupsEnabled = true` as a default in the destructuring. Now that we renamed it to `signupsEnabledProp`, the default moves to the `useState` initializer (already done in Step 1).

**Step 4: Verify manually**

1. Run `npm run dev:web` and open `/auth` in the browser
2. Open Supabase Studio at `http://127.0.0.1:54323` → `app_settings` table
3. Toggle the `allow_signups` row's `value` between `true` and `false`
4. Confirm the auth page swaps between signup form and waitlist form without refresh
5. Verify the sliding overlay panel text also updates ("Join Waitlist" vs "Sign Up")

**Step 5: Commit**

```bash
git add apps/web/src/features/auth/components/auth-panel.tsx
git commit -m "feat: add real-time allow_signups toggle to web auth page"
```

---

### Task 2: Mobile — Add real-time subscription to sign-up screen

**Files:**
- Modify: `apps/mobile/app/(auth)/sign-up.tsx`

**Step 1: Add Realtime subscription inside the existing useEffect**

Replace the existing `useEffect` that fetches `allow_signups` (lines 36-47) with one that both fetches and subscribes:

```tsx
useEffect(() => {
  // Initial fetch
  async function checkSignups() {
    const { data } = await supabase
      .from("app_settings")
      .select("value")
      .eq("key", "allow_signups")
      .single();
    // If the setting doesn't exist, default to signups enabled
    setSignupsEnabled(data?.value === true || data === null);
  }
  checkSignups();

  // Real-time subscription for changes
  const channel = supabase
    .channel(`allow-signups:${Date.now()}`)
    .on(
      "postgres_changes",
      {
        event: "UPDATE",
        schema: "public",
        table: "app_settings",
        filter: "key=eq.allow_signups",
      },
      (payload) => {
        const newValue = (payload.new as { value: boolean }).value;
        setSignupsEnabled(newValue === true);
      }
    )
    .subscribe((status, err) => {
      if (err) console.error("[allow-signups] Realtime error:", err);
    });

  return () => {
    supabase.removeChannel(channel);
  };
}, []);
```

**Step 2: Verify manually**

1. Run `npm run dev:mobile` and navigate to the sign-up screen
2. Toggle `allow_signups` in Supabase Studio
3. Confirm the screen swaps between signup form and waitlist form without navigating away

**Step 3: Commit**

```bash
git add apps/mobile/app/(auth)/sign-up.tsx
git commit -m "feat: add real-time allow_signups toggle to mobile sign-up screen"
```
