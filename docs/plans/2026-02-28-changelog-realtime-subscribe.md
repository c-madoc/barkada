# Changelog Realtime + Subscribe UI Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add realtime updates to the dashboard changelog page and redesign the subscription toggle from a Switch card to an inline subscribe/unsubscribe button.

**Architecture:** New `useChangelog` singleton store hook (same pattern as `useInvites`) subscribes to `changelog_versions` + `changelog_items` tables via Supabase Realtime. On any change, refetches published versions from the client-side Supabase client. The subscription UI becomes a lightweight inline element right-aligned in the page header.

**Tech Stack:** Supabase Realtime (postgres_changes), React `useSyncExternalStore`, Next.js server components + client components

---

### Task 1: Create `useChangelog` realtime hook

**Files:**
- Create: `apps/web/src/features/changelog/use-changelog.ts`

**Step 1: Create the singleton store hook**

Follow the exact pattern from `use-invites.ts` and `use-changelog-unread.ts`. Subscribe to both `changelog_versions` and `changelog_items` tables. On any change, refetch published versions using the browser Supabase client (same query as `getPublishedChangelogVersions` but using the browser client).

```ts
"use client";

import { useEffect, useCallback, useSyncExternalStore } from "react";
import { createClient } from "@/lib/supabase/client";
import type { RealtimeChannel } from "@supabase/supabase-js";
import type { ChangelogItemType, ChangelogStatus } from "@procraft/shared";
import type {
  ChangelogVersionWithItems,
  ChangelogItemRow,
} from "@/features/changelog/queries";

const supabase = createClient();

// ---------------------------------------------------------------------------
// Shared changelog store — singleton so the timeline shares one Realtime
// subscription via ref-counting (same pattern as use-invites.ts).
// ---------------------------------------------------------------------------

type ChangelogState = {
  versions: ChangelogVersionWithItems[];
  loaded: boolean;
};

const DEFAULT: ChangelogState = { versions: [], loaded: false };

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
// Realtime subscription — listen to both changelog_versions and
// changelog_items. On any change, refetch the full list.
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

export function useChangelog(initial: ChangelogVersionWithItems[]) {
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
      setState({ versions: initial, loaded: true });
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
    return { versions: initial };
  }

  return { versions: snap.versions };
}
```

**Step 2: Commit**

```bash
git add apps/web/src/features/changelog/use-changelog.ts
git commit -m "feat(changelog): add useChangelog realtime hook"
```

---

### Task 2: Redesign subscription UI and wire up realtime hook

**Files:**
- Modify: `apps/web/src/features/changelog/components/changelog-timeline.tsx`

**Step 1: Update the component**

Replace the Switch import with Button. Remove the full-width card. Add `useChangelog` hook. Restructure the header to use flex with subscription UI on the right.

```tsx
"use client";

import { useEffect, useState, useMemo, useCallback } from "react";
import { Bell, BellOff, Check } from "lucide-react";
import type { ChangelogItemType } from "@procraft/shared";
import type { ChangelogVersionWithItems } from "@/features/changelog/queries";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useChangelogUnread } from "@/features/changelog/use-changelog-unread";
import { useChangelog } from "@/features/changelog/use-changelog";
import { updateNotificationPreferences } from "@/features/settings/actions";
import { toast } from "sonner";

const typeLabels: Record<ChangelogItemType, string> = {
  new_feature: "New",
  improvement: "Improved",
  bug_fix: "Fixed",
  deprecated: "Deprecated",
};

const typeColors: Record<
  ChangelogItemType,
  { text: string; bg: string; border: string }
> = {
  new_feature: {
    text: "text-green-400",
    bg: "bg-green-500/10",
    border: "border-green-500/20",
  },
  improvement: {
    text: "text-blue-400",
    bg: "bg-blue-500/10",
    border: "border-blue-500/20",
  },
  bug_fix: {
    text: "text-amber-400",
    bg: "bg-amber-500/10",
    border: "border-amber-500/20",
  },
  deprecated: {
    text: "text-red-400",
    bg: "bg-red-500/10",
    border: "border-red-500/20",
  },
};

const filterOptions: { value: ChangelogItemType | "all"; label: string }[] = [
  { value: "all", label: "All" },
  { value: "new_feature", label: "New" },
  { value: "improvement", label: "Improved" },
  { value: "bug_fix", label: "Fixed" },
  { value: "deprecated", label: "Deprecated" },
];

function formatDate(dateString: string): string {
  return new Date(dateString + "T00:00:00").toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

function TypeBadge({ type }: { type: ChangelogItemType }) {
  const colors = typeColors[type];
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-medium tracking-wide ${colors.bg} ${colors.text} ${colors.border}`}
    >
      {typeLabels[type]}
    </span>
  );
}

interface ChangelogTimelineProps {
  versions: ChangelogVersionWithItems[];
  isSubscribed: boolean;
  notificationPreferences: {
    product_updates: boolean;
    marketing: boolean;
    security_alerts: boolean;
  };
}

export function ChangelogTimeline({
  versions: initialVersions,
  isSubscribed: initialSubscribed,
  notificationPreferences,
}: ChangelogTimelineProps) {
  const { markSeen } = useChangelogUnread();
  const { versions } = useChangelog(initialVersions);

  useEffect(() => {
    markSeen();
  }, [markSeen]);

  const [subscribed, setSubscribed] = useState(initialSubscribed);
  const [subscribing, setSubscribing] = useState(false);
  const [activeFilter, setActiveFilter] = useState<
    ChangelogItemType | "all"
  >("all");

  const filteredVersions = useMemo(() => {
    if (activeFilter === "all") return versions;
    return versions
      .map((v) => ({
        ...v,
        items: v.items.filter((item) => item.type === activeFilter),
      }))
      .filter((v) => v.items.length > 0);
  }, [versions, activeFilter]);

  const handleSubscriptionToggle = useCallback(
    async (newValue: boolean) => {
      setSubscribed(newValue);
      setSubscribing(true);
      const formData = new FormData();
      formData.set("product_updates", String(newValue));
      formData.set("marketing", String(notificationPreferences.marketing));
      const result = await updateNotificationPreferences(formData);
      if (result.error) {
        toast.error(result.error);
        setSubscribed(!newValue);
      }
      setSubscribing(false);
    },
    [notificationPreferences.marketing]
  );

  if (versions.length === 0) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight hidden md:block">
            What&apos;s New
          </h1>
        </div>
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <p className="text-muted-foreground">
            No updates yet. Check back soon!
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="space-y-4">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-widest text-primary mb-3 font-mono">
              Changelog
            </p>
            <h1 className="text-3xl font-bold tracking-tight hidden md:block">
              What&apos;s New
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              All the latest updates, improvements, and fixes.
            </p>
          </div>

          {/* Subscription UI — inline on desktop, stacked on mobile */}
          <div className="flex items-center gap-2 md:mt-6 shrink-0">
            {subscribed ? (
              <>
                <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
                  <Check className="size-3.5" />
                  Subscribed
                </span>
                <span className="text-muted-foreground/40">·</span>
                <button
                  onClick={() => handleSubscriptionToggle(false)}
                  disabled={subscribing}
                  className="text-sm text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50"
                >
                  Unsubscribe
                </button>
              </>
            ) : (
              <Button
                size="sm"
                variant="outline"
                onClick={() => handleSubscriptionToggle(true)}
                disabled={subscribing}
                className="h-8 gap-1.5"
              >
                <Bell className="size-3.5" />
                Subscribe to updates
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Filter pills */}
      <div className="flex flex-wrap gap-1.5">
        {filterOptions.map((option) => (
          <Button
            key={option.value}
            variant={activeFilter === option.value ? "default" : "outline"}
            size="sm"
            onClick={() => setActiveFilter(option.value)}
            className="h-8 rounded-full text-xs px-4"
            aria-pressed={activeFilter === option.value}
          >
            {option.label}
          </Button>
        ))}
      </div>

      {/* Timeline */}
      {filteredVersions.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <p className="text-muted-foreground">
            No updates match this filter.
          </p>
        </div>
      ) : (
        <div className="relative">
          {filteredVersions.map((version, index) => {
            const isFirst = index === 0;
            const isLast = index === filteredVersions.length - 1;

            return (
              <div
                key={version.id}
                className="relative pl-8 pb-14 last:pb-0"
              >
                {/* Timeline line */}
                {!isLast && (
                  <div className="absolute left-[5px] top-3 bottom-0 w-px bg-gradient-to-b from-border via-border to-transparent" />
                )}

                {/* Timeline dot */}
                <div
                  className={`absolute left-0 top-1.5 size-[11px] rounded-full border-2 bg-background ${
                    isFirst
                      ? "border-primary shadow-[0_0_0_3px_hsl(var(--primary)/0.15)]"
                      : "border-muted-foreground/30"
                  }`}
                />

                {/* Version header */}
                <div className="flex items-center gap-3 mb-4 flex-wrap">
                  <span className="font-mono text-lg font-medium">
                    {version.version}
                  </span>
                  {version.tag && (
                    <Badge
                      variant={
                        version.tag === "Major" ? "destructive" : "secondary"
                      }
                      className="text-[10px] font-mono uppercase tracking-wide"
                    >
                      {version.tag}
                    </Badge>
                  )}
                  <span className="text-sm text-muted-foreground">
                    {formatDate(version.date)}
                  </span>
                </div>

                {/* Items */}
                <div className="space-y-2">
                  {version.items.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-xl border bg-card p-4 transition-all hover:bg-accent/50 hover:translate-x-0.5"
                    >
                      <div className="flex items-center gap-2.5 mb-1.5">
                        <TypeBadge type={item.type} />
                        <span className="text-sm font-medium">
                          {item.title}
                        </span>
                      </div>
                      {item.description && (
                        <p className="text-sm font-light text-muted-foreground leading-relaxed">
                          {item.description}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
```

Key changes:
- Import `useChangelog` and wire it up with `initialVersions`
- Replace the full-width subscription card with inline subscribe/unsubscribe UI
- Header uses `flex-col md:flex-row md:items-start md:justify-between` for responsive layout
- When not subscribed: outline `Button` with Bell icon saying "Subscribe to updates"
- When subscribed: muted "Subscribed" text with check icon + "Unsubscribe" text button
- Remove `Switch` import (no longer used)

**Step 2: Commit**

```bash
git add apps/web/src/features/changelog/components/changelog-timeline.tsx
git commit -m "feat(changelog): add realtime updates and redesign subscription UI"
```

---

### Task 3: Update documentation

**Files:**
- Modify: `apps/web/src/features/changelog/CLAUDE.md`

**Step 1: Update the CLAUDE.md**

Add the new `use-changelog.ts` hook to the Files section. Update the Notification Subscription section to describe the new inline UI. Add a Realtime section documenting the full data subscription.

Add to the Files list:
```
- `use-changelog.ts` — Client-side real-time changelog data hook (singleton store with ref-counting, Supabase Realtime subscription on changelog_versions + changelog_items, refetches on change)
```

Update Notification Subscription section to note the UI is now an inline button (not a Switch card).

Add a Realtime section:
```
## Realtime

Two realtime hooks:

1. `use-changelog-unread.ts` — Badge/dot indicator. Listens to changelog_versions INSERT/UPDATE. Shared across sidebar + mobile nav + changelog page.
2. `use-changelog.ts` — Full data. Listens to changelog_versions + changelog_items (all events). On any change, refetches published versions via browser Supabase client. Seeded from server-rendered props.

Both follow the singleton store + ref-counting + useSyncExternalStore pattern. Both await auth before subscribing.
```

**Step 2: Commit**

```bash
git add apps/web/src/features/changelog/CLAUDE.md
git commit -m "docs(changelog): document realtime hook and subscription UI changes"
```
