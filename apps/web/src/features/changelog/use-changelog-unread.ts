"use client";

import { useEffect, useCallback, useSyncExternalStore } from "react";
import { createClient } from "@/lib/supabase/client";
import { markUpdatesSeen } from "@/features/changelog/actions";
import type { RealtimeChannel } from "@supabase/supabase-js";

const supabase = createClient();

// ---------------------------------------------------------------------------
// Shared changelog-unread store — singleton so AppSidebar, MobileNav, and
// ChangelogList share one Realtime subscription via ref-counting (same
// pattern as use-profile.ts and use-notifications.ts).
// ---------------------------------------------------------------------------

type ChangelogUnreadState = { hasUnread: boolean; loaded: boolean };

const DEFAULT: ChangelogUnreadState = { hasUnread: false, loaded: false };

let state: ChangelogUnreadState = DEFAULT;
let listeners: Set<() => void> = new Set();
let activeChannel: RealtimeChannel | null = null;
let subscriberCount = 0;

function getSnapshot(): ChangelogUnreadState {
  return state;
}

function getServerSnapshot(): ChangelogUnreadState {
  return DEFAULT;
}

function emit() {
  listeners.forEach((l) => l());
}

function setState(next: Partial<ChangelogUnreadState>) {
  state = { ...state, ...next };
  emit();
}

async function subscribeRealtime() {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return;

  if (activeChannel) return;

  activeChannel = supabase
    .channel(`changelog-unread:${Date.now()}`)
    .on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "changelog_versions",
      },
      (payload) => {
        const row = payload.new as Record<string, unknown>;
        if (row.status === "published") {
          setState({ hasUnread: true });
        }
      }
    )
    .on(
      "postgres_changes",
      {
        event: "UPDATE",
        schema: "public",
        table: "changelog_versions",
      },
      (payload) => {
        const row = payload.new as Record<string, unknown>;
        if (row.status === "published") {
          setState({ hasUnread: true });
        }
      }
    )
    .on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "announcements",
      },
      (payload) => {
        const row = payload.new as Record<string, unknown>;
        if (row.status === "published") {
          setState({ hasUnread: true });
        }
      }
    )
    .on(
      "postgres_changes",
      {
        event: "UPDATE",
        schema: "public",
        table: "announcements",
      },
      (payload) => {
        const row = payload.new as Record<string, unknown>;
        if (row.status === "published") {
          setState({ hasUnread: true });
        }
      }
    )
    .on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "blog_posts",
      },
      (payload) => {
        const row = payload.new as Record<string, unknown>;
        if (row.status === "published") {
          setState({ hasUnread: true });
        }
      }
    )
    .on(
      "postgres_changes",
      {
        event: "UPDATE",
        schema: "public",
        table: "blog_posts",
      },
      (payload) => {
        const row = payload.new as Record<string, unknown>;
        if (row.status === "published") {
          setState({ hasUnread: true });
        }
      }
    )
    .subscribe((status, err) => {
      if (err) {
        console.error("[changelog-unread] Realtime subscription error:", err);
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
// Public hook — each consumer reads from the shared store.
// Pass `initial` from server-rendered props to seed hasUnread on first mount.
// ---------------------------------------------------------------------------

export function useChangelogUnread(initial?: boolean) {
  const snap = useSyncExternalStore(
    useCallback((cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    }, []),
    getSnapshot,
    getServerSnapshot
  );

  useEffect(() => {
    if (initial !== undefined && !state.loaded) {
      setState({ hasUnread: initial, loaded: true });
    }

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

  // Optimistically clear the badge and fire-and-forget the server update.
  const markSeen = useCallback(() => {
    setState({ hasUnread: false });
    markUpdatesSeen();
  }, []);

  if (initial !== undefined && !snap.loaded) {
    return { hasUnread: initial, markSeen };
  }

  return { hasUnread: snap.hasUnread, markSeen };
}
