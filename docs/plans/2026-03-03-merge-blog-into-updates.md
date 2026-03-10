# Merge Blog into Updates Admin Page — Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Merge the standalone admin blog page into the admin updates page as a third tab (Changelog | Announcements | Blog).

**Architecture:** Add blog data fetching to the updates server page, pass it through to UpdatesContent, add a "blog" option to the ViewSwitcher tabs, and conditionally render BlogPostTable. Remove the standalone `/admin/blog` route and sidebar link.

**Tech Stack:** Next.js 16 App Router, React, TypeScript, Supabase

---

### Task 1: Update ViewSwitcher to support Blog tab

**Files:**
- Modify: `apps/web/src/app/(dashboard)/admin/updates/view-switcher.tsx`

**Step 1: Add blog to the View type and accept blogEnabled prop**

Replace the entire file content with:

```tsx
"use client";

import { useRouter, useSearchParams } from "next/navigation";

type View = "changelog" | "announcements" | "blog";

interface ViewSwitcherProps {
  counts: { changelog: number; announcements: number; blog: number };
  blogEnabled: boolean;
}

export function ViewSwitcher({ counts, blogEnabled }: ViewSwitcherProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const currentView = (searchParams.get("view") as View) || "changelog";

  function switchView(view: View) {
    const params = new URLSearchParams();
    if (view !== "changelog") params.set("view", view);
    router.replace(`/admin/updates${params.toString() ? `?${params}` : ""}`);
  }

  const segments: { key: View; label: string; count: number }[] = [
    { key: "changelog", label: "Changelog", count: counts.changelog },
    { key: "announcements", label: "Announcements", count: counts.announcements },
    ...(blogEnabled
      ? [{ key: "blog" as View, label: "Blog", count: counts.blog }]
      : []),
  ];

  return (
    <div className="inline-flex items-center rounded-lg border bg-muted p-1 gap-1">
      {segments.map((seg) => (
        <button
          key={seg.key}
          onClick={() => switchView(seg.key)}
          className={`inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
            currentView === seg.key
              ? "bg-background text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          {seg.label}
          <span
            className={`rounded-full px-1.5 py-0.5 text-xs ${
              currentView === seg.key
                ? "bg-primary/10 text-primary"
                : "bg-muted-foreground/10 text-muted-foreground"
            }`}
          >
            {seg.count}
          </span>
        </button>
      ))}
    </div>
  );
}
```

**Step 2: Verify no type errors**

Run: `cd apps/web && npx tsc --noEmit 2>&1 | head -20`
Expected: Type errors in `updates-content.tsx` and `page.tsx` (they don't pass `blog` count or `blogEnabled` yet — fixed in next tasks)

**Step 3: Commit**

```bash
git add apps/web/src/app/\(dashboard\)/admin/updates/view-switcher.tsx
git commit -m "feat(updates): add blog tab to ViewSwitcher"
```

---

### Task 2: Update UpdatesContent to render BlogPostTable

**Files:**
- Modify: `apps/web/src/app/(dashboard)/admin/updates/updates-content.tsx`

**Step 1: Update the component to accept and render blog data**

Replace the entire file content with:

```tsx
"use client";

import { useRef } from "react";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ViewSwitcher } from "./view-switcher";
import { ChangelogVersionTable } from "@/features/changelog/components/changelog-version-table";
import { AnnouncementTable } from "@/features/announcements/components/announcement-table";
import { BlogPostTable } from "@/features/blog/components/blog-post-table";
import type { ChangelogVersionWithItems } from "@/features/changelog/queries";
import type { AnnouncementWithAuthor } from "@/features/announcements/queries";
import type { BlogPostWithAuthor } from "@/features/blog/queries";

type View = "changelog" | "announcements" | "blog";

interface UpdatesContentProps {
  versions: ChangelogVersionWithItems[];
  announcements: AnnouncementWithAuthor[];
  blogPosts: BlogPostWithAuthor[];
  blogEnabled: boolean;
  counts: { changelog: number; announcements: number; blog: number };
}

export function UpdatesContent({
  versions,
  announcements,
  blogPosts,
  blogEnabled,
  counts,
}: UpdatesContentProps) {
  const searchParams = useSearchParams();
  const view = (searchParams.get("view") as View) || "changelog";

  const changelogRef = useRef<{ openNew: () => void }>(null);
  const announcementRef = useRef<{ openNew: () => void }>(null);

  return (
    <>
      <div className="flex items-center justify-between">
        <ViewSwitcher counts={counts} blogEnabled={blogEnabled} />
        {view === "changelog" && (
          <Button onClick={() => changelogRef.current?.openNew()}>
            New Version
          </Button>
        )}
        {view === "announcements" && (
          <Button onClick={() => announcementRef.current?.openNew()}>
            New Announcement
          </Button>
        )}
      </div>

      {view === "changelog" && (
        <ChangelogVersionTable ref={changelogRef} versions={versions} />
      )}
      {view === "announcements" && (
        <AnnouncementTable ref={announcementRef} announcements={announcements} />
      )}
      {view === "blog" && blogEnabled && (
        <BlogPostTable initialPosts={blogPosts} />
      )}
    </>
  );
}
```

Note: The blog tab has no external "New" button because `BlogPostTable` already includes its own "New Post" button in its filter bar.

**Step 2: Commit**

```bash
git add apps/web/src/app/\(dashboard\)/admin/updates/updates-content.tsx
git commit -m "feat(updates): render BlogPostTable in blog tab"
```

---

### Task 3: Update admin updates page to fetch blog data and blog_enabled flag

**Files:**
- Modify: `apps/web/src/app/(dashboard)/admin/updates/page.tsx`

**Step 1: Add blog data fetching and feature flag check**

Replace the entire file content with:

```tsx
import { getAllChangelogVersions } from "@/features/changelog/queries";
import { getAllAnnouncements } from "@/features/announcements/queries";
import { getAllBlogPosts } from "@/features/blog/queries";
import { createClient } from "@/lib/supabase/server";
import { UpdatesContent } from "./updates-content";

export default async function AdminUpdatesPage() {
  const supabase = await createClient();

  const [versions, announcements, blogPosts, blogSetting] = await Promise.all([
    getAllChangelogVersions(),
    getAllAnnouncements(),
    getAllBlogPosts(),
    supabase
      .from("app_settings")
      .select("value")
      .eq("key", "blog_enabled")
      .single(),
  ]);

  const blogEnabled = blogSetting.data?.value === true;

  const counts = {
    changelog: versions.length,
    announcements: announcements.length,
    blog: blogPosts.length,
  };

  return (
    <div className="space-y-8">
      <div className="hidden md:flex md:items-center md:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Updates</h1>
          <p className="text-muted-foreground">
            Manage changelog, announcements, and blog posts.
          </p>
        </div>
      </div>

      <UpdatesContent
        versions={versions}
        announcements={announcements}
        blogPosts={blogPosts}
        blogEnabled={blogEnabled}
        counts={counts}
      />
    </div>
  );
}
```

**Step 2: Verify types compile**

Run: `cd apps/web && npx tsc --noEmit 2>&1 | head -20`
Expected: No type errors in updates files

**Step 3: Commit**

```bash
git add apps/web/src/app/\(dashboard\)/admin/updates/page.tsx
git commit -m "feat(updates): fetch blog posts and blog_enabled on admin updates page"
```

---

### Task 4: Remove Blog sidebar link and route

**Files:**
- Modify: `apps/web/src/lib/nav.ts`
- Delete: `apps/web/src/app/(dashboard)/admin/blog/page.tsx`

**Step 1: Remove Blog from adminNavItems and pageRoutes**

In `apps/web/src/lib/nav.ts`:

Remove the `PenLine` import from the lucide-react import line.

Remove this line from `adminNavItems`:
```ts
  { title: "Blog", href: "/admin/blog", icon: PenLine },
```

Remove this entry from `pageRoutes`:
```ts
  "/admin/blog": {
    title: "Blog",
    description: "Create and manage blog posts",
  },
```

**Step 2: Update the page description for /admin/updates**

In `pageRoutes`, change the `/admin/updates` entry description:

```ts
  "/admin/updates": {
    title: "Updates",
    description: "Manage changelog, announcements, and blog posts",
  },
```

**Step 3: Delete the standalone admin blog page**

```bash
rm apps/web/src/app/\(dashboard\)/admin/blog/page.tsx
rmdir apps/web/src/app/\(dashboard\)/admin/blog
```

**Step 4: Verify types compile**

Run: `cd apps/web && npx tsc --noEmit 2>&1 | head -20`
Expected: No errors (blog queries/components/actions are still used by the updates page and public blog pages)

**Step 5: Commit**

```bash
git add -A
git commit -m "refactor(admin): remove standalone blog page and sidebar link"
```

---

### Task 5: Update CLAUDE.md docs

**Files:**
- Modify: `apps/web/src/features/blog/CLAUDE.md` — update Admin UI section
- Modify: `CLAUDE.md` (root) — update Blog section

**Step 1: Update blog CLAUDE.md**

In `apps/web/src/features/blog/CLAUDE.md`, replace the Admin UI section:

```markdown
## Admin UI

- `/admin/updates?view=blog` — Blog tab within the unified Updates page (40/60 split table + panel)
- Panel uses `RichTextEditor` with inline image upload, cover image upload, SEO fields
- "Post as" radio group beside category: Profile (name+avatar), Custom name (text only), Hidden
- Blog tab is gated by `blog_enabled` feature flag
```

**Step 2: Update root CLAUDE.md**

In the root `CLAUDE.md`, in the Blog section, change the Admin UI line from:
```
- **Admin UI:** `/admin/blog` — 40/60 split table + panel layout with RichTextEditor, inline image upload, cover image upload, SEO fields
```
to:
```
- **Admin UI:** `/admin/updates?view=blog` — Blog tab within unified Updates page. 40/60 split table + panel layout with RichTextEditor, inline image upload, cover image upload, SEO fields
```

**Step 3: Commit**

```bash
git add CLAUDE.md apps/web/src/features/blog/CLAUDE.md
git commit -m "docs: update blog admin UI location in CLAUDE.md files"
```

---

### Task 6: Manual verification

**Step 1: Start the dev server**

Run: `npm run dev:web`

**Step 2: Verify in browser**

1. Navigate to `/admin/updates` — should see three tabs: Changelog, Announcements, Blog
2. Click "Blog" tab — should see blog post table with search/category/status filters and "New Post" button
3. Click "New Post" — panel should open with blog post form
4. Verify sidebar no longer shows "Blog" link under Admin section
5. Toggle `blog_enabled` off in admin settings — Blog tab should disappear from ViewSwitcher
6. Navigate to `/admin/blog` directly — should 404
7. Verify public `/blog` pages still work normally
