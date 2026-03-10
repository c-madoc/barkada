"use client";

import { useEffect, useCallback, useSyncExternalStore } from "react";
import { createClient } from "@/lib/supabase/client";
import type { RealtimeChannel } from "@supabase/supabase-js";
import type {
  ChangelogItemType,
  ChangelogStatus,
  AnnouncementCategory,
  AnnouncementStatus,
} from "@procraft/shared";
import type {
  ChangelogVersionWithItems,
  ChangelogItemRow,
} from "@/features/changelog/queries";
import type { AnnouncementWithAuthor } from "@/features/announcements/queries";

const supabase = createClient();

// ---------------------------------------------------------------------------
// Shared changelog store — singleton so the timeline shares one Realtime
// subscription via ref-counting (same pattern as use-invites.ts).
// ---------------------------------------------------------------------------

type ChangelogState = {
  versions: ChangelogVersionWithItems[];
  announcements: AnnouncementWithAuthor[];
  loaded: boolean;
};

const DEFAULT: ChangelogState = { versions: [], announcements: [], loaded: false };

let state: ChangelogState = DEFAULT;
let listeners: Set<() => void> = new Set();
let activeChannel: RealtimeChannel | null = null;
let subscriberCount = 0;

function getSnapshot(): ChangelogState {
  return state;
}

function getServerSnapshot(): ChangelogState {
  return DEFAULT;
}

function emit() {
  listeners.forEach((l) => l());
}

function setState(next: Partial<ChangelogState>) {
  state = { ...state, ...next };
  emit();
}

// ---------------------------------------------------------------------------
// Client-side fetch — mirrors getPublishedChangelogVersions() but uses the
// browser Supabase client so it can be called from the realtime handler.
// ---------------------------------------------------------------------------

function buildAuthorName(
  profile: { first_name: string | null; last_name: string | null } | null
): string {
  if (!profile) return "Unknown";
  return (
    [profile.first_name, profile.last_name].filter(Boolean).join(" ") ||
    "Unknown"
  );
}

function mapVersionRow(
  row: Record<string, unknown>
): ChangelogVersionWithItems {
  const profile = row.profiles as {
    first_name: string | null;
    last_name: string | null;
  } | null;

  const rawItems =
    (row.changelog_items as Record<string, unknown>[] | null) ?? [];
  const items: ChangelogItemRow[] = rawItems
    .map((item) => ({
      id: item.id as string,
      version_id: item.version_id as string,
      type: item.type as ChangelogItemType,
      title: item.title as string,
      description: (item.description as string) ?? "",
      sort_order: (item.sort_order as number) ?? 0,
      created_at: item.created_at as string,
    }))
    .sort((a, b) => a.sort_order - b.sort_order);

  return {
    id: row.id as string,
    version: row.version as string,
    date: row.date as string,
    tag: row.tag as string | null,
    status: row.status as ChangelogStatus,
    published_at: row.published_at as string | null,
    author_id: row.author_id as string,
    created_at: row.created_at as string,
    updated_at: row.updated_at as string,
    author_name: buildAuthorName(profile),
    items,
  };
}

async function fetchPublishedVersions() {
  const { data, error } = await supabase
    .from("changelog_versions")
    .select(
      "*, profiles:author_id(first_name, last_name), changelog_items(*)"
    )
    .eq("status", "published")
    .order("published_at", { ascending: false });

  if (error) return;
  setState({
    versions: (data ?? []).map(mapVersionRow),
    loaded: true,
  });
}

// ---------------------------------------------------------------------------
// Client-side fetch — mirrors getPublishedAnnouncements() but uses the
// browser Supabase client so it can be called from the realtime handler.
// ---------------------------------------------------------------------------

function mapAnnouncementRow(row: Record<string, unknown>): AnnouncementWithAuthor {
  const profile = row.profiles as {
    first_name: string | null;
    last_name: string | null;
  } | null;

  return {
    id: row.id as string,
    title: row.title as string,
    body: row.body as string,
    category: row.category as AnnouncementCategory | null,
    image_url: row.image_url as string | null,
    status: row.status as AnnouncementStatus,
    published_at: row.published_at as string | null,
    author_id: row.author_id as string,
    created_at: row.created_at as string,
    updated_at: row.updated_at as string,
    author_name: buildAuthorName(profile),
  };
}

async function fetchPublishedAnnouncements() {
  const { data, error } = await supabase
    .from("announcements")
    .select("*, profiles!author_id(first_name, last_name)")
    .eq("status", "published")
    .order("published_at", { ascending: false });

  if (error) return;
  setState({
    announcements: (data ?? []).map(mapAnnouncementRow),
  });
}

// ---------------------------------------------------------------------------
// Realtime subscription — listen to changelog_versions, changelog_items,
// and announcements. On any change, refetch the full list.
// ---------------------------------------------------------------------------

async function subscribeRealtime() {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return;

  if (activeChannel) return;

  activeChannel = supabase
    .channel(`changelog:${Date.now()}`)
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "changelog_versions",
      },
      () => {
        fetchPublishedVersions();
      }
    )
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "changelog_items",
      },
      () => {
        fetchPublishedVersions();
      }
    )
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "announcements",
      },
      () => {
        fetchPublishedAnnouncements();
      }
    )
    .subscribe((status, err) => {
      if (err) {
        console.error("[changelog] Realtime subscription error:", err);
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
// Public hook — accepts server-rendered versions as initial seed.
// ---------------------------------------------------------------------------

export function useChangelog(
  initial: ChangelogVersionWithItems[],
  initialAnnouncements: AnnouncementWithAuthor[] = []
) {
  const snap = useSyncExternalStore(
    useCallback((cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    }, []),
    getSnapshot,
    getServerSnapshot
  );

  useEffect(() => {
    if (!state.loaded) {
      setState({
        versions: initial,
        announcements: initialAnnouncements,
        loaded: true,
      });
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

  // Before the store is seeded, return the server-rendered data directly
  // (avoids hydration mismatch since getServerSnapshot returns DEFAULT).
  if (!snap.loaded) {
    return { versions: initial, announcements: initialAnnouncements };
  }

  return { versions: snap.versions, announcements: snap.announcements };
}
