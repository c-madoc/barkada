"use client";

import { useEffect, useCallback, useSyncExternalStore } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Notification } from "@procraft/shared";
import type { RealtimeChannel } from "@supabase/supabase-js";

const NOTIFICATION_LIMIT = 20;

const supabase = createClient();

// ---------------------------------------------------------------------------
// Shared notification store — singleton so multiple NotificationBell instances
// (MobileHeader + AppSidebar) share one Realtime subscription instead of two.
// ---------------------------------------------------------------------------

type NotificationState = {
  notifications: Notification[];
  unreadCount: number;
  loading: boolean;
};

const DEFAULT: NotificationState = { notifications: [], unreadCount: 0, loading: true };

// Use DEFAULT reference directly so getSnapshot() === getServerSnapshot()
// during initial hydration (avoids React 19 synchronous re-render).
let state: NotificationState = DEFAULT;
let listeners: Set<() => void> = new Set();
let activeUserId: string | undefined;
let activeChannel: RealtimeChannel | null = null;
let subscriberCount = 0;

function getSnapshot(): NotificationState {
  return state;
}

function getServerSnapshot(): NotificationState {
  return DEFAULT;
}

function emit() {
  listeners.forEach((l) => l());
}

function setState(next: Partial<NotificationState>) {
  state = { ...state, ...next };
  emit();
}

function setNotifications(updater: (prev: Notification[]) => Notification[]) {
  state = { ...state, notifications: updater(state.notifications) };
  emit();
}

function setUnreadCount(updater: (prev: number) => number) {
  state = { ...state, unreadCount: updater(state.unreadCount) };
  emit();
}

async function fetchNotifications(userId: string) {
  const { data } = await supabase
    .from("notifications")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(NOTIFICATION_LIMIT);

  if (data) {
    setState({
      notifications: data as Notification[],
      unreadCount: data.filter((n) => !n.is_read).length,
      loading: false,
    });
  } else {
    setState({ loading: false });
  }
}

async function subscribe(userId: string) {
  // Wait for the browser-side auth session to be loaded from cookies.
  // On the web, userId arrives from server-rendered props immediately on
  // hydration — often before createBrowserClient has finished its async auth
  // initialisation.  Without this guard the Realtime WebSocket connects with
  // no JWT, so auth.uid() is NULL and the RLS policy filters out every event.
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return;

  // If someone already set up a channel for this user, skip
  if (activeChannel && activeUserId === userId) return;

  activeChannel = supabase
    .channel(`notifications:${userId}:${Date.now()}`)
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
        if (newNotification.user_id !== userId) return; // guard against leaked events
        setNotifications((prev) =>
          [newNotification, ...prev].slice(0, NOTIFICATION_LIMIT)
        );
        setUnreadCount((prev) => prev + 1);
      }
    )
    .on(
      "postgres_changes",
      {
        event: "UPDATE",
        schema: "public",
        table: "notifications",
        filter: `user_id=eq.${userId}`,
      },
      (payload) => {
        const updated = payload.new as Notification;
        if (updated.user_id !== userId) return; // guard against leaked events
        setNotifications((prev) =>
          prev.map((n) => (n.id === updated.id ? updated : n))
        );
        setUnreadCount((prev) => {
          const wasRead = (payload.old as Partial<Notification>).is_read;
          if (!wasRead && updated.is_read) return Math.max(0, prev - 1);
          if (wasRead && !updated.is_read) return prev + 1;
          return prev;
        });
      }
    )
    .subscribe((status, err) => {
      if (err) {
        console.error("[notifications] Realtime subscription error:", err);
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
// Public hook — each consumer just reads from the shared store.
// ---------------------------------------------------------------------------

export function useNotifications(userId: string | undefined) {
  const snap = useSyncExternalStore(
    useCallback((cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    }, []),
    getSnapshot,
    getServerSnapshot,
  );

  // Manage the shared subscription lifecycle via ref-counting
  useEffect(() => {
    if (!userId) return;

    subscriberCount++;

    // First subscriber kicks off the fetch + Realtime subscription
    if (subscriberCount === 1 || activeUserId !== userId) {
      fetchNotifications(userId);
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

  const markAsRead = useCallback(
    async (notificationId: string) => {
      // Optimistic local update
      setNotifications((prev) =>
        prev.map((n) => (n.id === notificationId ? { ...n, is_read: true } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));

      await supabase
        .from("notifications")
        .update({ is_read: true })
        .eq("id", notificationId);
    },
    []
  );

  const markAllAsRead = useCallback(async () => {
    if (!userId) return;

    // Optimistic local update
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    setUnreadCount(() => 0);

    await supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("user_id", userId)
      .eq("is_read", false);
  }, [userId]);

  const refetch = useCallback(() => {
    if (userId) fetchNotifications(userId);
  }, [userId]);

  return {
    notifications: snap.notifications,
    unreadCount: snap.unreadCount,
    loading: snap.loading,
    markAsRead,
    markAllAsRead,
    refetch,
  };
}
