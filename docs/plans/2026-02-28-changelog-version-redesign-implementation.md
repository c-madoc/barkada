# Changelog Version-Based Redesign Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Replace the standalone-entry changelog with a version-grouped model (versions + items), timeline UI for users, and user-controlled notification subscription.

**Architecture:** Two new DB tables (`changelog_versions` + `changelog_items`) replace `changelog_entries`. User page becomes a timeline with filter pills and subscription toggle. Admin page keeps 40/60 split-panel with version editor containing inline item management. Notification subscription uses existing `notification_preferences.product_updates` field.

**Tech Stack:** Next.js 16, Supabase (Postgres + RLS + Realtime), ShadCN UI, Tailwind v4, TypeScript

**Design doc:** `docs/plans/2026-02-28-changelog-version-redesign-design.md`

---

### Task 1: Database Migration

**Files:**
- Create: `supabase/migrations/<timestamp>_changelog_version_redesign.sql`

**Context:** The current `changelog_entries` table has no production data worth preserving (pre-launch). We'll drop it and create two new tables. Keep `profiles.changelog_last_seen_at` — it's reused for unread tracking.

**Step 1: Write the migration SQL**

Generate the timestamp and create the migration:

```bash
npx supabase migration new changelog_version_redesign
```

Then write this SQL to the generated file:

```sql
-- Drop old changelog_entries table and related objects
DROP TABLE IF EXISTS public.changelog_entries CASCADE;

-- Create changelog_versions table
CREATE TABLE public.changelog_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  version text NOT NULL,
  date date NOT NULL DEFAULT CURRENT_DATE,
  tag text CHECK (tag IS NULL OR tag IN ('Latest', 'Major', 'Beta', 'Hotfix')),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  published_at timestamptz,
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Create changelog_items table
CREATE TABLE public.changelog_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  version_id uuid NOT NULL REFERENCES public.changelog_versions(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('new_feature', 'improvement', 'bug_fix', 'deprecated')),
  title text NOT NULL,
  description text DEFAULT '',
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz DEFAULT now()
);

-- Enable RLS on both tables
ALTER TABLE public.changelog_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.changelog_items ENABLE ROW LEVEL SECURITY;

-- changelog_versions RLS policies
CREATE POLICY "Users can read published versions"
  ON public.changelog_versions FOR SELECT
  TO authenticated
  USING (status = 'published');

CREATE POLICY "Admins can read all versions"
  ON public.changelog_versions FOR SELECT
  TO authenticated
  USING (public.is_admin());

CREATE POLICY "Admins can create versions"
  ON public.changelog_versions FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

CREATE POLICY "Admins can update versions"
  ON public.changelog_versions FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "Admins can delete versions"
  ON public.changelog_versions FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- changelog_items RLS policies
-- Users can read items belonging to published versions
CREATE POLICY "Users can read items of published versions"
  ON public.changelog_items FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.changelog_versions v
      WHERE v.id = version_id AND v.status = 'published'
    )
  );

CREATE POLICY "Admins can read all items"
  ON public.changelog_items FOR SELECT
  TO authenticated
  USING (public.is_admin());

CREATE POLICY "Admins can create items"
  ON public.changelog_items FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

CREATE POLICY "Admins can update items"
  ON public.changelog_items FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "Admins can delete items"
  ON public.changelog_items FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- Index for user-facing queries (published versions, newest first)
CREATE INDEX idx_changelog_versions_published
  ON public.changelog_versions (published_at DESC)
  WHERE status = 'published';

-- Index for items by version
CREATE INDEX idx_changelog_items_version
  ON public.changelog_items (version_id, sort_order);

-- Updated_at trigger for versions
CREATE TRIGGER set_changelog_versions_updated_at
  BEFORE UPDATE ON public.changelog_versions
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- Enable Realtime for changelog_versions (for unread badge)
ALTER PUBLICATION supabase_realtime ADD TABLE public.changelog_versions;
ALTER TABLE public.changelog_versions REPLICA IDENTITY FULL;
```

**Step 2: Apply the migration locally**

```bash
npx supabase db push --local
```

Expected: Migration applied successfully. Old `changelog_entries` table dropped, new tables created.

**Step 3: Commit**

```bash
git add supabase/migrations/*changelog_version_redesign*
git commit -m "feat(db): add changelog_versions and changelog_items tables

Replace single changelog_entries table with version-grouped model.
Two tables: versions (metadata + status) and items (typed changes)."
```

---

### Task 2: Shared Types

**Files:**
- Modify: `packages/shared/src/types/index.ts`

**Context:** Replace the old `ChangelogEntry`, `ChangelogCategory`, `ChangelogStatus` types with new version-based types. The old types are only used in `apps/web` changelog feature files which we'll update in subsequent tasks.

**Step 1: Update the shared types**

Replace the changelog section (lines starting at the `// Changelog` comment) in `packages/shared/src/types/index.ts` with:

```typescript
// Changelog
export type ChangelogItemType = "new_feature" | "improvement" | "bug_fix" | "deprecated";
export type ChangelogStatus = "draft" | "published";

export interface ChangelogVersion {
  id: string;
  version: string;
  date: string;
  tag: string | null;
  status: ChangelogStatus;
  published_at: string | null;
  author_id: string;
  created_at: string;
  updated_at: string;
}

export interface ChangelogItem {
  id: string;
  version_id: string;
  type: ChangelogItemType;
  title: string;
  description: string;
  sort_order: number;
  created_at: string;
}
```

This removes `ChangelogEntry`, `ChangelogCategory` and adds `ChangelogVersion`, `ChangelogItem`, `ChangelogItemType`.

**Step 2: Commit**

```bash
git add packages/shared/src/types/index.ts
git commit -m "feat(shared): replace ChangelogEntry with version-based types"
```

---

### Task 3: Server Queries

**Files:**
- Modify: `apps/web/src/features/changelog/queries.ts` (full rewrite)

**Context:** Rewrite all query functions for the two-table model. Join versions with items and profiles. The interface `ChangelogEntryWithAuthor` is replaced by `ChangelogVersionWithItems`.

**Step 1: Rewrite queries.ts**

Replace the entire file with:

```typescript
import { createClient } from "@/lib/supabase/server";
import type { ChangelogItemType, ChangelogStatus } from "@procraft/shared";

export interface ChangelogItemRow {
  id: string;
  version_id: string;
  type: ChangelogItemType;
  title: string;
  description: string;
  sort_order: number;
  created_at: string;
}

export interface ChangelogVersionWithItems {
  id: string;
  version: string;
  date: string;
  tag: string | null;
  status: ChangelogStatus;
  published_at: string | null;
  author_id: string;
  created_at: string;
  updated_at: string;
  author_name: string;
  items: ChangelogItemRow[];
}

function buildAuthorName(
  profile: { first_name: string | null; last_name: string | null } | null
): string {
  if (!profile) return "Unknown";
  return (
    [profile.first_name, profile.last_name].filter(Boolean).join(" ") ||
    "Unknown"
  );
}

function mapVersionRow(row: Record<string, unknown>): ChangelogVersionWithItems {
  const profile = row.profiles as {
    first_name: string | null;
    last_name: string | null;
  } | null;

  const rawItems = (row.changelog_items as Record<string, unknown>[] | null) ?? [];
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

/** Fetch all versions with items and author (admin view, includes drafts). */
export async function getAllChangelogVersions(): Promise<
  ChangelogVersionWithItems[]
> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("changelog_versions")
    .select(
      "*, profiles:author_id(first_name, last_name), changelog_items(*)"
    )
    .order("created_at", { ascending: false });

  if (error) return [];
  return (data ?? []).map(mapVersionRow);
}

/** Fetch published versions with items and author (user view). */
export async function getPublishedChangelogVersions(): Promise<
  ChangelogVersionWithItems[]
> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("changelog_versions")
    .select(
      "*, profiles:author_id(first_name, last_name), changelog_items(*)"
    )
    .eq("status", "published")
    .order("published_at", { ascending: false });

  if (error) return [];
  return (data ?? []).map(mapVersionRow);
}

/** Fetch a single version by ID with items and author. */
export async function getChangelogVersion(
  id: string
): Promise<ChangelogVersionWithItems | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("changelog_versions")
    .select(
      "*, profiles:author_id(first_name, last_name), changelog_items(*)"
    )
    .eq("id", id)
    .single();

  if (error || !data) return null;
  return mapVersionRow(data);
}

/** Check if user has unread changelog versions. */
export async function hasUnreadChangelog(userId: string): Promise<boolean> {
  const supabase = await createClient();

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("changelog_last_seen_at")
    .eq("id", userId)
    .single();

  if (profileError || !profile) return false;

  const lastSeen = profile.changelog_last_seen_at;

  let query = supabase
    .from("changelog_versions")
    .select("id", { count: "exact", head: true })
    .eq("status", "published");

  if (lastSeen) {
    query = query.gt("published_at", lastSeen);
  }

  const { count, error } = await query;
  if (error) return false;
  return (count ?? 0) > 0;
}
```

**Step 2: Commit**

```bash
git add apps/web/src/features/changelog/queries.ts
git commit -m "feat(changelog): rewrite queries for version-based model"
```

---

### Task 4: Server Actions

**Files:**
- Modify: `apps/web/src/features/changelog/actions.ts` (full rewrite)

**Context:** Replace entry-based CRUD with version + item CRUD. Remove `send_notification` admin toggle. Add notification subscription filtering by `product_updates` preference. Keep `markChangelogSeen()`.

**Step 1: Rewrite actions.ts**

Replace the entire file with:

```typescript
"use server";

import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { requireAdmin } from "@/features/auth/roles";
import { createNotification } from "@/features/notifications/actions";
import { logActivity } from "@/features/activity/helpers";
import { revalidatePath } from "next/cache";
import type { ChangelogItemType } from "@procraft/shared";

// --- Version CRUD ---

interface CreateVersionInput {
  version: string;
  date: string;
  tag: string | null;
}

export async function createChangelogVersion(input: CreateVersionInput) {
  await requireAdmin();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated" };

  const { data, error } = await supabase
    .from("changelog_versions")
    .insert({
      version: input.version,
      date: input.date,
      tag: input.tag || null,
      author_id: user.id,
    })
    .select("id")
    .single();

  if (error) return { error: error.message };

  await logActivity(supabase, {
    userId: user.id,
    actorId: user.id,
    category: "admin",
    action: "changelog_version_created",
    description: `Created changelog version "${input.version}"`,
    targetType: "changelog",
    metadata: { version_id: data.id, version: input.version },
  });

  revalidatePath("/admin/changelog");
  revalidatePath("/dashboard/changelog");
  return { error: null, id: data.id };
}

interface UpdateVersionInput {
  version: string;
  date: string;
  tag: string | null;
}

export async function updateChangelogVersion(
  id: string,
  input: UpdateVersionInput
) {
  await requireAdmin();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated" };

  const { error } = await supabase
    .from("changelog_versions")
    .update({
      version: input.version,
      date: input.date,
      tag: input.tag || null,
    })
    .eq("id", id);

  if (error) return { error: error.message };

  await logActivity(supabase, {
    userId: user.id,
    actorId: user.id,
    category: "admin",
    action: "changelog_version_updated",
    description: `Updated changelog version "${input.version}"`,
    targetType: "changelog",
    metadata: { version_id: id, version: input.version },
  });

  revalidatePath("/admin/changelog");
  revalidatePath("/dashboard/changelog");
  return { error: null };
}

export async function publishChangelogVersion(id: string) {
  await requireAdmin();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated" };

  // Fetch version with items for notification content
  const { data: version, error: fetchError } = await supabase
    .from("changelog_versions")
    .select("version, changelog_items(title, type, sort_order)")
    .eq("id", id)
    .single();

  if (fetchError || !version) return { error: "Version not found" };

  const { error } = await supabase
    .from("changelog_versions")
    .update({
      status: "published",
      published_at: new Date().toISOString(),
    })
    .eq("id", id);

  if (error) return { error: error.message };

  await logActivity(supabase, {
    userId: user.id,
    actorId: user.id,
    category: "admin",
    action: "changelog_version_published",
    description: `Published changelog version "${version.version}"`,
    targetType: "changelog",
    metadata: { version_id: id },
  });

  // Notify subscribed users
  const items = (version.changelog_items as { title: string; type: string; sort_order: number }[]) ?? [];
  const sortedItems = items.sort((a, b) => a.sort_order - b.sort_order);
  await sendChangelogNotifications(version.version, sortedItems, id);

  revalidatePath("/admin/changelog");
  revalidatePath("/dashboard/changelog");
  return { error: null };
}

export async function unpublishChangelogVersion(id: string) {
  await requireAdmin();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated" };

  const { data: version } = await supabase
    .from("changelog_versions")
    .select("version")
    .eq("id", id)
    .single();

  const { error } = await supabase
    .from("changelog_versions")
    .update({
      status: "draft",
      published_at: null,
    })
    .eq("id", id);

  if (error) return { error: error.message };

  await logActivity(supabase, {
    userId: user.id,
    actorId: user.id,
    category: "admin",
    action: "changelog_version_unpublished",
    description: `Unpublished changelog version "${version?.version ?? id}"`,
    targetType: "changelog",
    metadata: { version_id: id },
  });

  revalidatePath("/admin/changelog");
  revalidatePath("/dashboard/changelog");
  return { error: null };
}

export async function deleteChangelogVersion(id: string) {
  await requireAdmin();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated" };

  const { data: version } = await supabase
    .from("changelog_versions")
    .select("version")
    .eq("id", id)
    .single();

  // Items cascade-delete automatically
  const { error } = await supabase
    .from("changelog_versions")
    .delete()
    .eq("id", id);

  if (error) return { error: error.message };

  await logActivity(supabase, {
    userId: user.id,
    actorId: user.id,
    category: "admin",
    action: "changelog_version_deleted",
    description: `Deleted changelog version "${version?.version ?? id}"`,
    targetType: "changelog",
    metadata: { version_id: id, version: version?.version },
  });

  revalidatePath("/admin/changelog");
  revalidatePath("/dashboard/changelog");
  return { error: null };
}

// --- Item CRUD ---

interface CreateItemInput {
  versionId: string;
  type: ChangelogItemType;
  title: string;
  description: string;
}

export async function createChangelogItem(input: CreateItemInput) {
  await requireAdmin();
  const supabase = await createClient();

  // Get the next sort_order
  const { count } = await supabase
    .from("changelog_items")
    .select("id", { count: "exact", head: true })
    .eq("version_id", input.versionId);

  const { data, error } = await supabase
    .from("changelog_items")
    .insert({
      version_id: input.versionId,
      type: input.type,
      title: input.title,
      description: input.description,
      sort_order: (count ?? 0),
    })
    .select("id")
    .single();

  if (error) return { error: error.message };

  revalidatePath("/admin/changelog");
  revalidatePath("/dashboard/changelog");
  return { error: null, id: data.id };
}

interface UpdateItemInput {
  type: ChangelogItemType;
  title: string;
  description: string;
}

export async function updateChangelogItem(id: string, input: UpdateItemInput) {
  await requireAdmin();
  const supabase = await createClient();

  const { error } = await supabase
    .from("changelog_items")
    .update({
      type: input.type,
      title: input.title,
      description: input.description,
    })
    .eq("id", id);

  if (error) return { error: error.message };

  revalidatePath("/admin/changelog");
  revalidatePath("/dashboard/changelog");
  return { error: null };
}

export async function deleteChangelogItem(id: string) {
  await requireAdmin();
  const supabase = await createClient();

  const { error } = await supabase
    .from("changelog_items")
    .delete()
    .eq("id", id);

  if (error) return { error: error.message };

  revalidatePath("/admin/changelog");
  revalidatePath("/dashboard/changelog");
  return { error: null };
}

export async function reorderChangelogItems(
  items: { id: string; sort_order: number }[]
) {
  await requireAdmin();
  const supabase = await createClient();

  // Update each item's sort_order
  const promises = items.map((item) =>
    supabase
      .from("changelog_items")
      .update({ sort_order: item.sort_order })
      .eq("id", item.id)
  );

  await Promise.all(promises);

  revalidatePath("/admin/changelog");
  revalidatePath("/dashboard/changelog");
  return { error: null };
}

// --- Unread tracking ---

export async function markChangelogSeen() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated" };

  const { error } = await supabase
    .from("profiles")
    .update({ changelog_last_seen_at: new Date().toISOString() })
    .eq("id", user.id);

  if (error) return { error: error.message };
  return { error: null };
}

// --- Private helper ---

async function sendChangelogNotifications(
  versionLabel: string,
  items: { title: string; type: string }[],
  versionId: string
) {
  const serviceClient = createServiceClient();

  // Fetch active users who are subscribed to product_updates
  // Default is subscribed (null or missing key = subscribed, explicitly false = unsubscribed)
  const { data: users, error } = await serviceClient
    .from("profiles")
    .select("id, notification_preferences")
    .eq("status", "active");

  if (error || !users) {
    console.error(
      "Failed to fetch users for changelog notification:",
      error?.message
    );
    return;
  }

  // Filter to users who haven't explicitly unsubscribed
  const subscribedUsers = users.filter((user) => {
    const prefs = user.notification_preferences as Record<string, unknown> | null;
    if (!prefs) return true; // no preferences = subscribed by default
    return prefs.product_updates !== false;
  });

  // Build notification body from item titles
  const itemSummary = items
    .slice(0, 3)
    .map((i) => i.title)
    .join(", ");
  const body =
    items.length > 3
      ? `${itemSummary}, and ${items.length - 3} more`
      : itemSummary || "Check out the latest updates";

  const notificationPromises = subscribedUsers.map((user) =>
    createNotification({
      userId: user.id,
      type: "system",
      title: `Version ${versionLabel} released`,
      body,
      actionUrl: "/dashboard/changelog",
    })
  );

  await Promise.all(notificationPromises);
}
```

**Step 2: Commit**

```bash
git add apps/web/src/features/changelog/actions.ts
git commit -m "feat(changelog): rewrite actions for version-based CRUD

- Version create/update/publish/unpublish/delete
- Item create/update/delete/reorder
- Notifications respect product_updates subscription preference"
```

---

### Task 5: Unread Hook Update

**Files:**
- Modify: `apps/web/src/features/changelog/use-changelog-unread.ts`

**Context:** The realtime subscription needs to watch `changelog_versions` instead of `changelog_entries`. Same singleton pattern, just different table name.

**Step 1: Update the table name**

In `use-changelog-unread.ts`, change both `.on("postgres_changes", ...)` calls to reference `table: "changelog_versions"` instead of `table: "changelog_entries"`.

The channel name template can stay as `changelog-unread:${Date.now()}`.

Change these two lines:
```typescript
.on("postgres_changes", { event: "INSERT", schema: "public", table: "changelog_entries" },
```
to:
```typescript
.on("postgres_changes", { event: "INSERT", schema: "public", table: "changelog_versions" },
```

And:
```typescript
.on("postgres_changes", { event: "UPDATE", schema: "public", table: "changelog_entries" },
```
to:
```typescript
.on("postgres_changes", { event: "UPDATE", schema: "public", table: "changelog_versions" },
```

**Step 2: Commit**

```bash
git add apps/web/src/features/changelog/use-changelog-unread.ts
git commit -m "fix(changelog): update realtime subscription to changelog_versions table"
```

---

### Task 6: User-Facing Timeline Component

**Files:**
- Create: `apps/web/src/features/changelog/components/changelog-timeline.tsx`

**Context:** This replaces `changelog-list.tsx`. It renders the version-based timeline with filter pills, subscription toggle, and the reference design's timeline aesthetic adapted to our ShadCN/Tailwind dark theme. Read `apps/web/src/components/CLAUDE.md` and `apps/web/src/app/CLAUDE.md` for UI standards.

The item types for the new model are: `new_feature`, `improvement`, `bug_fix`, `deprecated` (note: `announcement` category is gone, `deprecated` is new).

**Step 1: Create changelog-timeline.tsx**

```tsx
"use client";

import { useEffect, useState, useMemo, useCallback } from "react";
import { Bell, BellOff } from "lucide-react";
import type { ChangelogItemType } from "@procraft/shared";
import type { ChangelogVersionWithItems } from "@/features/changelog/queries";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { useChangelogUnread } from "@/features/changelog/use-changelog-unread";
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
  /** Full current preferences to pass through when toggling subscription */
  notificationPreferences: {
    product_updates: boolean;
    marketing: boolean;
    security_alerts: boolean;
  };
}

export function ChangelogTimeline({
  versions,
  isSubscribed: initialSubscribed,
  notificationPreferences,
}: ChangelogTimelineProps) {
  const { markSeen } = useChangelogUnread();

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
    async (checked: boolean) => {
      setSubscribed(checked);
      setSubscribing(true);
      const formData = new FormData();
      formData.set("product_updates", String(checked));
      formData.set(
        "marketing",
        String(notificationPreferences.marketing)
      );
      const result = await updateNotificationPreferences(formData);
      if (result.error) {
        toast.error(result.error);
        setSubscribed(!checked); // revert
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

        {/* Subscription toggle */}
        <div className="flex items-center justify-between rounded-lg border bg-card p-4">
          <div className="flex items-center gap-3">
            {subscribed ? (
              <Bell className="size-4 text-primary" />
            ) : (
              <BellOff className="size-4 text-muted-foreground" />
            )}
            <div>
              <p className="text-sm font-medium">Update notifications</p>
              <p className="text-xs text-muted-foreground">
                Get notified when new versions are released
              </p>
            </div>
          </div>
          <Switch
            checked={subscribed}
            onCheckedChange={handleSubscriptionToggle}
            disabled={subscribing}
          />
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
            className="h-8 text-xs"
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
                className="relative pl-8 pb-12 last:pb-0"
              >
                {/* Timeline line */}
                {!isLast && (
                  <div className="absolute left-[5px] top-3 bottom-0 w-px bg-border" />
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
                    v{version.version}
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
                      className="rounded-lg border bg-card p-4 transition-colors hover:bg-accent/50"
                    >
                      <div className="flex items-center gap-2.5 mb-1.5">
                        <TypeBadge type={item.type} />
                        <span className="text-sm font-medium">
                          {item.title}
                        </span>
                      </div>
                      {item.description && (
                        <p className="text-sm text-muted-foreground leading-relaxed">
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

**Step 2: Commit**

```bash
git add apps/web/src/features/changelog/components/changelog-timeline.tsx
git commit -m "feat(changelog): add version-based timeline component

Timeline view with filter pills, subscription toggle, version blocks
with typed item cards. Adapted from reference design to ShadCN/Tailwind."
```

---

### Task 7: User-Facing Page Update

**Files:**
- Modify: `apps/web/src/app/(dashboard)/dashboard/changelog/page.tsx`

**Context:** The page now needs to fetch published versions AND the user's notification preferences to seed the subscription toggle. Import the new `ChangelogTimeline` component.

**Step 1: Update the page**

Replace the entire file with:

```tsx
import { createClient } from "@/lib/supabase/server";
import { getPublishedChangelogVersions } from "@/features/changelog/queries";
import { ChangelogTimeline } from "@/features/changelog/components/changelog-timeline";

const DEFAULT_PREFERENCES = {
  product_updates: true,
  marketing: true,
  security_alerts: true,
};

export default async function ChangelogPage() {
  const supabase = await createClient();

  const [versions, { data: userData }] = await Promise.all([
    getPublishedChangelogVersions(),
    supabase.auth.getUser(),
  ]);

  let preferences = DEFAULT_PREFERENCES;

  if (userData?.user) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("notification_preferences")
      .eq("id", userData.user.id)
      .single();

    if (profile?.notification_preferences) {
      preferences = {
        ...DEFAULT_PREFERENCES,
        ...(profile.notification_preferences as Record<string, boolean>),
      };
    }
  }

  return (
    <ChangelogTimeline
      versions={versions}
      isSubscribed={preferences.product_updates}
      notificationPreferences={preferences}
    />
  );
}
```

**Step 2: Commit**

```bash
git add apps/web/src/app/(dashboard)/dashboard/changelog/page.tsx
git commit -m "feat(changelog): update user page to use timeline with subscription toggle"
```

---

### Task 8: Admin Version Panel Component

**Files:**
- Create: `apps/web/src/features/changelog/components/changelog-version-panel.tsx`

**Context:** This replaces `changelog-detail-panel.tsx`. Instead of a Tiptap rich text editor for a single entry, it shows version metadata fields at top + inline item management below. No Tiptap needed — items use simple title + description inputs. Follow the same panel pattern (sticky header, scrollable body, sticky footer). Read `apps/web/src/components/CLAUDE.md` for form patterns.

**Step 1: Create changelog-version-panel.tsx**

```tsx
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import { Plus, Trash2, X, GripVertical } from "lucide-react";
import type { ChangelogItemType } from "@procraft/shared";
import type {
  ChangelogVersionWithItems,
  ChangelogItemRow,
} from "@/features/changelog/queries";
import {
  createChangelogVersion,
  updateChangelogVersion,
  publishChangelogVersion,
  unpublishChangelogVersion,
  deleteChangelogVersion,
  createChangelogItem,
  updateChangelogItem,
  deleteChangelogItem,
} from "@/features/changelog/actions";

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

interface ChangelogVersionPanelProps {
  version: ChangelogVersionWithItems | null;
  onClose: () => void;
  onSaved: (id: string) => void;
  onDeleted: () => void;
}

export function ChangelogVersionPanel({
  version,
  onClose,
  onSaved,
  onDeleted,
}: ChangelogVersionPanelProps) {
  const router = useRouter();
  const isNew = !version;
  const isDraft = version?.status === "draft";
  const isPublished = version?.status === "published";

  // Version metadata
  const [versionName, setVersionName] = useState(version?.version ?? "");
  const [date, setDate] = useState(
    version?.date ?? new Date().toISOString().split("T")[0]
  );
  const [tag, setTag] = useState(version?.tag ?? "");
  const [saving, setSaving] = useState(false);

  // New item form
  const [showNewItem, setShowNewItem] = useState(false);
  const [newItemType, setNewItemType] = useState<ChangelogItemType>("new_feature");
  const [newItemTitle, setNewItemTitle] = useState("");
  const [newItemDescription, setNewItemDescription] = useState("");

  async function handleCreateVersion(publish: boolean) {
    if (!versionName.trim()) {
      toast.error("Version name is required");
      return;
    }
    setSaving(true);
    const result = await createChangelogVersion({
      version: versionName,
      date,
      tag: tag || null,
    });
    if (result.error) {
      toast.error(result.error);
    } else if (result.id) {
      if (publish) {
        const pubResult = await publishChangelogVersion(result.id);
        if (pubResult.error) {
          toast.error(pubResult.error);
        } else {
          toast.success("Version published");
        }
      } else {
        toast.success("Draft saved");
      }
      onSaved(result.id);
    }
    setSaving(false);
  }

  async function handleUpdateVersion() {
    if (!version || !versionName.trim()) return;
    setSaving(true);
    const result = await updateChangelogVersion(version.id, {
      version: versionName,
      date,
      tag: tag || null,
    });
    if (result.error) {
      toast.error(result.error);
    } else {
      toast.success("Version updated");
      router.refresh();
    }
    setSaving(false);
  }

  async function handlePublish() {
    if (!version) return;
    // Save first, then publish
    setSaving(true);
    const updateResult = await updateChangelogVersion(version.id, {
      version: versionName,
      date,
      tag: tag || null,
    });
    if (updateResult.error) {
      toast.error(updateResult.error);
      setSaving(false);
      return;
    }
    const result = await publishChangelogVersion(version.id);
    if (result.error) {
      toast.error(result.error);
    } else {
      toast.success("Version published");
      router.refresh();
    }
    setSaving(false);
  }

  async function handleUnpublish() {
    if (!version) return;
    setSaving(true);
    const result = await unpublishChangelogVersion(version.id);
    if (result.error) {
      toast.error(result.error);
    } else {
      toast.success("Version unpublished");
      router.refresh();
    }
    setSaving(false);
  }

  async function handleDelete() {
    if (!version) return;
    setSaving(true);
    const result = await deleteChangelogVersion(version.id);
    if (result.error) {
      toast.error(result.error);
    } else {
      toast.success("Version deleted");
      onDeleted();
    }
    setSaving(false);
  }

  async function handleAddItem() {
    if (!version || !newItemTitle.trim()) return;
    setSaving(true);
    const result = await createChangelogItem({
      versionId: version.id,
      type: newItemType,
      title: newItemTitle,
      description: newItemDescription,
    });
    if (result.error) {
      toast.error(result.error);
    } else {
      toast.success("Change added");
      setNewItemTitle("");
      setNewItemDescription("");
      setNewItemType("new_feature");
      setShowNewItem(false);
      router.refresh();
    }
    setSaving(false);
  }

  async function handleDeleteItem(itemId: string) {
    setSaving(true);
    const result = await deleteChangelogItem(itemId);
    if (result.error) {
      toast.error(result.error);
    } else {
      router.refresh();
    }
    setSaving(false);
  }

  return (
    <div className="flex flex-col h-full">
      {/* Sticky header */}
      <div className="shrink-0 p-4 md:p-6 pb-4 border-b bg-background">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-semibold">
            {isNew
              ? "New Version"
              : `v${version.version}`}
          </h2>
          <Button
            variant="ghost"
            size="icon"
            className="size-8 shrink-0"
            onClick={onClose}
          >
            <X className="size-4" />
            <span className="sr-only">Close</span>
          </Button>
        </div>
      </div>

      {/* Scrollable body */}
      <div className="flex-1 overflow-y-auto p-4 md:p-6 pt-4 space-y-6">
        {/* Version metadata */}
        <div className="space-y-4">
          <h3 className="text-sm font-semibold">Version Details</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label htmlFor="panel-version">Version</Label>
              <Input
                id="panel-version"
                value={versionName}
                onChange={(e) => setVersionName(e.target.value)}
                placeholder="e.g. 3.2.0"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="panel-date">Date</Label>
              <Input
                id="panel-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="panel-tag">Tag</Label>
              <Select value={tag} onValueChange={setTag}>
                <SelectTrigger id="panel-tag">
                  <SelectValue placeholder="None" />
                </SelectTrigger>
                <SelectContent position="popper" sideOffset={4} align="start">
                  <SelectItem value="none">None</SelectItem>
                  <SelectItem value="Latest">Latest</SelectItem>
                  <SelectItem value="Major">Major</SelectItem>
                  <SelectItem value="Beta">Beta</SelectItem>
                  <SelectItem value="Hotfix">Hotfix</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>

        {/* Only show items section after version is created */}
        {!isNew && (
          <>
            <Separator />

            {/* Items section */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold">
                  Changes ({version.items.length})
                </h3>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowNewItem(true)}
                  disabled={showNewItem}
                >
                  <Plus className="size-4 mr-1.5" />
                  Add change
                </Button>
              </div>

              {/* New item form */}
              {showNewItem && (
                <div className="rounded-lg border border-dashed p-4 space-y-3">
                  <div className="flex gap-3">
                    <Select
                      value={newItemType}
                      onValueChange={(v) =>
                        setNewItemType(v as ChangelogItemType)
                      }
                    >
                      <SelectTrigger className="w-[130px] shrink-0">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent
                        position="popper"
                        sideOffset={4}
                        align="start"
                      >
                        <SelectItem value="new_feature">New</SelectItem>
                        <SelectItem value="improvement">Improved</SelectItem>
                        <SelectItem value="bug_fix">Fixed</SelectItem>
                        <SelectItem value="deprecated">Deprecated</SelectItem>
                      </SelectContent>
                    </Select>
                    <Input
                      placeholder="Title"
                      value={newItemTitle}
                      onChange={(e) => setNewItemTitle(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && handleAddItem()}
                    />
                  </div>
                  <Textarea
                    placeholder="Description (optional)"
                    value={newItemDescription}
                    onChange={(e) => setNewItemDescription(e.target.value)}
                    rows={2}
                  />
                  <div className="flex justify-end gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setShowNewItem(false);
                        setNewItemTitle("");
                        setNewItemDescription("");
                      }}
                    >
                      Cancel
                    </Button>
                    <Button
                      size="sm"
                      onClick={handleAddItem}
                      disabled={saving || !newItemTitle.trim()}
                    >
                      {saving ? "Adding..." : "Add"}
                    </Button>
                  </div>
                </div>
              )}

              {/* Items list */}
              {version.items.length === 0 && !showNewItem ? (
                <div className="text-center py-8">
                  <p className="text-sm font-medium text-muted-foreground">
                    No changes yet
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Add your first change to this version.
                  </p>
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-3"
                    onClick={() => setShowNewItem(true)}
                  >
                    <Plus className="size-4 mr-1.5" />
                    Add change
                  </Button>
                </div>
              ) : (
                <div className="space-y-2">
                  {version.items.map((item) => {
                    const colors = typeColors[item.type];
                    return (
                      <div
                        key={item.id}
                        className="group flex items-start gap-3 rounded-lg border p-3"
                      >
                        <div className="pt-0.5 text-muted-foreground/40">
                          <GripVertical className="size-4" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1">
                            <span
                              className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-medium ${colors.bg} ${colors.text} ${colors.border}`}
                            >
                              {typeLabels[item.type]}
                            </span>
                            <span className="text-sm font-medium truncate">
                              {item.title}
                            </span>
                          </div>
                          {item.description && (
                            <p className="text-xs text-muted-foreground line-clamp-2">
                              {item.description}
                            </p>
                          )}
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-8 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity text-destructive hover:text-destructive hover:bg-destructive/10"
                          onClick={() => handleDeleteItem(item.id)}
                          disabled={saving}
                        >
                          <Trash2 className="size-3.5" />
                          <span className="sr-only">Delete</span>
                        </Button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Sticky footer */}
      <div className="shrink-0 border-t p-4 md:p-6 pt-4 bg-background">
        <div className="flex items-center justify-between">
          <div>
            {!isNew && (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button
                    variant="ghost"
                    className="text-destructive hover:text-destructive hover:bg-destructive/10"
                    disabled={saving}
                  >
                    Delete
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Delete this version?</AlertDialogTitle>
                    <AlertDialogDescription>
                      This will permanently delete v{version?.version} and all
                      its changes. This action cannot be undone.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction onClick={handleDelete}>
                      Delete
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}
          </div>
          <div className="flex items-center gap-2">
            {isNew && (
              <>
                <Button
                  variant="outline"
                  onClick={() => handleCreateVersion(false)}
                  disabled={saving}
                >
                  {saving ? "Saving..." : "Save Draft"}
                </Button>
                <Button
                  onClick={() => handleCreateVersion(true)}
                  disabled={saving}
                >
                  {saving ? "Publishing..." : "Publish"}
                </Button>
              </>
            )}

            {isDraft && (
              <>
                <Button
                  variant="outline"
                  onClick={handleUpdateVersion}
                  disabled={saving}
                >
                  {saving ? "Saving..." : "Save"}
                </Button>
                <Button onClick={handlePublish} disabled={saving}>
                  {saving ? "Publishing..." : "Publish"}
                </Button>
              </>
            )}

            {isPublished && (
              <>
                <Button
                  variant="outline"
                  onClick={handleUnpublish}
                  disabled={saving}
                >
                  {saving ? "Unpublishing..." : "Unpublish"}
                </Button>
                <Button onClick={handleUpdateVersion} disabled={saving}>
                  {saving ? "Saving..." : "Save"}
                </Button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
```

**Step 2: Commit**

```bash
git add apps/web/src/features/changelog/components/changelog-version-panel.tsx
git commit -m "feat(changelog): add admin version panel with inline item management"
```

---

### Task 9: Admin Version Table Component

**Files:**
- Create: `apps/web/src/features/changelog/components/changelog-version-table.tsx`

**Context:** This replaces `changelog-table.tsx`. Same 40/60 split-panel pattern, same Drawer pattern for mobile. Shows version name, status, date, items count. Uses `ChangelogVersionPanel` instead of `ChangelogDetailPanel`.

**Step 1: Create changelog-version-table.tsx**

```tsx
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useIsMobile } from "@/hooks/use-mobile";
import type { ChangelogVersionWithItems } from "@/features/changelog/queries";
import { ChangelogVersionPanel } from "./changelog-version-panel";

function formatDate(dateString: string): string {
  return new Date(dateString + "T00:00:00").toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

interface ChangelogVersionTableProps {
  versions: ChangelogVersionWithItems[];
}

export function ChangelogVersionTable({
  versions,
}: ChangelogVersionTableProps) {
  const router = useRouter();
  const isMobile = useIsMobile();
  const [selectedVersionId, setSelectedVersionId] = useState<
    string | "new" | null
  >(null);
  const panelOpen = !!selectedVersionId;

  const selectedVersion =
    selectedVersionId && selectedVersionId !== "new"
      ? versions.find((v) => v.id === selectedVersionId) ?? null
      : null;

  function handleSaved(id: string) {
    setSelectedVersionId(id);
    router.refresh();
  }

  function handleDeleted() {
    setSelectedVersionId(null);
    router.refresh();
  }

  function handleClose() {
    setSelectedVersionId(null);
  }

  if (versions.length === 0 && !panelOpen) {
    return (
      <div className="space-y-8">
        <div className="flex items-center justify-between">
          <div className="hidden md:block">
            <h1 className="text-3xl font-bold tracking-tight">Changelog</h1>
          </div>
          <Button onClick={() => setSelectedVersionId("new")}>
            New Version
          </Button>
        </div>

        <div className="flex flex-col items-center justify-center py-16 text-center">
          <p className="text-lg font-medium">No versions yet</p>
          <p className="text-sm text-muted-foreground mt-1">
            Create your first version to get started.
          </p>
          <Button
            className="mt-4"
            onClick={() => setSelectedVersionId("new")}
          >
            Create your first version
          </Button>
        </div>
      </div>
    );
  }

  const panelVersion = selectedVersionId === "new" ? null : selectedVersion;

  return (
    <>
      <div className="space-y-8">
        <div className="flex items-center justify-between">
          <div className="hidden md:block">
            <h1 className="text-3xl font-bold tracking-tight">Changelog</h1>
          </div>
          <Button onClick={() => setSelectedVersionId("new")}>
            New Version
          </Button>
        </div>

        <div className="flex gap-4">
          {/* Table */}
          <div
            className={`rounded-md border transition-all duration-300 min-w-0 ${
              panelOpen ? "w-full md:w-2/5" : "w-full"
            }`}
          >
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Version</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead
                    className={panelOpen ? "hidden" : "hidden sm:table-cell"}
                  >
                    Date
                  </TableHead>
                  <TableHead
                    className={panelOpen ? "hidden" : "hidden sm:table-cell"}
                  >
                    Changes
                  </TableHead>
                  <TableHead
                    className={panelOpen ? "hidden" : "hidden md:table-cell"}
                  >
                    Author
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {versions.map((version) => (
                  <TableRow
                    key={version.id}
                    className={`cursor-pointer hover:bg-muted/50 ${
                      selectedVersionId === version.id ? "bg-muted" : ""
                    }`}
                    onClick={() => setSelectedVersionId(version.id)}
                  >
                    <TableCell className="font-mono font-medium">
                      v{version.version}
                      {version.tag && (
                        <Badge variant="secondary" className="ml-2 text-[10px]">
                          {version.tag}
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          version.status === "published" ? "default" : "outline"
                        }
                      >
                        {version.status === "draft" ? "Draft" : "Published"}
                      </Badge>
                    </TableCell>
                    <TableCell
                      className={
                        panelOpen
                          ? "hidden"
                          : "hidden sm:table-cell text-muted-foreground"
                      }
                    >
                      {formatDate(version.date)}
                    </TableCell>
                    <TableCell
                      className={
                        panelOpen
                          ? "hidden"
                          : "hidden sm:table-cell text-muted-foreground"
                      }
                    >
                      {version.items.length}
                    </TableCell>
                    <TableCell
                      className={
                        panelOpen
                          ? "hidden"
                          : "hidden md:table-cell text-muted-foreground"
                      }
                    >
                      {version.author_name}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Desktop inline panel */}
          {panelOpen && !isMobile && (
            <div className="hidden md:flex md:flex-col md:w-3/5 border rounded-md max-h-[calc(100vh-12rem)] sticky top-24 overflow-hidden">
              <ChangelogVersionPanel
                key={selectedVersionId}
                version={panelVersion}
                onClose={handleClose}
                onSaved={handleSaved}
                onDeleted={handleDeleted}
              />
            </div>
          )}
        </div>
      </div>

      {/* Mobile drawer */}
      {isMobile && (
        <Drawer
          open={panelOpen}
          onOpenChange={(open) => !open && setSelectedVersionId(null)}
        >
          <DrawerContent className="h-[85vh]">
            <DrawerHeader className="sr-only">
              <DrawerTitle>
                {selectedVersionId === "new"
                  ? "New Version"
                  : "Edit Version"}
              </DrawerTitle>
            </DrawerHeader>
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
              {selectedVersionId && (
                <ChangelogVersionPanel
                  key={selectedVersionId}
                  version={panelVersion}
                  onClose={handleClose}
                  onSaved={handleSaved}
                  onDeleted={handleDeleted}
                />
              )}
            </div>
          </DrawerContent>
        </Drawer>
      )}
    </>
  );
}
```

**Step 2: Commit**

```bash
git add apps/web/src/features/changelog/components/changelog-version-table.tsx
git commit -m "feat(changelog): add admin version table with 40/60 split panel"
```

---

### Task 10: Admin Page Update

**Files:**
- Modify: `apps/web/src/app/(dashboard)/admin/changelog/page.tsx`

**Context:** Update to use new query and table component.

**Step 1: Update the page**

Replace the entire file with:

```tsx
import { getAllChangelogVersions } from "@/features/changelog/queries";
import { ChangelogVersionTable } from "@/features/changelog/components/changelog-version-table";

export default async function AdminChangelogPage() {
  const versions = await getAllChangelogVersions();
  return <ChangelogVersionTable versions={versions} />;
}
```

**Step 2: Commit**

```bash
git add apps/web/src/app/(dashboard)/admin/changelog/page.tsx
git commit -m "feat(changelog): update admin page to use version table"
```

---

### Task 11: Remove Old Files

**Files:**
- Delete: `apps/web/src/features/changelog/components/changelog-list.tsx`
- Delete: `apps/web/src/features/changelog/components/changelog-detail-panel.tsx`
- Delete: `apps/web/src/features/changelog/components/changelog-form.tsx`
- Delete: `apps/web/src/features/changelog/components/changelog-table.tsx`
- Delete: `apps/web/src/app/(dashboard)/admin/changelog/new/page.tsx`
- Delete: `apps/web/src/app/(dashboard)/admin/changelog/[id]/page.tsx`

**Context:** These files are replaced by the new version-based components. The standalone admin pages (`new`, `[id]`) are no longer needed since all editing happens in the split panel.

**Step 1: Delete old files**

```bash
rm apps/web/src/features/changelog/components/changelog-list.tsx
rm apps/web/src/features/changelog/components/changelog-detail-panel.tsx
rm apps/web/src/features/changelog/components/changelog-form.tsx
rm apps/web/src/features/changelog/components/changelog-table.tsx
rm -rf apps/web/src/app/\(dashboard\)/admin/changelog/new
rm -rf apps/web/src/app/\(dashboard\)/admin/changelog/\[id\]
```

**Step 2: Commit**

```bash
git add -A apps/web/src/features/changelog/components/changelog-list.tsx \
  apps/web/src/features/changelog/components/changelog-detail-panel.tsx \
  apps/web/src/features/changelog/components/changelog-form.tsx \
  apps/web/src/features/changelog/components/changelog-table.tsx \
  "apps/web/src/app/(dashboard)/admin/changelog/new" \
  "apps/web/src/app/(dashboard)/admin/changelog/[id]"
git commit -m "refactor(changelog): remove old entry-based components and pages"
```

---

### Task 12: Update Navigation

**Files:**
- Modify: `apps/web/src/lib/nav.ts` (if needed)

**Context:** Check if `pageRoutes` still maps correctly. The admin sub-pages (`/admin/changelog/new`, `/admin/changelog/[id]`) are gone — remove their route entries if present. The main routes (`/admin/changelog`, `/dashboard/changelog`) stay the same.

**Step 1: Remove sub-page routes from nav.ts**

Check `apps/web/src/lib/nav.ts` for any references to `/admin/changelog/new` or `/admin/changelog/[id]` in `pageRoutes`. Remove them if present. The main entries for `/admin/changelog` and `/dashboard/changelog` should remain unchanged.

**Step 2: Commit (if changes were made)**

```bash
git add apps/web/src/lib/nav.ts
git commit -m "fix(nav): remove old changelog sub-page routes"
```

---

### Task 13: Update Notification Settings Label

**Files:**
- Modify: `apps/web/src/features/settings/components/notification-form.tsx`

**Context:** The `product_updates` toggle description should clearly mention changelog/version notifications since users can now toggle it from the changelog page too. Small wording update.

**Step 1: Update the description**

In `notification-form.tsx`, change the `product_updates` entry in `notificationOptions`:

From:
```typescript
{ key: "product_updates" as const, label: "Product updates", description: "New features, improvements, and changelog updates.", disabled: false },
```

To:
```typescript
{ key: "product_updates" as const, label: "Product updates", description: "New version releases, features, and improvements from the changelog.", disabled: false },
```

**Step 2: Commit**

```bash
git add apps/web/src/features/settings/components/notification-form.tsx
git commit -m "fix(settings): update product updates description to mention changelog"
```

---

### Task 14: Update CLAUDE.md Documentation

**Files:**
- Modify: `apps/web/src/features/changelog/CLAUDE.md`

**Context:** Update the feature documentation to reflect the new version-based architecture.

**Step 1: Rewrite the CLAUDE.md**

```markdown
# Changelog Feature

Version-based changelog system. Admins create versioned releases with typed change items. Users see a timeline view with filter pills and can subscribe/unsubscribe from update notifications.

## Files

- `queries.ts` — Server-side query functions (getAllChangelogVersions, getPublishedChangelogVersions, getChangelogVersion, hasUnreadChangelog)
- `actions.ts` — Server actions for version CRUD (create/update/publish/unpublish/delete), item CRUD (create/update/delete/reorder), markChangelogSeen, and private sendChangelogNotifications helper
- `use-changelog-unread.ts` — Client-side real-time unread tracking hook (singleton store with ref-counting, Supabase Realtime subscription on changelog_versions)
- `components/changelog-timeline.tsx` — User-facing timeline view with filter pills, subscription toggle, version blocks with typed item cards
- `components/changelog-version-table.tsx` — Admin table with 40/60 split panel (desktop) / Drawer (mobile). Lists versions with status, date, item count.
- `components/changelog-version-panel.tsx` — Admin create/edit panel for versions with inline item management (add/delete items, version metadata fields)

## Database

Two tables:
- `changelog_versions` — version metadata (version string, date, tag, status, published_at, author_id)
- `changelog_items` — typed change items per version (type, title, description, sort_order). FK to versions with CASCADE delete.

Item types: `new_feature`, `improvement`, `bug_fix`, `deprecated`

## Unread Tracking

`profiles.changelog_last_seen_at` stores when user last viewed the changelog. Badge shows when any published version has `published_at > changelog_last_seen_at`.

Realtime subscription on `changelog_versions` INSERT + UPDATE. When a published version arrives, sets `hasUnread = true`.

## Notification Subscription

User-controlled via `notification_preferences.product_updates` (JSONB on profiles). Toggle appears on:
- Changelog page (top of timeline)
- Settings > Notifications page

Both use the same preference and the same `updateNotificationPreferences` action.

On publish, `sendChangelogNotifications()` fans out to users where `product_updates` is not explicitly `false`. Default is subscribed.

## Categories / Item Types

- `new_feature` — New (green badge)
- `improvement` — Improved (blue badge)
- `bug_fix` — Fixed (amber badge)
- `deprecated` — Deprecated (red badge)
```

**Step 2: Commit**

```bash
git add apps/web/src/features/changelog/CLAUDE.md
git commit -m "docs: update changelog CLAUDE.md for version-based architecture"
```

---

### Task 15: Install Textarea Component (if missing)

**Context:** The admin panel uses `<Textarea>` from ShadCN. Check if it's installed. If not, install it.

**Step 1: Check if textarea exists**

```bash
ls apps/web/src/components/ui/textarea.tsx
```

If not found:
```bash
cd apps/web && npx shadcn@latest add textarea
```

**Step 2: Commit (if installed)**

```bash
git add apps/web/src/components/ui/textarea.tsx
git commit -m "chore: add shadcn textarea component"
```

---

### Task 16: Build Verification

**Step 1: Run the build**

```bash
npm run build:web
```

Expected: Build succeeds with no TypeScript errors.

**Step 2: Fix any issues**

If there are import errors from removed types (e.g. `ChangelogEntry`, `ChangelogCategory` referenced elsewhere), update those imports to use the new types.

**Step 3: Commit any fixes**

```bash
git add -A
git commit -m "fix: resolve build errors from changelog redesign"
```

---

### Task 17: Update Root CLAUDE.md

**Files:**
- Modify: `CLAUDE.md` (root)

**Context:** The root CLAUDE.md has a Changelog section that references old concepts (categories like `announcement`, `send_notification` toggle). Update it.

**Step 1: Update the Changelog section**

Find the `## Changelog` section and replace with:

```markdown
## Changelog

Version-based changelog / "What's New" system:

- **Database:** `changelog_versions` + `changelog_items` tables. Draft/publish workflow. Unread tracking via `profiles.changelog_last_seen_at`
- **Admin UI:** `/admin/changelog` — version list with 40/60 split panel. Create versions, add typed items (new_feature, improvement, bug_fix, deprecated), publish/unpublish
- **User UI (Web):** `/dashboard/changelog` — timeline view with filter pills, subscription toggle. "What's New" link in sidebar with unread dot badge
- **User UI (Mobile):** You tab -> "What's New" screen with badge indicator
- **Item types:** `new_feature`, `improvement`, `bug_fix`, `deprecated` (displayed as colored badges)
- **Notifications:** User-controlled via `notification_preferences.product_updates`. Publishing auto-notifies subscribed users via existing notification pipeline
- **Server actions:** `apps/web/src/features/changelog/actions.ts`
- **Feature docs:** `apps/web/src/features/changelog/CLAUDE.md`
```

**Step 2: Commit**

```bash
git add CLAUDE.md
git commit -m "docs: update root CLAUDE.md changelog section for version-based model"
```
