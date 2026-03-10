# Changelog / What's New — Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add an admin-managed changelog system with rich text entries, draft/publish workflow, unread badge tracking, and optional notification integration.

**Architecture:** New `changelog_entries` table with RLS. Admin CRUD via server actions. Tiptap v3 rich text editor (already installed). Unread tracking via `profiles.changelog_last_seen_at` column. Web sidebar + mobile You tab get a "What's New" link with dot badge. Publishing can optionally notify all users via existing notification pipeline.

**Tech Stack:** Supabase (Postgres + RLS + Realtime), Next.js server actions, Tiptap v3 rich text editor, Expo/React Native, `@procraft/shared` types.

**Design doc:** `docs/plans/2026-02-28-changelog-design.md`

---

### Task 1: Database Migration — `changelog_entries` table + profiles column

**Files:**
- Create: `supabase/migrations/YYYYMMDDHHMMSS_add_changelog_entries.sql`

**Step 1: Write the migration**

```sql
-- Create changelog_entries table
CREATE TABLE public.changelog_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  body text DEFAULT '',
  category text NOT NULL CHECK (category IN ('new_feature', 'improvement', 'bug_fix', 'announcement')),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  published_at timestamptz,
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  send_notification boolean DEFAULT false,
  action_url text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Add changelog_last_seen_at to profiles for unread tracking
ALTER TABLE public.profiles ADD COLUMN changelog_last_seen_at timestamptz;

-- Enable RLS
ALTER TABLE public.changelog_entries ENABLE ROW LEVEL SECURITY;

-- All authenticated users can read published entries
CREATE POLICY "Users can read published changelog entries"
  ON public.changelog_entries FOR SELECT
  TO authenticated
  USING (status = 'published');

-- Admins can read all entries (drafts + published)
CREATE POLICY "Admins can read all changelog entries"
  ON public.changelog_entries FOR SELECT
  TO authenticated
  USING (public.is_admin());

-- Admins can insert
CREATE POLICY "Admins can create changelog entries"
  ON public.changelog_entries FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

-- Admins can update
CREATE POLICY "Admins can update changelog entries"
  ON public.changelog_entries FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Admins can delete
CREATE POLICY "Admins can delete changelog entries"
  ON public.changelog_entries FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- Index for user-facing queries (published entries, newest first)
CREATE INDEX idx_changelog_entries_published
  ON public.changelog_entries (published_at DESC)
  WHERE status = 'published';

-- Updated_at trigger (reuse existing pattern)
CREATE TRIGGER set_changelog_entries_updated_at
  BEFORE UPDATE ON public.changelog_entries
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();
```

**Step 2: Apply migration locally**

Run: `npx supabase migration new add_changelog_entries` (to get timestamp filename), then paste SQL into that file.
Run: `npx supabase db push --local`
Expected: Migration applies without errors.

**Step 3: Verify in Supabase Studio**

Open http://127.0.0.1:54323 → Table Editor → confirm `changelog_entries` table exists with correct columns and `profiles` has `changelog_last_seen_at`.

**Step 4: Commit**

```bash
git add supabase/migrations/*_add_changelog_entries.sql
git commit -m "feat(db): add changelog_entries table and profiles.changelog_last_seen_at"
```

---

### Task 2: Shared Types

**Files:**
- Modify: `packages/shared/src/types.ts` — add `ChangelogEntry` and `ChangelogCategory` types
- Modify: `packages/shared/src/index.ts` — export new types

**Step 1: Add types to `packages/shared/src/types.ts`**

Add at the end of the file:

```ts
// Changelog
export type ChangelogCategory = "new_feature" | "improvement" | "bug_fix" | "announcement";
export type ChangelogStatus = "draft" | "published";

export interface ChangelogEntry {
  id: string;
  title: string;
  body: string;
  category: ChangelogCategory;
  status: ChangelogStatus;
  published_at: string | null;
  author_id: string;
  send_notification: boolean;
  action_url: string | null;
  created_at: string;
  updated_at: string;
}
```

**Step 2: Export from `packages/shared/src/index.ts`**

Add to the type exports:

```ts
export type {
  // ... existing exports
  ChangelogEntry,
  ChangelogCategory,
  ChangelogStatus,
} from "./types";
```

**Step 3: Commit**

```bash
git add packages/shared/src/types.ts packages/shared/src/index.ts
git commit -m "feat(shared): add ChangelogEntry, ChangelogCategory, ChangelogStatus types"
```

---

### Task 3: Changelog Queries

**Files:**
- Create: `apps/web/src/features/changelog/queries.ts`

**Step 1: Create the queries file**

Reference patterns from `apps/web/src/features/content/queries.ts`. Read `apps/web/src/lib/supabase/server.ts` for the `createClient` import.

```ts
"use server";

import { createClient } from "@/lib/supabase/server";
import type { ChangelogCategory, ChangelogStatus } from "@procraft/shared";

export interface ChangelogEntryWithAuthor {
  id: string;
  title: string;
  body: string;
  category: ChangelogCategory;
  status: ChangelogStatus;
  published_at: string | null;
  author_id: string;
  author_name: string;
  send_notification: boolean;
  action_url: string | null;
  created_at: string;
  updated_at: string;
}

/** Fetch all changelog entries (admin view — includes drafts) */
export async function getAllChangelogEntries(): Promise<ChangelogEntryWithAuthor[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("changelog_entries")
    .select("*, profiles:author_id(first_name, last_name)")
    .order("created_at", { ascending: false });

  if (error) throw new Error(error.message);

  return (data ?? []).map((entry) => {
    const profile = entry.profiles as unknown as { first_name: string; last_name: string } | null;
    return {
      ...entry,
      author_name: profile ? `${profile.first_name ?? ""} ${profile.last_name ?? ""}`.trim() : "Unknown",
      profiles: undefined,
    } as ChangelogEntryWithAuthor;
  });
}

/** Fetch published changelog entries (user view) */
export async function getPublishedChangelogEntries(): Promise<ChangelogEntryWithAuthor[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("changelog_entries")
    .select("*, profiles:author_id(first_name, last_name)")
    .eq("status", "published")
    .order("published_at", { ascending: false });

  if (error) throw new Error(error.message);

  return (data ?? []).map((entry) => {
    const profile = entry.profiles as unknown as { first_name: string; last_name: string } | null;
    return {
      ...entry,
      author_name: profile ? `${profile.first_name ?? ""} ${profile.last_name ?? ""}`.trim() : "Unknown",
      profiles: undefined,
    } as ChangelogEntryWithAuthor;
  });
}

/** Fetch a single changelog entry by ID */
export async function getChangelogEntry(id: string): Promise<ChangelogEntryWithAuthor | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("changelog_entries")
    .select("*, profiles:author_id(first_name, last_name)")
    .eq("id", id)
    .single();

  if (error) return null;

  const profile = data.profiles as unknown as { first_name: string; last_name: string } | null;
  return {
    ...data,
    author_name: profile ? `${profile.first_name ?? ""} ${profile.last_name ?? ""}`.trim() : "Unknown",
    profiles: undefined,
  } as ChangelogEntryWithAuthor;
}

/** Check if user has unread changelog entries */
export async function hasUnreadChangelog(userId: string): Promise<boolean> {
  const supabase = await createClient();

  // Get user's last seen timestamp
  const { data: profile } = await supabase
    .from("profiles")
    .select("changelog_last_seen_at")
    .eq("id", userId)
    .single();

  const lastSeen = profile?.changelog_last_seen_at;

  // Count published entries newer than last seen
  let query = supabase
    .from("changelog_entries")
    .select("id", { count: "exact", head: true })
    .eq("status", "published");

  if (lastSeen) {
    query = query.gt("published_at", lastSeen);
  }

  const { count } = await query;
  return (count ?? 0) > 0;
}
```

**Step 2: Commit**

```bash
git add apps/web/src/features/changelog/queries.ts
git commit -m "feat(web): add changelog query functions"
```

---

### Task 4: Changelog Server Actions

**Files:**
- Create: `apps/web/src/features/changelog/actions.ts`

**Step 1: Create the actions file**

Follow patterns from `apps/web/src/features/admin/actions.ts` — use `requireAdmin()`, `createClient()`, `logActivity()`, `revalidatePath()`.

Read `apps/web/src/features/notifications/actions.ts` for the `createNotification` import and call signature.

```ts
"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { requireAdmin } from "@/features/auth/roles";
import { logActivity } from "@/features/activity/helpers";
import { createNotification } from "@/features/notifications/actions";
import type { ChangelogCategory } from "@procraft/shared";

export async function createChangelogEntry(formData: FormData) {
  await requireAdmin();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated" };

  const title = formData.get("title") as string;
  const body = formData.get("body") as string;
  const category = formData.get("category") as ChangelogCategory;
  const actionUrl = formData.get("action_url") as string | null;
  const sendNotification = formData.get("send_notification") === "true";
  const publish = formData.get("publish") === "true";

  if (!title?.trim()) return { error: "Title is required" };
  if (!category) return { error: "Category is required" };

  const { data, error } = await supabase
    .from("changelog_entries")
    .insert({
      title: title.trim(),
      body: body ?? "",
      category,
      status: publish ? "published" : "draft",
      published_at: publish ? new Date().toISOString() : null,
      author_id: user.id,
      send_notification: sendNotification,
      action_url: actionUrl?.trim() || null,
    })
    .select("id")
    .single();

  if (error) return { error: error.message };

  await logActivity(supabase, {
    userId: user.id,
    actorId: user.id,
    category: "admin",
    action: publish ? "changelog_published" : "changelog_created",
    description: `${publish ? "Published" : "Created draft"} changelog entry: ${title}`,
    targetType: "changelog_entry",
    metadata: { entry_id: data.id, category },
  });

  // Send notifications to all active users if publishing with notification
  if (publish && sendNotification) {
    await sendChangelogNotifications(title, body, data.id);
  }

  revalidatePath("/admin/changelog");
  revalidatePath("/dashboard/changelog");
  return { error: null, id: data.id };
}

export async function updateChangelogEntry(id: string, formData: FormData) {
  await requireAdmin();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated" };

  const title = formData.get("title") as string;
  const body = formData.get("body") as string;
  const category = formData.get("category") as ChangelogCategory;
  const actionUrl = formData.get("action_url") as string | null;
  const sendNotification = formData.get("send_notification") === "true";

  if (!title?.trim()) return { error: "Title is required" };
  if (!category) return { error: "Category is required" };

  const { error } = await supabase
    .from("changelog_entries")
    .update({
      title: title.trim(),
      body: body ?? "",
      category,
      send_notification: sendNotification,
      action_url: actionUrl?.trim() || null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);

  if (error) return { error: error.message };

  await logActivity(supabase, {
    userId: user.id,
    actorId: user.id,
    category: "admin",
    action: "changelog_updated",
    description: `Updated changelog entry: ${title}`,
    targetType: "changelog_entry",
    metadata: { entry_id: id, category },
  });

  revalidatePath("/admin/changelog");
  revalidatePath("/dashboard/changelog");
  return { error: null };
}

export async function publishChangelogEntry(id: string) {
  await requireAdmin();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated" };

  // Fetch entry to get details for notification
  const { data: entry, error: fetchError } = await supabase
    .from("changelog_entries")
    .select("title, body, send_notification, status")
    .eq("id", id)
    .single();

  if (fetchError || !entry) return { error: "Entry not found" };
  if (entry.status === "published") return { error: "Already published" };

  const { error } = await supabase
    .from("changelog_entries")
    .update({
      status: "published",
      published_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);

  if (error) return { error: error.message };

  await logActivity(supabase, {
    userId: user.id,
    actorId: user.id,
    category: "admin",
    action: "changelog_published",
    description: `Published changelog entry: ${entry.title}`,
    targetType: "changelog_entry",
    metadata: { entry_id: id },
  });

  if (entry.send_notification) {
    await sendChangelogNotifications(entry.title, entry.body, id);
  }

  revalidatePath("/admin/changelog");
  revalidatePath("/dashboard/changelog");
  return { error: null };
}

export async function unpublishChangelogEntry(id: string) {
  await requireAdmin();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated" };

  const { data: entry } = await supabase
    .from("changelog_entries")
    .select("title")
    .eq("id", id)
    .single();

  const { error } = await supabase
    .from("changelog_entries")
    .update({
      status: "draft",
      published_at: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);

  if (error) return { error: error.message };

  await logActivity(supabase, {
    userId: user.id,
    actorId: user.id,
    category: "admin",
    action: "changelog_unpublished",
    description: `Unpublished changelog entry: ${entry?.title}`,
    targetType: "changelog_entry",
    metadata: { entry_id: id },
  });

  revalidatePath("/admin/changelog");
  revalidatePath("/dashboard/changelog");
  return { error: null };
}

export async function deleteChangelogEntry(id: string) {
  await requireAdmin();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated" };

  const { data: entry } = await supabase
    .from("changelog_entries")
    .select("title")
    .eq("id", id)
    .single();

  const { error } = await supabase
    .from("changelog_entries")
    .delete()
    .eq("id", id);

  if (error) return { error: error.message };

  await logActivity(supabase, {
    userId: user.id,
    actorId: user.id,
    category: "admin",
    action: "changelog_deleted",
    description: `Deleted changelog entry: ${entry?.title}`,
    targetType: "changelog_entry",
    metadata: { entry_id: id },
  });

  revalidatePath("/admin/changelog");
  revalidatePath("/dashboard/changelog");
  return { error: null };
}

export async function markChangelogSeen() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;

  await supabase
    .from("profiles")
    .update({ changelog_last_seen_at: new Date().toISOString() })
    .eq("id", user.id);

  revalidatePath("/dashboard");
}

/** Send product_updates notification to all active users */
async function sendChangelogNotifications(title: string, body: string, entryId: string) {
  const serviceClient = createServiceClient();

  // Get all active user IDs
  const { data: users } = await serviceClient
    .from("profiles")
    .select("id")
    .eq("status", "active");

  if (!users?.length) return;

  // Strip HTML tags for notification body, truncate to 200 chars
  const plainBody = body.replace(/<[^>]*>/g, "").trim();
  const truncatedBody = plainBody.length > 200 ? plainBody.slice(0, 197) + "..." : plainBody;

  // Send notifications in parallel (batched)
  const promises = users.map((u) =>
    createNotification({
      userId: u.id,
      type: "system",
      title: `What's New: ${title}`,
      body: truncatedBody || title,
      actionUrl: "/dashboard/changelog",
      metadata: { changelog_entry_id: entryId },
    })
  );

  await Promise.allSettled(promises);
}
```

**Step 2: Commit**

```bash
git add apps/web/src/features/changelog/actions.ts
git commit -m "feat(web): add changelog CRUD server actions with notification integration"
```

---

### Task 5: Admin Nav + Page Routes

**Files:**
- Modify: `apps/web/src/lib/nav.ts` — add admin changelog nav item and page route

**Step 1: Update nav.ts**

Add `Newspaper` import from `lucide-react`. Add to `adminNavItems` array (before Testing):

```ts
{ title: "Changelog", href: "/admin/changelog", icon: Newspaper },
```

Add to `pageRoutes`:

```ts
"/admin/changelog": {
  title: "Changelog",
  description: "Manage changelog entries",
},
"/dashboard/changelog": {
  title: "What's New",
  description: "See what's changed",
},
```

**Step 2: Verify**

Run: `npm run build:web` — should compile without errors.

**Step 3: Commit**

```bash
git add apps/web/src/lib/nav.ts
git commit -m "feat(web): add changelog to admin nav and page routes"
```

---

### Task 6: Admin Changelog List Page

**Files:**
- Create: `apps/web/src/app/(dashboard)/admin/changelog/page.tsx`
- Create: `apps/web/src/features/changelog/components/changelog-table.tsx`

**Step 1: Create the admin page (server component)**

```tsx
// apps/web/src/app/(dashboard)/admin/changelog/page.tsx
import { getAllChangelogEntries } from "@/features/changelog/queries";
import { ChangelogTable } from "@/features/changelog/components/changelog-table";

export default async function AdminChangelogPage() {
  const entries = await getAllChangelogEntries();
  return <ChangelogTable entries={entries} />;
}
```

**Step 2: Create the changelog table client component**

Read `apps/web/src/features/invites/components/admin-invite-table.tsx` for table patterns (ShadCN Table, Badge, Button, toast). Read `apps/web/src/components/CLAUDE.md` for component standards.

Build `ChangelogTable` with:
- Header: h1 "Changelog" + "New Entry" button (links to `/admin/changelog/new`)
- ShadCN `Table` with columns: Title, Category (colored Badge), Status (Badge), Published date (relative), Author
- Click row → navigate to `/admin/changelog/[id]`
- Empty state message when no entries exist
- Category badge colors: `new_feature` = green/default, `improvement` = blue/secondary, `bug_fix` = red/destructive, `announcement` = purple/outline

Reference UI standards from `apps/web/src/app/CLAUDE.md` for heading sizes and spacing.

**Step 3: Verify**

Run: `npm run dev:web` → navigate to `/admin/changelog` → should show empty table with "New Entry" button.

**Step 4: Commit**

```bash
git add apps/web/src/app/(dashboard)/admin/changelog/page.tsx apps/web/src/features/changelog/components/changelog-table.tsx
git commit -m "feat(web): add admin changelog list page with table"
```

---

### Task 7: Admin Changelog Entry Form (Create + Edit)

**Files:**
- Create: `apps/web/src/app/(dashboard)/admin/changelog/new/page.tsx`
- Create: `apps/web/src/app/(dashboard)/admin/changelog/[id]/page.tsx`
- Create: `apps/web/src/features/changelog/components/changelog-form.tsx`

**Step 1: Create the changelog form component**

Read `apps/web/src/features/content/components/content-editor.tsx` carefully — reuse the same Tiptap editor setup (extensions, toolbar, expand-to-dialog pattern). The form wraps the editor with additional fields.

Build `ChangelogForm` with:
- Props: `entry?: ChangelogEntryWithAuthor` (undefined for create, populated for edit)
- Title: `Input` field
- Category: `Select` with options (New Feature, Improvement, Bug Fix, Announcement)
- Rich text body: Tiptap editor with same extensions (StarterKit, Link, Placeholder) and toolbar (Bold, Italic, H2, H3, BulletList, OrderedList, Blockquote, Link, Undo, Redo, Expand)
- Action URL: optional `Input` field
- Send notification: `Switch` toggle with label
- Actions:
  - For new entries: "Save Draft" button, "Publish" button
  - For existing drafts: "Save", "Publish" button
  - For published entries: "Save", "Unpublish" button
  - "Delete" button with `AlertDialog` confirmation (edit mode only)
- Uses `createChangelogEntry` / `updateChangelogEntry` / `publishChangelogEntry` / `unpublishChangelogEntry` / `deleteChangelogEntry` actions
- Shows Sonner `toast` on success/error
- Navigates back to `/admin/changelog` after create/delete

**Step 2: Create the "new" page**

```tsx
// apps/web/src/app/(dashboard)/admin/changelog/new/page.tsx
import { ChangelogForm } from "@/features/changelog/components/changelog-form";

export default function NewChangelogEntryPage() {
  return <ChangelogForm />;
}
```

**Step 3: Create the edit page**

```tsx
// apps/web/src/app/(dashboard)/admin/changelog/[id]/page.tsx
import { notFound } from "next/navigation";
import { getChangelogEntry } from "@/features/changelog/queries";
import { ChangelogForm } from "@/features/changelog/components/changelog-form";

export default async function EditChangelogEntryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const entry = await getChangelogEntry(id);
  if (!entry) notFound();
  return <ChangelogForm entry={entry} />;
}
```

**Step 4: Verify**

Run: `npm run dev:web` → navigate to `/admin/changelog/new` → create a draft entry → verify it appears in the table → click to edit → publish it → verify status changes.

**Step 5: Commit**

```bash
git add apps/web/src/app/(dashboard)/admin/changelog/ apps/web/src/features/changelog/components/changelog-form.tsx
git commit -m "feat(web): add admin changelog create/edit form with Tiptap editor"
```

---

### Task 8: User-Facing Changelog Page (Web)

**Files:**
- Create: `apps/web/src/app/(dashboard)/dashboard/changelog/page.tsx`
- Create: `apps/web/src/features/changelog/components/changelog-list.tsx`

**Step 1: Create the user-facing list component**

Build `ChangelogList` with:
- Reverse-chronological list of published entries
- Each entry rendered as a card or section:
  - Category badge (colored)
  - Title (h2 or h3)
  - Published date + author name in muted text
  - HTML body rendered in a `div` with `prose prose-sm dark:prose-invert` classes
  - Sanitize HTML with `isomorphic-dompurify` before rendering via `dangerouslySetInnerHTML`
- Empty state: friendly message like "No updates yet. Check back soon!"

**Step 2: Create the page (server component)**

```tsx
// apps/web/src/app/(dashboard)/dashboard/changelog/page.tsx
import { getPublishedChangelogEntries } from "@/features/changelog/queries";
import { markChangelogSeen } from "@/features/changelog/actions";
import { ChangelogList } from "@/features/changelog/components/changelog-list";

export default async function ChangelogPage() {
  const entries = await getPublishedChangelogEntries();
  // Mark as seen when user opens the page
  await markChangelogSeen();
  return <ChangelogList entries={entries} />;
}
```

**Step 3: Verify**

Run: `npm run dev:web` → publish a changelog entry from admin → navigate to `/dashboard/changelog` → should see the published entry with formatted HTML body.

**Step 4: Commit**

```bash
git add apps/web/src/app/(dashboard)/dashboard/changelog/ apps/web/src/features/changelog/components/changelog-list.tsx
git commit -m "feat(web): add user-facing changelog page"
```

---

### Task 9: Web Sidebar "What's New" Link with Unread Badge

**Files:**
- Modify: `apps/web/src/components/app-sidebar.tsx` — add "What's New" link with dot badge below main nav
- Modify: `apps/web/src/components/mobile-nav.tsx` — add "What's New" link with dot badge
- Modify: `apps/web/src/app/(dashboard)/layout.tsx` — pass `hasUnreadChangelog` to sidebar

**Step 1: Pass unread state from layout to sidebar**

In `apps/web/src/app/(dashboard)/layout.tsx`, call `hasUnreadChangelog(userId)` and pass the result to `AppSidebar` as a new prop.

**Step 2: Add "What's New" to the sidebar**

In `app-sidebar.tsx`:
- Add a "What's New" link after the main `navItems` loop, before the admin section
- Use `Newspaper` icon from `lucide-react`
- Show a small colored dot badge (e.g. `bg-primary rounded-full size-2`) next to the label when `hasUnreadChangelog` is true
- Link to `/dashboard/changelog`
- Handle both collapsed and expanded sidebar states

**Step 3: Add "What's New" to mobile nav**

In `mobile-nav.tsx`:
- Add a "What's New" row in the main nav section (after Dashboard, before Admin)
- Same dot badge for unread state
- Pass `hasUnreadChangelog` via props from `AppSidebar`

**Step 4: Verify**

Run: `npm run dev:web` → publish a changelog entry → verify dot badge appears on sidebar → click "What's New" → badge should disappear after viewing.

**Step 5: Commit**

```bash
git add apps/web/src/components/app-sidebar.tsx apps/web/src/components/mobile-nav.tsx apps/web/src/app/(dashboard)/layout.tsx
git commit -m "feat(web): add What's New sidebar link with unread badge"
```

---

### Task 10: Mobile Changelog Screen

**Files:**
- Create: `apps/mobile/app/(app)/(tabs)/you/changelog.tsx`
- Modify: `apps/mobile/app/(app)/(tabs)/you/index.tsx` — add "What's New" row

**Step 1: Create the mobile changelog screen**

Read `apps/mobile/CLAUDE.md` and `apps/mobile/UI_STANDARDS.md` for mobile UI patterns. Read existing screens like `apps/mobile/app/(app)/(tabs)/notifications.tsx` for layout patterns.

Build the screen with:
- `ScreenLayout` + `ScreenHeader` with back button and title "What's New"
- Fetch published changelog entries from Supabase directly (mobile uses Supabase client, not server actions)
- Render entries as cards in a `ScrollView` or `FlatList`
- Each card: category badge, title, published date, author, HTML body rendered with a WebView or simplified text
- For HTML rendering: use `react-native-render-html` if available, or strip HTML to plain text as a simpler approach. Check what's already installed in `apps/mobile/package.json`.
- Mark changelog as seen on screen mount (update `profiles.changelog_last_seen_at`)

**Step 2: Add "What's New" row to You tab**

In `apps/mobile/app/(app)/(tabs)/you/index.tsx`:
- Add a new section before Sign Out (or in a new "App" section)
- `SettingsRow` with icon `gift` or `file-text`, label "What's New"
- Show dot badge when unread entries exist (query `changelog_entries` where `published_at > changelog_last_seen_at`)
- `onPress` → `router.push("/(app)/(tabs)/you/changelog")`

**Step 3: Verify**

Run: `npm run dev:mobile` → publish changelog entry from web admin → verify "What's New" row appears in You tab → tap to view entries → verify badge clears.

**Step 4: Commit**

```bash
git add apps/mobile/app/(app)/(tabs)/you/changelog.tsx apps/mobile/app/(app)/(tabs)/you/index.tsx
git commit -m "feat(mobile): add What's New screen and You tab link with badge"
```

---

### Task 11: CLAUDE.md Documentation Updates

**Files:**
- Create: `apps/web/src/features/changelog/CLAUDE.md`
- Modify: `CLAUDE.md` (root) — add Changelog section

**Step 1: Create feature CLAUDE.md**

Document the changelog feature architecture in `apps/web/src/features/changelog/CLAUDE.md`:
- File structure overview
- Query functions
- Server actions
- Components
- How unread tracking works
- How notification integration works

**Step 2: Update root CLAUDE.md**

Add a "## Changelog" section (after "## Onboarding") documenting:
- Overview (admin-managed, structured entries, draft/publish)
- Database table
- Admin route
- User route
- Unread tracking mechanism
- Notification integration
- Mobile screen

**Step 3: Update roadmap**

Update `docs/2026-02-26-future-features-roadmap.md` — mark Changelog as complete.

**Step 4: Commit**

```bash
git add apps/web/src/features/changelog/CLAUDE.md CLAUDE.md docs/2026-02-26-future-features-roadmap.md
git commit -m "docs: add changelog feature documentation and CLAUDE.md updates"
```
