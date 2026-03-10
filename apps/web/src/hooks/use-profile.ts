"use client";

import { useEffect, useCallback, useSyncExternalStore } from "react";
import { createClient } from "@/lib/supabase/client";
import type { RealtimeChannel } from "@supabase/supabase-js";

const supabase = createClient();

// ---------------------------------------------------------------------------
// Shared profile store — singleton so AppSidebar, MobileNav, and ProfileForm
// share one Realtime subscription via ref-counting (same pattern as
// use-notifications.ts).
// ---------------------------------------------------------------------------

type ProfileData = {
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
  role: string;
};

type ProfileState = ProfileData & { loaded: boolean };

const DEFAULT: ProfileState = {
  firstName: "",
  lastName: "",
  avatarUrl: null,
  role: "user",
  loaded: false,
};

// Use DEFAULT reference directly so getSnapshot() === getServerSnapshot()
// during initial hydration (avoids React 19 synchronous re-render).
let state: ProfileState = DEFAULT;
let listeners: Set<() => void> = new Set();
let activeUserId: string | undefined;
let activeChannel: RealtimeChannel | null = null;
let subscriberCount = 0;

function getSnapshot(): ProfileState {
  return state;
}

function getServerSnapshot(): ProfileState {
  return DEFAULT;
}

function emit() {
  listeners.forEach((l) => l());
}

function setState(next: Partial<ProfileState>) {
  state = { ...state, ...next };
  emit();
}

async function subscribeRealtime(userId: string) {
  // Wait for the browser-side auth session to be loaded from cookies.
  // Without this guard the Realtime WebSocket connects with no JWT,
  // auth.uid() is NULL and RLS silently filters out every event.
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return;

  if (activeChannel && activeUserId === userId) return;

  activeChannel = supabase
    .channel(`profile:${userId}:${Date.now()}`)
    .on(
      "postgres_changes",
      {
        event: "UPDATE",
        schema: "public",
        table: "profiles",
        filter: `id=eq.${userId}`,
      },
      (payload) => {
        const row = payload.new as Record<string, unknown>;
        // Defensive check: only apply events for the subscribed user.
        // Supabase Realtime filters can occasionally leak events for
        // other rows, which would contaminate the singleton store.
        if (row.id !== userId) return;

        // Merge only fields that are actually present in the payload.
        // Without REPLICA IDENTITY FULL, UPDATE events only include
        // changed columns — missing fields would be undefined, and
        // fallback defaults (e.g. role → "user") would overwrite the
        // real values, corrupting the store.
        const patch: Partial<ProfileState> = {};
        if ("first_name" in row) patch.firstName = (row.first_name as string) ?? "";
        if ("last_name" in row) patch.lastName = (row.last_name as string) ?? "";
        if ("avatar_url" in row) patch.avatarUrl = (row.avatar_url as string) ?? null;
        if ("role" in row) patch.role = (row.role as string) ?? "user";

        if (Object.keys(patch).length > 0) {
          setState(patch);
        }
      }
    )
    .subscribe((status, err) => {
      if (err) {
        console.error("[profile] Realtime subscription error:", err);
      }
    });

  activeUserId = userId;
}

function unsubscribeRealtime() {
  if (activeChannel) {
    supabase.removeChannel(activeChannel);
    activeChannel = null;
    activeUserId = undefined;
  }
}

// ---------------------------------------------------------------------------
// Public hook — each consumer reads from the shared store.
// Pass `initial` from server-rendered props to seed the store on first mount.
// ---------------------------------------------------------------------------

export function useProfile(
  userId: string | undefined,
  initial?: ProfileData
) {
  const snap = useSyncExternalStore(
    useCallback((cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    }, []),
    getSnapshot,
    getServerSnapshot,
  );

  // Manage the shared subscription lifecycle via ref-counting.
  // Seeding is done here (not during render) to avoid mutating module state
  // during SSR, which would diverge getSnapshot() from getServerSnapshot()
  // and trigger a React 19 hydration mismatch.
  useEffect(() => {
    if (!userId) return;

    // Seed store from server-rendered props. Always re-seed when initial
    // data is provided — this corrects any contamination from leaked
    // Realtime events (e.g., another user's profile update leaking through
    // the filter and overwriting role/name data in the singleton store).
    if (initial) {
      setState({ ...initial, loaded: true });
    }

    subscriberCount++;

    if (subscriberCount === 1 || activeUserId !== userId) {
      subscribeRealtime(userId);
    }

    return () => {
      subscriberCount--;
      if (subscriberCount === 0) {
        unsubscribeRealtime();
        state = DEFAULT;
      }
    };
  }, [userId]);

  // Before the store is seeded, use initial data directly. This produces
  // the same result on server (getServerSnapshot → DEFAULT, loaded=false)
  // and client hydration (getSnapshot → DEFAULT, loaded=false), so the
  // rendered output matches and no hydration mismatch occurs.
  if (initial && !snap.loaded) {
    return { ...initial, loaded: true };
  }

  return snap;
}
