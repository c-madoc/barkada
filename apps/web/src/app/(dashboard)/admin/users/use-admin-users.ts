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

// Fields from the profiles table that map to AdminUser properties.
const FIELD_MAP: Record<string, keyof AdminUser> = {
  first_name: "first_name",
  last_name: "last_name",
  avatar_url: "avatar_url",
  role: "role",
  status: "status",
  suspended_reason: "suspended_reason",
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

  // Re-seed store from server-rendered data on pagination/sort/filter changes.
  useEffect(() => {
    setState({ users: initial, seeded: true });
  }, [initial]);

  // Manage the shared subscription lifecycle via ref-counting.
  // Runs once on mount, cleans up on unmount — independent of seeding.
  useEffect(() => {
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
  }, []);

  // Before the store is seeded, use initial data directly.
  // This avoids hydration mismatch (server snapshot is DEFAULT with empty array).
  if (!snap.seeded) {
    return initial;
  }

  return snap.users;
}
