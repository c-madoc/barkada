# Updates Feed Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Expand the changelog system into a unified "Updates" feed that includes announcements alongside changelog versions, with rich text editing, admin tabs, and a mixed timeline.

**Architecture:** New `announcements` table with same draft/publish + RLS pattern as `changelog_versions`. Admin page gets tabbed layout. User-facing page becomes a mixed timeline merging both content types. Existing Realtime hooks expand to subscribe to announcements. Notification pipeline reused for announcement publishing.

**Tech Stack:** Next.js 16 (App Router), Supabase (Postgres + Realtime + Storage), Tiptap (rich text), ShadCN UI, Tailwind v4, `@procraft/shared` types

---

### Task 1: Database Migration — Announcements Table + Column Rename

**Files:**
- Create: `supabase/migrations/<timestamp>_add_announcements.sql`

**Step 1: Write the migration**

Apply via Supabase MCP `apply_migration`:

```sql
-- Rename changelog_last_seen_at to updates_last_seen_at
ALTER TABLE public.profiles
  RENAME COLUMN changelog_last_seen_at TO updates_last_seen_at;

-- Create announcements table
CREATE TABLE public.announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  body text NOT NULL DEFAULT '',
  category text CHECK (category IN ('general', 'maintenance', 'community', 'event')),
  image_url text,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  published_at timestamptz,
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Updated_at trigger (reuse existing function)
CREATE TRIGGER set_announcements_updated_at
  BEFORE UPDATE ON public.announcements
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- Indexes
CREATE INDEX idx_announcements_published
  ON public.announcements (published_at DESC)
  WHERE status = 'published';

-- RLS
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;

-- Users can read published announcements
CREATE POLICY "Users can read published announcements"
  ON public.announcements FOR SELECT
  TO authenticated
  USING (status = 'published');

-- Admins can read all announcements
CREATE POLICY "Admins can read all announcements"
  ON public.announcements FOR SELECT
  TO authenticated
  USING (public.is_admin());

-- Admins can insert announcements
CREATE POLICY "Admins can insert announcements"
  ON public.announcements FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

-- Admins can update announcements
CREATE POLICY "Admins can update announcements"
  ON public.announcements FOR UPDATE
  TO authenticated
  USING (public.is_admin());

-- Admins can delete announcements
CREATE POLICY "Admins can delete announcements"
  ON public.announcements FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- Enable Realtime
ALTER TABLE public.announcements REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime ADD TABLE public.announcements;

-- Storage bucket for announcement images
INSERT INTO storage.buckets (id, name, public)
VALUES ('announcements', 'announcements', true)
ON CONFLICT (id) DO NOTHING;

-- Storage policies: anyone can read, admins can upload/update/delete
CREATE POLICY "Public read access for announcement images"
  ON storage.objects FOR SELECT
  TO public
  USING (bucket_id = 'announcements');

CREATE POLICY "Admins can upload announcement images"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'announcements' AND public.is_admin());

CREATE POLICY "Admins can update announcement images"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (bucket_id = 'announcements' AND public.is_admin());

CREATE POLICY "Admins can delete announcement images"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (bucket_id = 'announcements' AND public.is_admin());
```

**Step 2: Verify migration applied**

Run: `SELECT column_name FROM information_schema.columns WHERE table_name = 'announcements' ORDER BY ordinal_position;`
Expected: All columns listed.

Run: `SELECT column_name FROM information_schema.columns WHERE table_name = 'profiles' AND column_name = 'updates_last_seen_at';`
Expected: One row returned.

**Step 3: Commit**

```
feat(db): add announcements table and rename changelog_last_seen_at
```

---

### Task 2: Shared Types

**Files:**
- Modify: `packages/shared/src/types/index.ts`
- Modify: `packages/shared/src/index.ts`

**Step 1: Add announcement types to `packages/shared/src/types/index.ts`**

Add after the existing changelog types:

```typescript
// Announcements
export type AnnouncementCategory = "general" | "maintenance" | "community" | "event";
export type AnnouncementStatus = "draft" | "published";

export interface Announcement {
  id: string;
  title: string;
  body: string;
  category: AnnouncementCategory | null;
  image_url: string | null;
  status: AnnouncementStatus;
  published_at: string | null;
  author_id: string;
  created_at: string;
  updated_at: string;
}
```

**Step 2: Export from `packages/shared/src/index.ts`**

Add to the existing type exports:

```typescript
export type {
  // ... existing exports ...
  Announcement,
  AnnouncementCategory,
  AnnouncementStatus,
} from "./types";
```

**Step 3: Commit**

```
feat(shared): add Announcement types
```

---

### Task 3: Update All `changelog_last_seen_at` References to `updates_last_seen_at`

The column was renamed in the migration. Now update all code references.

**Files to modify:**
- `apps/web/src/features/changelog/queries.ts` — `hasUnreadChangelog` function reads `changelog_last_seen_at`
- `apps/web/src/features/changelog/actions.ts` — `markChangelogSeen` updates `changelog_last_seen_at`
- `apps/mobile/app/(app)/(tabs)/you/changelog.tsx` — reads `changelog_last_seen_at`

**Step 1: Update `apps/web/src/features/changelog/queries.ts`**

In `hasUnreadChangelog()`, change the `.select("changelog_last_seen_at")` to `.select("updates_last_seen_at")` and update the variable reference from `profile.changelog_last_seen_at` to `profile.updates_last_seen_at`.

**Step 2: Update `apps/web/src/features/changelog/actions.ts`**

In `markChangelogSeen()`, change `.update({ changelog_last_seen_at: ... })` to `.update({ updates_last_seen_at: ... })`.

**Step 3: Update `apps/mobile/app/(app)/(tabs)/you/changelog.tsx`**

Change any `changelog_last_seen_at` references to `updates_last_seen_at`.

**Step 4: Verify build**

Run: `npm run build:web` (from repo root)
Expected: No errors referencing `changelog_last_seen_at`.

**Step 5: Commit**

```
refactor: rename changelog_last_seen_at to updates_last_seen_at
```

---

### Task 4: Reusable Rich Text Editor Component

Extract a generic Tiptap editor from the existing content editor pattern in `apps/web/src/features/content/components/content-editor.tsx`.

**Files:**
- Create: `apps/web/src/components/rich-text-editor.tsx`

**Step 1: Create the component**

Reference the toolbar pattern from `apps/web/src/features/content/components/content-editor.tsx` (lines ~57-181 for toolbar, ~196-210 for editor setup). Build a self-contained component:

```tsx
"use client";

import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Link from "@tiptap/extension-link";
import Placeholder from "@tiptap/extension-placeholder";
import {
  Bold,
  Italic,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  Quote,
  Link as LinkIcon,
  Undo,
  Redo,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useEffect } from "react";

interface RichTextEditorProps {
  content: string;
  onChange: (html: string) => void;
  placeholder?: string;
}

function EditorToolbar({
  editor,
}: {
  editor: ReturnType<typeof useEditor>;
}) {
  if (!editor) return null;

  const tools = [
    {
      icon: Bold,
      action: () => editor.chain().focus().toggleBold().run(),
      active: editor.isActive("bold"),
      label: "Bold",
    },
    {
      icon: Italic,
      action: () => editor.chain().focus().toggleItalic().run(),
      active: editor.isActive("italic"),
      label: "Italic",
    },
    {
      icon: Heading2,
      action: () => editor.chain().focus().toggleHeading({ level: 2 }).run(),
      active: editor.isActive("heading", { level: 2 }),
      label: "Heading 2",
    },
    {
      icon: Heading3,
      action: () => editor.chain().focus().toggleHeading({ level: 3 }).run(),
      active: editor.isActive("heading", { level: 3 }),
      label: "Heading 3",
    },
    {
      icon: List,
      action: () => editor.chain().focus().toggleBulletList().run(),
      active: editor.isActive("bulletList"),
      label: "Bullet List",
    },
    {
      icon: ListOrdered,
      action: () => editor.chain().focus().toggleOrderedList().run(),
      active: editor.isActive("orderedList"),
      label: "Ordered List",
    },
    {
      icon: Quote,
      action: () => editor.chain().focus().toggleBlockquote().run(),
      active: editor.isActive("blockquote"),
      label: "Blockquote",
    },
    {
      icon: LinkIcon,
      action: () => {
        const url = window.prompt("Enter URL:");
        if (url) {
          editor.chain().focus().setLink({ href: url }).run();
        }
      },
      active: editor.isActive("link"),
      label: "Link",
    },
  ];

  return (
    <div className="flex flex-wrap items-center gap-1 border-b p-2">
      {tools.map((tool) => (
        <Button
          key={tool.label}
          type="button"
          variant="ghost"
          size="icon"
          className={cn("size-8", tool.active && "bg-accent")}
          onClick={tool.action}
          title={tool.label}
        >
          <tool.icon className="size-4" />
        </Button>
      ))}
      <div className="mx-1 h-5 w-px bg-border" />
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-8"
        onClick={() => editor.chain().focus().undo().run()}
        disabled={!editor.can().undo()}
        title="Undo"
      >
        <Undo className="size-4" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-8"
        onClick={() => editor.chain().focus().redo().run()}
        disabled={!editor.can().redo()}
        title="Redo"
      >
        <Redo className="size-4" />
      </Button>
    </div>
  );
}

export function RichTextEditor({
  content,
  onChange,
  placeholder = "Start writing...",
}: RichTextEditorProps) {
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit,
      Link.configure({ openOnClick: false }),
      Placeholder.configure({ placeholder }),
    ],
    content,
    editorProps: {
      attributes: {
        class:
          "prose prose-sm dark:prose-invert max-w-none p-4 focus:outline-none min-h-[200px]",
      },
    },
    onUpdate: ({ editor }) => {
      const html = editor.getHTML();
      onChange(html === "<p></p>" ? "" : html);
    },
  });

  // Sync content from outside when it changes (e.g. loading a different announcement)
  useEffect(() => {
    if (editor && content !== editor.getHTML()) {
      editor.commands.setContent(content || "");
    }
  }, [content, editor]);

  return (
    <div className="rounded-md border">
      <EditorToolbar editor={editor} />
      <EditorContent editor={editor} />
    </div>
  );
}
```

**Step 2: Commit**

```
feat(ui): add reusable RichTextEditor component
```

---

### Task 5: Announcement Server Actions & Queries

**Files:**
- Create: `apps/web/src/features/announcements/actions.ts`
- Create: `apps/web/src/features/announcements/queries.ts`

**Step 1: Create queries file `apps/web/src/features/announcements/queries.ts`**

Follow the pattern from `apps/web/src/features/changelog/queries.ts`:

```typescript
import { createClient } from "@/lib/supabase/server";
import type { Announcement, AnnouncementCategory, AnnouncementStatus } from "@procraft/shared";

export interface AnnouncementWithAuthor extends Announcement {
  author_name: string;
}

export async function getAllAnnouncements(): Promise<AnnouncementWithAuthor[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("announcements")
    .select("*, profiles!author_id(first_name, last_name)")
    .order("created_at", { ascending: false });

  if (error) throw error;

  return (data ?? []).map((row: any) => ({
    id: row.id,
    title: row.title,
    body: row.body,
    category: row.category as AnnouncementCategory | null,
    image_url: row.image_url,
    status: row.status as AnnouncementStatus,
    published_at: row.published_at,
    author_id: row.author_id,
    created_at: row.created_at,
    updated_at: row.updated_at,
    author_name: row.profiles
      ? `${row.profiles.first_name ?? ""} ${row.profiles.last_name ?? ""}`.trim()
      : "Unknown",
  }));
}

export async function getPublishedAnnouncements(): Promise<AnnouncementWithAuthor[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("announcements")
    .select("*, profiles!author_id(first_name, last_name)")
    .eq("status", "published")
    .order("published_at", { ascending: false });

  if (error) throw error;

  return (data ?? []).map((row: any) => ({
    id: row.id,
    title: row.title,
    body: row.body,
    category: row.category as AnnouncementCategory | null,
    image_url: row.image_url,
    status: row.status as AnnouncementStatus,
    published_at: row.published_at,
    author_id: row.author_id,
    created_at: row.created_at,
    updated_at: row.updated_at,
    author_name: row.profiles
      ? `${row.profiles.first_name ?? ""} ${row.profiles.last_name ?? ""}`.trim()
      : "Unknown",
  }));
}
```

**Step 2: Create actions file `apps/web/src/features/announcements/actions.ts`**

Follow the pattern from `apps/web/src/features/changelog/actions.ts`. Key actions:

- `createAnnouncement(input)` — requires admin, inserts draft, logs activity
- `updateAnnouncement(id, input)` — requires admin, updates title/body/category/image_url
- `publishAnnouncement(id)` — requires admin, sets status + published_at, calls `sendAnnouncementNotification`
- `unpublishAnnouncement(id)` — requires admin, reverts to draft
- `deleteAnnouncement(id)` — requires admin, deletes row
- `sendAnnouncementNotification(title, announcementId)` — private helper, fans out notifications to subscribed users

All actions should `revalidatePath("/admin/updates")` and `revalidatePath("/dashboard/updates")`.

The notification helper should:
- Strip HTML from body to get plain text (use a simple regex or DOMParser approach)
- Truncate to ~100 chars for notification body
- Use `actionUrl: "/dashboard/updates"`

```typescript
"use server";

import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { requireAdmin } from "@/features/auth/queries";
import { logActivity } from "@/features/activity/actions";
import { createNotification } from "@/features/notifications/actions";
import { revalidatePath } from "next/cache";

function stripHtml(html: string): string {
  return html.replace(/<[^>]*>/g, "").trim();
}

export async function createAnnouncement(input: {
  title: string;
  body?: string;
  category?: string | null;
}) {
  const admin = await requireAdmin();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("announcements")
    .insert({
      title: input.title,
      body: input.body ?? "",
      category: input.category ?? null,
      author_id: admin.id,
    })
    .select("id")
    .single();

  if (error) return { error: error.message };

  await logActivity({
    userId: admin.id,
    action: "created_announcement",
    category: "admin",
    details: { title: input.title },
  });

  revalidatePath("/admin/updates");
  return { id: data.id };
}

export async function updateAnnouncement(
  id: string,
  input: {
    title?: string;
    body?: string;
    category?: string | null;
    image_url?: string | null;
  }
) {
  await requireAdmin();
  const supabase = await createClient();

  const { error } = await supabase
    .from("announcements")
    .update(input)
    .eq("id", id);

  if (error) return { error: error.message };

  revalidatePath("/admin/updates");
  revalidatePath("/dashboard/updates");
  return {};
}

export async function publishAnnouncement(id: string) {
  const admin = await requireAdmin();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("announcements")
    .update({ status: "published", published_at: new Date().toISOString() })
    .eq("id", id)
    .select("title, body")
    .single();

  if (error) return { error: error.message };

  await logActivity({
    userId: admin.id,
    action: "published_announcement",
    category: "admin",
    details: { title: data.title },
  });

  revalidatePath("/admin/updates");
  revalidatePath("/dashboard/updates");

  // Fire-and-forget notifications
  sendAnnouncementNotification(data.title, data.body, id).catch(console.error);

  return {};
}

export async function unpublishAnnouncement(id: string) {
  const admin = await requireAdmin();
  const supabase = await createClient();

  const { error } = await supabase
    .from("announcements")
    .update({ status: "draft", published_at: null })
    .eq("id", id);

  if (error) return { error: error.message };

  await logActivity({
    userId: admin.id,
    action: "unpublished_announcement",
    category: "admin",
  });

  revalidatePath("/admin/updates");
  revalidatePath("/dashboard/updates");
  return {};
}

export async function deleteAnnouncement(id: string) {
  const admin = await requireAdmin();
  const supabase = await createClient();

  const { error } = await supabase
    .from("announcements")
    .delete()
    .eq("id", id);

  if (error) return { error: error.message };

  await logActivity({
    userId: admin.id,
    action: "deleted_announcement",
    category: "admin",
  });

  revalidatePath("/admin/updates");
  revalidatePath("/dashboard/updates");
  return {};
}

async function sendAnnouncementNotification(
  title: string,
  body: string,
  announcementId: string
) {
  const serviceClient = createServiceClient();
  const { data: users } = await serviceClient
    .from("profiles")
    .select("id, notification_preferences")
    .eq("status", "active");

  if (!users) return;

  const subscribedUsers = users.filter((user) => {
    const prefs = user.notification_preferences as Record<string, unknown> | null;
    if (!prefs) return true;
    return prefs.product_updates !== false;
  });

  const plainBody = stripHtml(body);
  const truncatedBody = plainBody.length > 100
    ? plainBody.slice(0, 100) + "..."
    : plainBody;

  const notificationPromises = subscribedUsers.map((user) =>
    createNotification({
      userId: user.id,
      type: "system",
      title,
      body: truncatedBody || "New announcement published",
      actionUrl: "/dashboard/updates",
    })
  );

  await Promise.all(notificationPromises);
}
```

**Step 3: Commit**

```
feat(announcements): add server actions and queries
```

---

### Task 6: Route Renames — `/admin/changelog` → `/admin/updates` and `/dashboard/changelog` → `/dashboard/updates`

**Files to modify/move:**
- Move: `apps/web/src/app/(dashboard)/admin/changelog/` → `apps/web/src/app/(dashboard)/admin/updates/`
- Move: `apps/web/src/app/(dashboard)/dashboard/changelog/` → `apps/web/src/app/(dashboard)/dashboard/updates/`
- Modify: `apps/web/src/lib/nav.ts` — update nav items and page routes
- Modify: `apps/web/src/components/app-sidebar.tsx` — update href and pathname checks
- Modify: `apps/web/src/components/mobile-nav.tsx` — update href and pathname checks
- Modify: `apps/web/src/app/(dashboard)/layout.tsx` — no changes needed if function name stays same
- Modify: `apps/web/src/features/changelog/actions.ts` — update `revalidatePath` calls
- Modify: `apps/web/src/features/changelog/actions.ts` — update `actionUrl` in notifications

**Step 1: Move route directories**

```bash
cd apps/web/src/app/\(dashboard\)
mv admin/changelog admin/updates
mv dashboard/changelog dashboard/updates
```

**Step 2: Update `apps/web/src/lib/nav.ts`**

Change:
- `adminNavItems`: `{ title: "Changelog", href: "/admin/changelog", icon: Newspaper }` → `{ title: "Updates", href: "/admin/updates", icon: Newspaper }`
- `pageRoutes`: Replace `/admin/changelog` key with `/admin/updates` (title: "Updates", description: "Manage updates and announcements")
- `pageRoutes`: Replace `/dashboard/changelog` key with `/dashboard/updates` (title: "Updates", description: "See what's new")

**Step 3: Update `apps/web/src/components/app-sidebar.tsx`**

Change:
- `href="/dashboard/changelog"` → `href="/dashboard/updates"`
- `pathname === "/dashboard/changelog"` → `pathname === "/dashboard/updates"`
- `pathname.startsWith("/dashboard/changelog/")` → `pathname.startsWith("/dashboard/updates/")`
- `tooltip="Changelog"` → `tooltip="Updates"`
- `<span>Changelog</span>` → `<span>Updates</span>`

**Step 4: Update `apps/web/src/components/mobile-nav.tsx`**

Same changes as sidebar:
- `href="/dashboard/changelog"` → `href="/dashboard/updates"`
- `pathname === "/dashboard/changelog"` → `pathname === "/dashboard/updates"`
- `<span>Changelog</span>` → `<span>Updates</span>`

**Step 5: Update `apps/web/src/features/changelog/actions.ts`**

- All `revalidatePath("/admin/changelog")` → `revalidatePath("/admin/updates")`
- All `revalidatePath("/dashboard/changelog")` → `revalidatePath("/dashboard/updates")`
- In `sendChangelogNotifications`: `actionUrl: "/dashboard/changelog"` → `actionUrl: "/dashboard/updates"`

**Step 6: Verify build**

Run: `npm run build:web`
Expected: No errors. No references to old paths.

**Step 7: Commit**

```
refactor: rename changelog routes to /updates
```

---

### Task 7: Update Unread Queries for Unified Feed

The `hasUnreadChangelog` function needs to check both changelog versions AND announcements.

**Files:**
- Modify: `apps/web/src/features/changelog/queries.ts`

**Step 1: Update `hasUnreadChangelog` to `hasUnreadUpdates`**

Rename the function and expand it to check both tables:

```typescript
export async function hasUnreadUpdates(userId: string): Promise<boolean> {
  const supabase = await createClient();

  const { data: profile } = await supabase
    .from("profiles")
    .select("updates_last_seen_at")
    .eq("id", userId)
    .single();

  if (!profile) return false;

  const lastSeen = profile.updates_last_seen_at;

  // If never seen, check if any published content exists
  if (!lastSeen) {
    const { count: changelogCount } = await supabase
      .from("changelog_versions")
      .select("id", { count: "exact", head: true })
      .eq("status", "published");

    const { count: announcementCount } = await supabase
      .from("announcements")
      .select("id", { count: "exact", head: true })
      .eq("status", "published");

    return (changelogCount ?? 0) > 0 || (announcementCount ?? 0) > 0;
  }

  // Check if any published content is newer than last seen
  const { count: newChangelog } = await supabase
    .from("changelog_versions")
    .select("id", { count: "exact", head: true })
    .eq("status", "published")
    .gt("published_at", lastSeen);

  const { count: newAnnouncements } = await supabase
    .from("announcements")
    .select("id", { count: "exact", head: true })
    .eq("status", "published")
    .gt("published_at", lastSeen);

  return (newChangelog ?? 0) > 0 || (newAnnouncements ?? 0) > 0;
}
```

**Step 2: Update callers**

- `apps/web/src/app/(dashboard)/layout.tsx` — change `hasUnreadChangelog` import/call to `hasUnreadUpdates`
- Update the prop name passed to `AppSidebar` and `MobileNav` if it was `hasUnreadChangelog` → keep the prop name simple like `hasUnread`

**Step 3: Update `markChangelogSeen` in `apps/web/src/features/changelog/actions.ts`**

Rename to `markUpdatesSeen` and update the column:

```typescript
export async function markUpdatesSeen() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;

  await supabase
    .from("profiles")
    .update({ updates_last_seen_at: new Date().toISOString() })
    .eq("id", user.id);
}
```

**Step 4: Update `use-changelog-unread.ts` to call `markUpdatesSeen` instead of `markChangelogSeen`**

**Step 5: Update the Realtime subscription in `use-changelog-unread.ts` to also listen for announcements**

Add a second `postgres_changes` listener for the `announcements` table with `event: "INSERT"` filtering `status = 'published'`, same as the changelog one.

**Step 6: Commit**

```
feat: expand unread tracking to cover announcements
```

---

### Task 8: Admin Updates Page — Tabbed Layout

**Files:**
- Modify: `apps/web/src/app/(dashboard)/admin/updates/page.tsx`
- Create: `apps/web/src/features/announcements/components/announcement-table.tsx`
- Create: `apps/web/src/features/announcements/components/announcement-panel.tsx`

**Step 1: Update admin page to tabbed layout**

Modify `apps/web/src/app/(dashboard)/admin/updates/page.tsx`:

```tsx
import { getAllChangelogVersions } from "@/features/changelog/queries";
import { getAllAnnouncements } from "@/features/announcements/queries";
import { ChangelogVersionTable } from "@/features/changelog/components/changelog-version-table";
import { AnnouncementTable } from "@/features/announcements/components/announcement-table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export default async function AdminUpdatesPage() {
  const [versions, announcements] = await Promise.all([
    getAllChangelogVersions(),
    getAllAnnouncements(),
  ]);

  return (
    <Tabs defaultValue="changelog">
      <TabsList>
        <TabsTrigger value="changelog">Changelog</TabsTrigger>
        <TabsTrigger value="announcements">Announcements</TabsTrigger>
      </TabsList>
      <TabsContent value="changelog">
        <ChangelogVersionTable versions={versions} />
      </TabsContent>
      <TabsContent value="announcements">
        <AnnouncementTable announcements={announcements} />
      </TabsContent>
    </Tabs>
  );
}
```

**Step 2: Create `apps/web/src/features/announcements/components/announcement-table.tsx`**

Follow the exact same 40/60 split layout pattern from `apps/web/src/features/changelog/components/changelog-version-table.tsx`:

- Left side (40%): Table with columns Title, Category (badge), Status (badge), Date, Author
- Right side (60%): `AnnouncementPanel` (sticky, or Drawer on mobile)
- "New Announcement" button opens panel in create mode
- Click row opens panel in edit mode
- Empty state: "Create your first announcement" CTA

Key patterns to replicate from the changelog table:
- `w-full md:w-2/5` when panel open
- Desktop: inline sticky panel at `top-24`
- Mobile: `Drawer` with `85vh` height
- Responsive columns: hide Date/Author on mobile when panel is open

**Step 3: Create `apps/web/src/features/announcements/components/announcement-panel.tsx`**

Follow the pattern from `apps/web/src/features/changelog/components/changelog-version-panel.tsx`:

- Sticky header with close button and title ("New Announcement" or "Edit Announcement")
- Scrollable body with form fields:
  - Title: `<Input>`
  - Category: `<Select>` with options (None, General, Maintenance, Community, Event)
  - Body: `<RichTextEditor>` component (from Task 4)
  - Image: Optional file upload to `announcements` storage bucket with preview
- Sticky footer with contextual buttons:
  - New: "Save Draft" + "Publish"
  - Draft: "Save" + "Publish"
  - Published: "Unpublish" + "Save"
  - All: "Delete" with `AlertDialog` confirmation
- Toast notifications on success/error

Image upload pattern: Use Supabase Storage `upload()` with path `{announcementId}/{filename}`, get public URL, save to `image_url` column.

**Step 4: Commit**

```
feat(admin): add announcements tab with table and panel
```

---

### Task 9: User-Facing Updates Timeline — Mixed Feed

**Files:**
- Modify: `apps/web/src/app/(dashboard)/dashboard/updates/page.tsx`
- Modify: `apps/web/src/features/changelog/components/changelog-timeline.tsx`
- Modify: `apps/web/src/features/changelog/use-changelog.ts`

**Step 1: Update the page server component**

Modify `apps/web/src/app/(dashboard)/dashboard/updates/page.tsx` to also fetch published announcements:

```tsx
import { getPublishedChangelogVersions } from "@/features/changelog/queries";
import { getPublishedAnnouncements } from "@/features/announcements/queries";
import { UpdatesTimeline } from "@/features/changelog/components/changelog-timeline";

export default async function UpdatesPage() {
  const supabase = await createClient();
  const [versions, announcements, { data: userData }] = await Promise.all([
    getPublishedChangelogVersions(),
    getPublishedAnnouncements(),
    supabase.auth.getUser(),
  ]);

  // ... fetch notification preferences same as before ...

  return (
    <UpdatesTimeline
      initialVersions={versions}
      initialAnnouncements={announcements}
      isSubscribed={preferences.product_updates}
      notificationPreferences={preferences}
    />
  );
}
```

**Step 2: Expand the timeline component**

Modify `apps/web/src/features/changelog/components/changelog-timeline.tsx`:

- Rename export from `ChangelogTimeline` to `UpdatesTimeline` (keep backward compat if needed)
- Accept new prop `initialAnnouncements`
- Add category colors for announcements:
  ```typescript
  const categoryColors: Record<string, { text: string; bg: string; border: string }> = {
    general: { text: "text-purple-400", bg: "bg-purple-500/10", border: "border-purple-500/20" },
    maintenance: { text: "text-orange-400", bg: "bg-orange-500/10", border: "border-orange-500/20" },
    community: { text: "text-teal-400", bg: "bg-teal-500/10", border: "border-teal-500/20" },
    event: { text: "text-pink-400", bg: "bg-pink-500/10", border: "border-pink-500/20" },
  };
  ```
- Update header: label "UPDATES", description "All the latest updates, announcements, and changes"
- Update filter pills: Add "Announcements" pill before the changelog type pills
- Create a unified feed array that merges changelog versions and announcements, sorted by `published_at` DESC
- Each item in the feed has a `kind` discriminator: `"changelog"` or `"announcement"`
- When "Announcements" filter is active, show only announcements
- When a changelog type filter is active (New, Improved, Fixed, Deprecated), show only changelog versions (filtered by that type, same as existing)
- When "All" is active, show everything

Announcement card in timeline:
- Use `Megaphone` icon (from lucide-react) on the timeline dot instead of the plain dot
- Category badge with colors above
- Title in `text-lg font-semibold`
- Body rendered with `prose prose-sm dark:prose-invert` via `dangerouslySetInnerHTML`
- Optional image: `<img>` with `rounded-lg` below body
- Author name + formatted date
- Same `rounded-xl border bg-card p-4 hover:translate-x-0.5 transition-all` card styling

**Step 3: Expand `useChangelog` hook to include announcements**

Modify `apps/web/src/features/changelog/use-changelog.ts`:

- Add announcements to the store state
- Subscribe to `announcements` table changes (same channel, add another `.on("postgres_changes", ...)`)
- On any announcement change, refetch published announcements via browser client
- Return `{ versions, announcements }` from the hook

**Step 4: Update the timeline component to use the expanded hook**

```typescript
const { versions, announcements } = useChangelog(initialVersions, initialAnnouncements);
```

**Step 5: Commit**

```
feat(updates): unified timeline with mixed changelog and announcements
```

---

### Task 10: Update Mobile App References

**Files:**
- Modify: `apps/mobile/app/(app)/(tabs)/you/index.tsx` — update "Changelog"/"What's New" label and navigation
- Modify: `apps/mobile/app/(app)/(tabs)/you/changelog.tsx` — update to fetch from both tables, rename file if desired

**Step 1: Update mobile You tab**

In `apps/mobile/app/(app)/(tabs)/you/index.tsx`, change the changelog menu item label and any associated text.

**Step 2: Update mobile changelog screen**

In `apps/mobile/app/(app)/(tabs)/you/changelog.tsx`:
- Update to use `updates_last_seen_at` (already done in Task 3)
- Note: Full mobile feed implementation (mixed timeline with announcements) is a follow-up task. For now, just ensure the column rename doesn't break the mobile app.

**Step 3: Commit**

```
fix(mobile): update changelog references for updates rename
```

---

### Task 11: Update Feature Documentation

**Files:**
- Modify: `apps/web/src/features/changelog/CLAUDE.md` — update to reflect route/column renames and announcements integration
- Create: `apps/web/src/features/announcements/CLAUDE.md` — document the announcements feature
- Modify: `CLAUDE.md` (root) — update the Changelog section to reflect the Updates feed

**Step 1: Create `apps/web/src/features/announcements/CLAUDE.md`**

Document:
- Purpose: Rich announcements (general, maintenance, community, event) with draft/publish workflow
- Database: `announcements` table with RLS
- Storage: `announcements` bucket for optional images
- Actions: CRUD + publish/unpublish + notification fan-out
- Admin UI: Tab in `/admin/updates` with table + panel
- User UI: Mixed into Updates timeline at `/dashboard/updates`
- Realtime: Subscribed via expanded `useChangelog` hook
- Tiptap: Uses shared `RichTextEditor` component for body editing

**Step 2: Update `apps/web/src/features/changelog/CLAUDE.md`**

- Note route change to `/admin/updates` and `/dashboard/updates`
- Note column rename to `updates_last_seen_at`
- Note that the timeline now shows a mixed feed with announcements
- Note that the admin page is now tabbed (Changelog | Announcements)

**Step 3: Update root `CLAUDE.md`**

Replace the "Changelog" section with an "Updates / Changelog" section that mentions announcements. Add a brief "Announcements" subsection.

**Step 4: Commit**

```
docs: update CLAUDE.md files for updates feed
```

---

### Task 12: Final Verification

**Step 1: Build check**

Run: `npm run build:web`
Expected: Clean build, no errors.

**Step 2: Grep for stale references**

Search for any remaining `changelog_last_seen_at`, `/dashboard/changelog`, `/admin/changelog` references that weren't updated.

**Step 3: Manual testing checklist**

- [ ] Admin can create a draft announcement with rich text body
- [ ] Admin can publish an announcement (triggers notification)
- [ ] Admin can unpublish/delete an announcement
- [ ] Admin can upload an image to an announcement
- [ ] User-facing feed shows mixed timeline (changelog + announcements)
- [ ] Filter pills work: All, Announcements, New, Improved, Fixed, Deprecated
- [ ] Unread badge appears when new announcement or changelog version is published
- [ ] Badge clears when user visits `/dashboard/updates`
- [ ] Realtime updates work (publish in admin → appears in user feed)
- [ ] Sidebar shows "Updates" label with correct unread dot
- [ ] Mobile app doesn't crash (column rename handled)

**Step 4: Commit any fixes**

```
fix: address issues found in final verification
```
