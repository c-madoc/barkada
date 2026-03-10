"use client";

import { useEffect, useCallback, useSyncExternalStore } from "react";
import { createClient } from "@/lib/supabase/client";
import type { RealtimeChannel } from "@supabase/supabase-js";

const supabase = createClient();

// ---------------------------------------------------------------------------
// Invite types — matches the invites table columns returned by a basic select
// ---------------------------------------------------------------------------

export interface Invite {
  id: string;
  token?: string;
  invited_by: string;
  email: string;
  role: string;
  status: string;
  accepted_by: string | null;
  expires_at: string;
  accepted_at: string | null;
  created_at: string;
}

export interface InviteStats {
  used: number;
  limit: number;
  remaining: number;
  period_days: number;
  accepted_total: number;
}

// ---------------------------------------------------------------------------
// Shared invite store — singleton so the InviteForm and InviteTable share one
// Realtime subscription via ref-counting and useSyncExternalStore.
// ---------------------------------------------------------------------------

type InviteState = {
  invites: Invite[];
  stats: InviteStats | null;
  loading: boolean;
};

const DEFAULT: InviteState = { invites: [], stats: null, loading: true };

// Use DEFAULT reference directly so getSnapshot() === getServerSnapshot()
// during initial hydration (avoids React 19 synchronous re-render).
let state: InviteState = DEFAULT;
let listeners: Set<() => void> = new Set();
let activeUserId: string | undefined;
let activeChannel: RealtimeChannel | null = null;
let subscriberCount = 0;

function getSnapshot(): InviteState {
  return state;
}

function getServerSnapshot(): InviteState {
  return DEFAULT;
}

function emit() {
  listeners.forEach((l) => l());
}

function setState(next: Partial<InviteState>) {
  state = { ...state, ...next };
  emit();
}

async function fetchInvites(userId: string) {
  const [invitesResult, statsResult] = await Promise.all([
    supabase
      .from("invites")
      .select("*")
      .eq("invited_by", userId)
      .order("created_at", { ascending: false }),
    supabase.rpc("get_invite_stats"),
  ]);

  setState({
    invites: (invitesResult.data ?? []) as Invite[],
    stats: statsResult.data as InviteStats | null,
    loading: false,
  });
}

async function subscribe(userId: string) {
  // Wait for the browser-side auth session to be loaded from cookies.
  // Without this guard the Realtime WebSocket connects with no JWT,
  // so auth.uid() is NULL and RLS silently filters out every event.
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return;

  // If someone already set up a channel for this user, skip
  if (activeChannel && activeUserId === userId) return;

  activeChannel = supabase
    .channel(`invites:${userId}:${Date.now()}`)
    .on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "invites",
        filter: `invited_by=eq.${userId}`,
      },
      (payload) => {
        const newInvite = payload.new as Invite;
        setState({
          invites: [newInvite, ...state.invites],
        });
        // Refetch stats since remaining count changed
        supabase.rpc("get_invite_stats").then(({ data }) => {
          if (data) setState({ stats: data as InviteStats });
        });
      }
    )
    .on(
      "postgres_changes",
      {
        event: "UPDATE",
        schema: "public",
        table: "invites",
        filter: `invited_by=eq.${userId}`,
      },
      (payload) => {
        const updated = payload.new as Invite;
        setState({
          invites: state.invites.map((inv) =>
            inv.id === updated.id ? updated : inv
          ),
        });
        // Refetch stats since accepted/revoked/expired counts may change
        supabase.rpc("get_invite_stats").then(({ data }) => {
          if (data) setState({ stats: data as InviteStats });
        });
      }
    )
    .subscribe((status, err) => {
      if (err) {
        console.error("[invites] Realtime subscription error:", err);
      }
    });

  activeUserId = userId;
}

function unsubscribe() {
  if (activeChannel) {
    supabase.removeChannel(activeChannel);
    activeChannel = null;
    activeUserId = undefined;
  }
}

// ---------------------------------------------------------------------------
// Public hook — each consumer reads from the shared store.
// ---------------------------------------------------------------------------

export function useInvites(userId: string | undefined) {
  const snap = useSyncExternalStore(
    useCallback((cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    }, []),
    getSnapshot,
    getServerSnapshot
  );

  // Manage the shared subscription lifecycle via ref-counting
  useEffect(() => {
    if (!userId) return;

    subscriberCount++;

    // First subscriber kicks off the fetch + Realtime subscription
    if (subscriberCount === 1 || activeUserId !== userId) {
      fetchInvites(userId);
      subscribe(userId);
    }

    return () => {
      subscriberCount--;
      if (subscriberCount === 0) {
        unsubscribe();
        state = DEFAULT;
      }
    };
  }, [userId]);

  const refetch = useCallback(() => {
    if (userId) fetchInvites(userId);
  }, [userId]);

  return {
    invites: snap.invites,
    stats: snap.stats,
    loading: snap.loading,
    refetch,
  };
}
