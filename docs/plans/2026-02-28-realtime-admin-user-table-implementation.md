# Realtime Admin User Table Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Make the admin user management table update in real-time when any user's profile changes (name, avatar, role, status).

**Architecture:** Create a `useAdminUsers` hook using the singleton store + `useSyncExternalStore` pattern (matching `use-notifications.ts`, `use-profile.ts`). The hook subscribes to `profiles` table UPDATE events via Supabase Realtime and patches rows currently visible in the table. `last_seen`-only changes are filtered out.

**Tech Stack:** React 19 `useSyncExternalStore`, Supabase Realtime `postgres_changes`, Next.js 16 App Router

**Design doc:** `docs/plans/2026-02-28-realtime-admin-user-table-design.md`

---

### Task 1: Create `useAdminUsers` hook

**Files:**
- Create: `apps/web/src/app/(dashboard)/admin/users/use-admin-users.ts`

**Reference files (read these first for patterns):**
- `apps/web/src/hooks/use-profile.ts` — singleton store + defensive field-checking pattern
- `apps/web/src/features/notifications/use-notifications.ts` — ref-counting lifecycle pattern
- `apps/web/src/features/admin/types.ts` — `AdminUser` type definition

**Step 1: Create the hook file**

Create `apps/web/src/app/(dashboard)/admin/users/use-admin-users.ts` with this implementation:

```ts
"use client";

import { useEffect, useCallback, useSyncExternalStore } from "react";
import { createClient } from "@/lib/supabase/client";
import type { AdminUser } from "@/features/admin/types";
import type { RealtimeChannel } from "@supabase/supabase-js";

const supabase = createClient();

// ---------------------------------------------------------------------------
// Shared admin-users store — singleton so the UserTable component gets live
// updates from Supabase Realtime. Uses the same pattern as use-profile.ts
// and use-notifications.ts: useSyncExternalStore + ref-counting lifecycle.
// ---------------------------------------------------------------------------

type AdminUsersState = {
  users: AdminUser[];
  seeded: boolean;
};

const DEFAULT: AdminUsersState = { users: [], seeded: false };

let state: AdminUsersState = DEFAULT;
let listeners: Set<() => void> = new Set();
let activeChannel: RealtimeChannel | null = null;
let subscriberCount = 0;

function getSnapshot(): AdminUsersState {
  return state;
}

function getServerSnapshot(): AdminUsersState {
  return DEFAULT;
}

function emit() {
  listeners.forEach((l) => l());
}

function setState(next: Partial<AdminUsersState>) {
  state = { ...state, ...next };
  emit();
}

// Fields that indicate a "noise-only" update (no meaningful change).
// If an UPDATE event only changes these fields, skip patching.
const NOISE_FIELDS = new Set(["last_seen", "updated_at"]);

// Fields from the profiles table that map to AdminUser properties.
const FIELD_MAP: Record<string, keyof AdminUser> = {
  first_name: "first_name",
  last_name: "last_name",
  avatar_url: "avatar_url",
  role: "role",
  status: "status",
};

function isNoiseOnly(row: Record<string, unknown>, old: Record<string, unknown>): boolean {
  // Compare old vs new — if only noise fields differ, skip.
  // With REPLICA IDENTITY FULL, both old and new contain all columns.
  for (const key of Object.keys(FIELD_MAP)) {
    if (key in row && key in old && row[key] !== old[key]) {
      return false; // A meaningful field changed
    }
  }
  return true;
}

function patchUser(row: Record<string, unknown>) {
  const userId = row.id as string;
  const idx = state.users.findIndex((u) => u.id === userId);
  if (idx === -1) return; // User not on current page — ignore

  // Defensive field-checking: only patch fields present in the payload.
  const patch: Partial<AdminUser> = {};
  for (const [dbField, userField] of Object.entries(FIELD_MAP)) {
    if (dbField in row) {
      (patch as Record<string, unknown>)[userField] = row[dbField] ?? null;
    }
  }

  if (Object.keys(patch).length === 0) return;

  const updated = [...state.users];
  updated[idx] = { ...updated[idx], ...patch };
  setState({ users: updated });
}

async function subscribeRealtime() {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return;

  if (activeChannel) return;

  activeChannel = supabase
    .channel(`admin-users:${Date.now()}`)
    .on(
      "postgres_changes",
      {
        event: "UPDATE",
        schema: "public",
        table: "profiles",
      },
      (payload) => {
        const row = payload.new as Record<string, unknown>;
        const old = payload.old as Record<string, unknown>;

        // Skip noise-only updates (last_seen, updated_at)
        if (isNoiseOnly(row, old)) return;

        patchUser(row);
      }
    )
    .subscribe((status, err) => {
      if (err) {
        console.error("[admin-users] Realtime subscription error:", err);
      }
    });
}

function unsubscribeRealtime() {
  if (activeChannel) {
    supabase.removeChannel(activeChannel);
    activeChannel = null;
  }
}

// ---------------------------------------------------------------------------
// Public hook — call from UserTable with the server-fetched users array.
// Re-seeds the store whenever `initial` changes (pagination/sort/filter).
// ---------------------------------------------------------------------------

export function useAdminUsers(initial: AdminUser[]): AdminUser[] {
  const snap = useSyncExternalStore(
    useCallback((cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    }, []),
    getSnapshot,
    getServerSnapshot
  );

  useEffect(() => {
    // Re-seed store from server-rendered data. This runs on every
    // pagination/sort/filter change since `initial` is a new array ref.
    setState({ users: initial, seeded: true });

    subscriberCount++;

    if (subscriberCount === 1) {
      subscribeRealtime();
    }

    return () => {
      subscriberCount--;
      if (subscriberCount === 0) {
        unsubscribeRealtime();
        state = DEFAULT;
      }
    };
  }, [initial]);

  // Before the store is seeded, use initial data directly.
  // This avoids hydration mismatch (server snapshot is DEFAULT with empty array).
  if (!snap.seeded) {
    return initial;
  }

  return snap.users;
}
```

**Key design details:**
- No filter on `id=eq.X` — subscribes to ALL profiles UPDATE events (admin sees all users)
- `isNoiseOnly()` compares old vs new for meaningful fields — if none changed, skips the patch
- `patchUser()` finds user by ID in current page array — if not found, event is ignored (user not on current page)
- Re-seeds store from `initial` prop on every render (pagination/sort/filter changes pass new server data)
- Same auth-await, ref-counting, and `useSyncExternalStore` patterns as existing hooks

**Step 2: Verify no compilation errors**

Run: `cd apps/web && npx next build --no-lint 2>&1 | head -30` (or just check TypeScript):
```bash
cd apps/web && npx tsc --noEmit --pretty 2>&1 | grep -i "use-admin-users" || echo "No errors"
```

**Step 3: Commit**

```bash
git add apps/web/src/app/\(dashboard\)/admin/users/use-admin-users.ts
git commit -m "feat(admin): add useAdminUsers realtime hook for user table"
```

---

### Task 2: Wire hook into UserTable component

**Files:**
- Modify: `apps/web/src/app/(dashboard)/admin/users/user-table.tsx`

**Step 1: Import the hook and consume it**

At the top of `user-table.tsx`, add the import:

```ts
import { useAdminUsers } from "./use-admin-users";
```

**Step 2: Replace direct `users` prop usage with hook output**

Inside the `UserTable` component, right after the existing state declarations (line ~90, after `const [selectedUserId, setSelectedUserId] = ...`), add:

```ts
const liveUsers = useAdminUsers(users);
```

Then replace every reference to `users` in the JSX/logic with `liveUsers`:

1. `users.map((user) =>` → `liveUsers.map((user) =>`  (line ~267)
2. `users.length === 0` → `liveUsers.length === 0`  (line ~314)
3. `users.find((u) => u.id === userId)` → `liveUsers.find((u) => u.id === userId)` in `getUserForAction` (line ~248)

**Do NOT change** the `UserTableProps` interface or function signature — `users` still arrives as a prop and feeds into the hook as `initial`.

**Step 3: Verify no compilation errors**

```bash
cd apps/web && npx tsc --noEmit --pretty 2>&1 | grep -i "user-table\|use-admin-users" || echo "No errors"
```

**Step 4: Manual test**

1. Start the dev server: `npm run dev:web`
2. Open `/admin/users` in the browser
3. In a separate tab or Supabase Studio, update a user's `first_name` or `role`
4. Verify the table row updates without page refresh
5. Verify that opening the detail panel still works correctly

**Step 5: Commit**

```bash
git add apps/web/src/app/\(dashboard\)/admin/users/user-table.tsx
git commit -m "feat(admin): wire useAdminUsers hook into user table for live updates"
```
