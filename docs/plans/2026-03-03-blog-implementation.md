# Blog Feature Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add an admin-authored blog with rich text, inline images, SEO, public-facing pages, and mobile support.

**Architecture:** Blog posts are stored in `blog_posts` table with draft/publish workflow. Admins manage posts at `/admin/blog` (40/60 split pattern). Public blog lives at `/blog` and `/blog/[slug]` under the `(marketing)` route group (no auth). Mobile gets a blog list + detail screen in the You tab. Tiptap editor is extended with image upload. Feature flag `blog_enabled` controls visibility.

**Tech Stack:** Supabase (Postgres + Storage + RLS), Next.js 16 (App Router), Tiptap, ShadCN UI, Expo/React Native, `@procraft/shared`

---

### Task 1: Database Migration — `blog_posts` Table + Storage Bucket + Feature Flag

**Files:**
- Create: `supabase/migrations/<timestamp>_add_blog.sql`

**Step 1: Create the migration file**

Use the Supabase MCP `apply_migration` tool with name `add_blog` and the following SQL:

```sql
-- Blog posts table
CREATE TABLE public.blog_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  slug text UNIQUE NOT NULL,
  body text,
  excerpt text,
  cover_image_url text,
  category text NOT NULL DEFAULT 'general'
    CHECK (category IN ('general', 'product', 'technical', 'community')),
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'published')),
  meta_title text,
  meta_description text,
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Updated_at trigger (reuse existing function)
CREATE TRIGGER set_blog_posts_updated_at
  BEFORE UPDATE ON public.blog_posts
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- Indexes
CREATE INDEX idx_blog_posts_published
  ON public.blog_posts (published_at DESC)
  WHERE status = 'published';

CREATE INDEX idx_blog_posts_category
  ON public.blog_posts (category)
  WHERE status = 'published';

-- RLS
ALTER TABLE public.blog_posts ENABLE ROW LEVEL SECURITY;

-- Anyone can read published blog posts (public blog, no auth required)
CREATE POLICY "Anyone can read published blog posts"
  ON public.blog_posts FOR SELECT
  TO anon, authenticated
  USING (status = 'published');

-- Admins can read all blog posts (including drafts)
CREATE POLICY "Admins can read all blog posts"
  ON public.blog_posts FOR SELECT
  TO authenticated
  USING (public.is_admin());

-- Admins can insert blog posts
CREATE POLICY "Admins can insert blog posts"
  ON public.blog_posts FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

-- Admins can update blog posts
CREATE POLICY "Admins can update blog posts"
  ON public.blog_posts FOR UPDATE
  TO authenticated
  USING (public.is_admin());

-- Admins can delete blog posts
CREATE POLICY "Admins can delete blog posts"
  ON public.blog_posts FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- Enable Realtime (for admin panel live updates)
ALTER TABLE public.blog_posts REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime ADD TABLE public.blog_posts;

-- Storage bucket for blog images (cover + inline)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'blog-images',
  'blog-images',
  true,
  10485760,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
ON CONFLICT (id) DO NOTHING;

-- Storage policies: public read, admin upload/update/delete
CREATE POLICY "Public read access for blog images"
  ON storage.objects FOR SELECT
  TO public
  USING (bucket_id = 'blog-images');

CREATE POLICY "Admins can upload blog images"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'blog-images' AND public.is_admin());

CREATE POLICY "Admins can update blog images"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (bucket_id = 'blog-images' AND public.is_admin());

CREATE POLICY "Admins can delete blog images"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (bucket_id = 'blog-images' AND public.is_admin());

-- Feature flag: blog_enabled (default true)
INSERT INTO public.app_settings (key, value)
VALUES ('blog_enabled', 'true'::jsonb)
ON CONFLICT (key) DO NOTHING;
```

**Step 2: Add `blog_enabled` to the feature flags RLS policy**

Apply a second migration with name `add_blog_enabled_to_feature_flags`:

```sql
-- Drop and recreate the feature flags policy to include blog_enabled
DROP POLICY IF EXISTS "Authenticated users can read feature flags" ON public.app_settings;

CREATE POLICY "Authenticated users can read feature flags"
  ON public.app_settings FOR SELECT
  USING (
    key IN ('feedback_enabled', 'invites_enabled', 'mfa_enabled', 'enable_onboarding', 'blog_enabled')
    AND auth.role() = 'authenticated'
  );
```

**Step 3: Verify migration applied**

Run: `npx supabase db push --local` (or verify the MCP tool applied it)

Check the table exists with a quick SQL query via the MCP execute_sql tool:
```sql
SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'blog_posts' ORDER BY ordinal_position;
```

**Step 4: Commit**

```bash
git add supabase/migrations/
git commit -m "feat(blog): add blog_posts table, storage bucket, and feature flag"
```

---

### Task 2: Shared Types

**Files:**
- Modify: `packages/shared/src/types/index.ts`

**Step 1: Add blog types to shared types**

Append after the Waitlist types section (after line ~155):

```ts
// Blog
export type BlogCategory = "general" | "product" | "technical" | "community";
export type BlogStatus = "draft" | "published";

export interface BlogPost {
  id: string;
  title: string;
  slug: string;
  body: string | null;
  excerpt: string | null;
  cover_image_url: string | null;
  category: BlogCategory;
  status: BlogStatus;
  meta_title: string | null;
  meta_description: string | null;
  author_id: string;
  published_at: string | null;
  created_at: string;
  updated_at: string;
}
```

**Step 2: Verify the export**

Check that `packages/shared/src/index.ts` re-exports from `./types` (it should already do `export * from "./types"`). If not, add the export.

**Step 3: Commit**

```bash
git add packages/shared/
git commit -m "feat(blog): add BlogPost, BlogCategory, BlogStatus shared types"
```

---

### Task 3: Feature Flag Toggle in Admin Settings

**Files:**
- Modify: `apps/web/src/features/admin/components/feature-settings-form.tsx`

**Step 1: Add `blog_enabled` to the settings interface**

In `FeatureSettingsFormProps.settings`, add:
```ts
blog_enabled: boolean;
```

**Step 2: Add the toggle to `featureOptions` array**

Add a new entry:
```ts
{
  key: "blog_enabled" as const,
  label: "Blog",
  description: "Enable the public blog and admin blog management.",
},
```

**Step 3: Update the feature-settings-container.tsx**

Read `apps/web/src/features/admin/components/feature-settings-container.tsx` and add `blog_enabled` to the settings keys it fetches from `app_settings`. Follow the existing pattern — it should already fetch all keys and pass them to `FeatureSettingsForm`.

**Step 4: Commit**

```bash
git add apps/web/src/features/admin/
git commit -m "feat(blog): add blog_enabled feature flag toggle in admin settings"
```

---

### Task 4: Server-Side Queries

**Files:**
- Create: `apps/web/src/features/blog/queries.ts`

**Step 1: Create the queries file**

Follow the pattern from `apps/web/src/features/announcements/queries.ts`:

```ts
import { createClient } from "@/lib/supabase/server";
import type { BlogCategory, BlogStatus } from "@procraft/shared";

export interface BlogPostWithAuthor {
  id: string;
  title: string;
  slug: string;
  body: string | null;
  excerpt: string | null;
  cover_image_url: string | null;
  category: BlogCategory;
  status: BlogStatus;
  meta_title: string | null;
  meta_description: string | null;
  author_id: string;
  published_at: string | null;
  created_at: string;
  updated_at: string;
  author_name: string;
  author_avatar_url: string | null;
}

export async function getAllBlogPosts(): Promise<BlogPostWithAuthor[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("blog_posts")
    .select("*, profiles!author_id(first_name, last_name, avatar_url)")
    .order("created_at", { ascending: false });

  if (error) throw error;

  return (data ?? []).map((row: any) => ({
    id: row.id,
    title: row.title,
    slug: row.slug,
    body: row.body,
    excerpt: row.excerpt,
    cover_image_url: row.cover_image_url,
    category: row.category as BlogCategory,
    status: row.status as BlogStatus,
    meta_title: row.meta_title,
    meta_description: row.meta_description,
    author_id: row.author_id,
    published_at: row.published_at,
    created_at: row.created_at,
    updated_at: row.updated_at,
    author_name: row.profiles
      ? `${row.profiles.first_name ?? ""} ${row.profiles.last_name ?? ""}`.trim()
      : "Unknown",
    author_avatar_url: row.profiles?.avatar_url ?? null,
  }));
}

export async function getPublishedBlogPosts(category?: BlogCategory): Promise<BlogPostWithAuthor[]> {
  const supabase = await createClient();
  let query = supabase
    .from("blog_posts")
    .select("*, profiles!author_id(first_name, last_name, avatar_url)")
    .eq("status", "published")
    .order("published_at", { ascending: false });

  if (category) {
    query = query.eq("category", category);
  }

  const { data, error } = await query;
  if (error) throw error;

  return (data ?? []).map((row: any) => ({
    id: row.id,
    title: row.title,
    slug: row.slug,
    body: row.body,
    excerpt: row.excerpt,
    cover_image_url: row.cover_image_url,
    category: row.category as BlogCategory,
    status: row.status as BlogStatus,
    meta_title: row.meta_title,
    meta_description: row.meta_description,
    author_id: row.author_id,
    published_at: row.published_at,
    created_at: row.created_at,
    updated_at: row.updated_at,
    author_name: row.profiles
      ? `${row.profiles.first_name ?? ""} ${row.profiles.last_name ?? ""}`.trim()
      : "Unknown",
    author_avatar_url: row.profiles?.avatar_url ?? null,
  }));
}

export async function getPublishedBlogPostBySlug(slug: string): Promise<BlogPostWithAuthor | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("blog_posts")
    .select("*, profiles!author_id(first_name, last_name, avatar_url)")
    .eq("slug", slug)
    .eq("status", "published")
    .single();

  if (error) {
    if (error.code === "PGRST116") return null; // Not found
    throw error;
  }

  return {
    id: data.id,
    title: data.title,
    slug: data.slug,
    body: data.body,
    excerpt: data.excerpt,
    cover_image_url: data.cover_image_url,
    category: data.category as BlogCategory,
    status: data.status as BlogStatus,
    meta_title: data.meta_title,
    meta_description: data.meta_description,
    author_id: data.author_id,
    published_at: data.published_at,
    created_at: data.created_at,
    updated_at: data.updated_at,
    author_name: data.profiles
      ? `${data.profiles.first_name ?? ""} ${data.profiles.last_name ?? ""}`.trim()
      : "Unknown",
    author_avatar_url: data.profiles?.avatar_url ?? null,
  };
}
```

**Step 2: Commit**

```bash
git add apps/web/src/features/blog/
git commit -m "feat(blog): add server-side query functions"
```

---

### Task 5: Admin Server Actions

**Files:**
- Create: `apps/web/src/features/blog/admin-actions.ts`

**Step 1: Create admin actions**

Follow the pattern from `apps/web/src/features/announcements/actions.ts`:

```ts
"use server";

import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { requireAdmin } from "@/features/auth/roles";
import { logActivity } from "@/features/activity/helpers";
import { createNotification } from "@/features/notifications/actions";
import { revalidatePath } from "next/cache";

function stripHtml(html: string): string {
  return html.replace(/<[^>]*>/g, "").trim();
}

function generateSlug(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100);
}

export async function createBlogPost(input: {
  title: string;
  slug?: string;
  body?: string;
  excerpt?: string;
  category?: string;
  cover_image_url?: string | null;
  meta_title?: string | null;
  meta_description?: string | null;
}) {
  await requireAdmin();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated" };

  const slug = input.slug || generateSlug(input.title);

  const { data, error } = await supabase
    .from("blog_posts")
    .insert({
      title: input.title,
      slug,
      body: input.body ?? "",
      excerpt: input.excerpt ?? null,
      category: input.category ?? "general",
      cover_image_url: input.cover_image_url ?? null,
      meta_title: input.meta_title ?? null,
      meta_description: input.meta_description ?? null,
      author_id: user.id,
    })
    .select("id")
    .single();

  if (error) {
    if (error.code === "23505" && error.message.includes("slug")) {
      return { error: "A post with this URL slug already exists. Please use a different slug." };
    }
    return { error: error.message };
  }

  await logActivity(supabase, {
    userId: user.id,
    actorId: user.id,
    category: "admin",
    action: "blog_post_created",
    description: `Created blog post "${input.title}"`,
    targetType: "blog_post",
    metadata: { blog_post_id: data.id, title: input.title },
  });

  revalidatePath("/admin/blog");
  return { error: null, id: data.id };
}

export async function updateBlogPost(
  id: string,
  input: {
    title?: string;
    slug?: string;
    body?: string;
    excerpt?: string;
    category?: string;
    cover_image_url?: string | null;
    meta_title?: string | null;
    meta_description?: string | null;
  }
) {
  await requireAdmin();
  const supabase = await createClient();

  const { error } = await supabase
    .from("blog_posts")
    .update(input)
    .eq("id", id);

  if (error) {
    if (error.code === "23505" && error.message.includes("slug")) {
      return { error: "A post with this URL slug already exists." };
    }
    return { error: error.message };
  }

  revalidatePath("/admin/blog");
  revalidatePath("/blog");
  return { error: null };
}

export async function publishBlogPost(id: string) {
  await requireAdmin();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated" };

  const { data, error } = await supabase
    .from("blog_posts")
    .update({ status: "published", published_at: new Date().toISOString() })
    .eq("id", id)
    .select("title, body, excerpt, slug")
    .single();

  if (error) return { error: error.message };

  await logActivity(supabase, {
    userId: user.id,
    actorId: user.id,
    category: "admin",
    action: "blog_post_published",
    description: `Published blog post "${data.title}"`,
    targetType: "blog_post",
    metadata: { blog_post_id: id },
  });

  revalidatePath("/admin/blog");
  revalidatePath("/blog");
  revalidatePath(`/blog/${data.slug}`);

  // Fire-and-forget notifications
  sendBlogNotification(data.title, data.excerpt || data.body || "", data.slug).catch(console.error);

  return { error: null };
}

export async function unpublishBlogPost(id: string) {
  await requireAdmin();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated" };

  const { data: post } = await supabase
    .from("blog_posts")
    .select("title, slug")
    .eq("id", id)
    .single();

  const { error } = await supabase
    .from("blog_posts")
    .update({ status: "draft", published_at: null })
    .eq("id", id);

  if (error) return { error: error.message };

  await logActivity(supabase, {
    userId: user.id,
    actorId: user.id,
    category: "admin",
    action: "blog_post_unpublished",
    description: `Unpublished blog post "${post?.title ?? id}"`,
    targetType: "blog_post",
    metadata: { blog_post_id: id },
  });

  revalidatePath("/admin/blog");
  revalidatePath("/blog");
  if (post?.slug) revalidatePath(`/blog/${post.slug}`);
  return { error: null };
}

export async function deleteBlogPost(id: string) {
  await requireAdmin();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated" };

  const { data: post } = await supabase
    .from("blog_posts")
    .select("title, slug")
    .eq("id", id)
    .single();

  const { error } = await supabase
    .from("blog_posts")
    .delete()
    .eq("id", id);

  if (error) return { error: error.message };

  await logActivity(supabase, {
    userId: user.id,
    actorId: user.id,
    category: "admin",
    action: "blog_post_deleted",
    description: `Deleted blog post "${post?.title ?? id}"`,
    targetType: "blog_post",
    metadata: { blog_post_id: id, title: post?.title },
  });

  revalidatePath("/admin/blog");
  revalidatePath("/blog");
  if (post?.slug) revalidatePath(`/blog/${post.slug}`);
  return { error: null };
}

async function sendBlogNotification(title: string, body: string, slug: string) {
  const serviceClient = createServiceClient();

  const { data: users, error } = await serviceClient
    .from("profiles")
    .select("id, notification_preferences")
    .eq("status", "active");

  if (error || !users) {
    console.error("Failed to fetch users for blog notification:", error?.message);
    return;
  }

  const subscribedUsers = users.filter((user) => {
    const prefs = user.notification_preferences as Record<string, unknown> | null;
    if (!prefs) return true;
    return prefs.product_updates !== false;
  });

  const plainBody = stripHtml(body);
  const truncatedBody =
    plainBody.length > 100 ? plainBody.slice(0, 100) + "..." : plainBody;

  const notificationPromises = subscribedUsers.map((user) =>
    createNotification({
      userId: user.id,
      type: "system",
      title: `New blog post: ${title}`,
      body: truncatedBody || "A new blog post has been published",
      actionUrl: `/blog/${slug}`,
    })
  );

  await Promise.all(notificationPromises);
}
```

**Step 2: Commit**

```bash
git add apps/web/src/features/blog/
git commit -m "feat(blog): add admin server actions (CRUD, publish, notifications)"
```

---

### Task 6: Extend Rich Text Editor with Image Upload

**Files:**
- Modify: `apps/web/src/components/rich-text-editor.tsx`

**Step 1: Install the Tiptap Image extension**

```bash
npm install @tiptap/extension-image -w apps/web
```

**Step 2: Add image upload support to the editor**

The editor needs a new optional prop `onImageUpload` — a function that takes a `File` and returns a `Promise<string>` (the public URL). When provided, an image button appears in the toolbar.

Add the `Image` extension import and the `ImageIcon` from lucide-react. Add the `onImageUpload` prop to the interface. Add the image toolbar button (only when `onImageUpload` is provided). Register the `Image` extension in the editor config.

The toolbar image button should:
1. Open a hidden file input
2. On file select, call `onImageUpload(file)` to get the URL
3. Insert the image into the editor at cursor position with `editor.chain().focus().setImage({ src: url }).run()`

Also support drag-and-drop: add `handleDrop` to `editorProps` that intercepts dropped image files, uploads via `onImageUpload`, and inserts them.

**Step 3: Commit**

```bash
git add apps/web/src/components/rich-text-editor.tsx apps/web/package.json apps/web/package-lock.json
git commit -m "feat(blog): extend rich text editor with image upload support"
```

---

### Task 7: Admin Blog Page + Table + Panel Components

**Files:**
- Create: `apps/web/src/app/(dashboard)/admin/blog/page.tsx`
- Create: `apps/web/src/features/blog/components/blog-post-table.tsx`
- Create: `apps/web/src/features/blog/components/blog-post-panel.tsx`

**Step 1: Create the admin page**

Follow the pattern from `apps/web/src/app/(dashboard)/admin/updates/page.tsx`:

```tsx
import { getAllBlogPosts } from "@/features/blog/queries";
import { BlogPostTable } from "@/features/blog/components/blog-post-table";

export default async function AdminBlogPage() {
  const posts = await getAllBlogPosts();

  return (
    <div className="space-y-8">
      <div className="hidden md:flex md:items-center md:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Blog</h1>
          <p className="text-muted-foreground">
            Create and manage blog posts.
          </p>
        </div>
      </div>

      <BlogPostTable initialPosts={posts} />
    </div>
  );
}
```

**Step 2: Create the blog post table component**

Follow the 40/60 split pattern from `apps/web/src/features/announcements/components/announcement-table.tsx`. This is a client component that manages:

- Left side (40%): table with columns for Title, Category (badge), Status (draft/published badge), Author, Date
- Filters: category dropdown, status dropdown, title search
- "New Post" button that opens panel in create mode
- Row click opens panel in edit mode
- Right side (60%): `BlogPostPanel` inline (desktop) or in `Drawer` (mobile)

Use `useMediaQuery` or `useIsMobile` hook for responsive panel/drawer switching.

**Step 3: Create the blog post panel component**

Follow the pattern from announcement panel. The panel should include:

- Title input
- Slug input (auto-generated from title, editable) — use a `useEffect` that updates slug when title changes (only in create mode, not edit mode)
- Category selector (`Select` component with 4 options)
- Cover image upload area (drag-and-drop zone or click to upload, shows preview when set)
  - Upload to `blog-images` bucket at path `posts/{post_id}/cover/{filename}`
  - Show image preview with remove button
- Tiptap `RichTextEditor` with `onImageUpload` prop that uploads to `blog-images` bucket at `inline/{uuid}/{filename}` and returns the public URL
- Excerpt textarea (optional)
- Collapsible SEO section: meta title input, meta description textarea
- Action buttons: Save Draft, Publish/Unpublish, Delete (with confirmation dialog)

For cover image upload, use a pattern similar to how announcements handle image_url — direct upload to Supabase Storage via browser client, then save the public URL to the post record.

**Step 4: Commit**

```bash
git add apps/web/src/app/(dashboard)/admin/blog/ apps/web/src/features/blog/components/
git commit -m "feat(blog): add admin blog management page with table and editor panel"
```

---

### Task 8: Admin Sidebar + Nav Integration

**Files:**
- Modify: `apps/web/src/lib/nav.ts`
- Modify: `apps/web/src/components/app-sidebar.tsx`

**Step 1: Add admin blog nav item**

In `apps/web/src/lib/nav.ts`, add to the `adminNavItems` array (after "Updates", before "Support"):

```ts
import { ..., PenLine } from "lucide-react";

// Add to adminNavItems:
{ title: "Blog", href: "/admin/blog", icon: PenLine },
```

**Step 2: Add page route entries**

In the `pageRoutes` object in `nav.ts`, add:

```ts
"/admin/blog": {
  title: "Blog",
  description: "Create and manage blog posts",
},
```

**Step 3: Add blog link to user sidebar**

In `apps/web/src/components/app-sidebar.tsx`, add a "Blog" link in the sidebar content area (near the Updates/Support links). This should be conditionally rendered based on `blog_enabled` feature flag. Read `blog_enabled` the same way `feedbackEnabled` is read. Use the `PenLine` icon from lucide-react.

**Step 4: Commit**

```bash
git add apps/web/src/lib/nav.ts apps/web/src/components/app-sidebar.tsx
git commit -m "feat(blog): add blog to admin sidebar and navigation"
```

---

### Task 9: Public Blog List Page (`/blog`)

**Files:**
- Create: `apps/web/src/app/(marketing)/blog/page.tsx`
- Create: `apps/web/src/features/blog/components/blog-list.tsx`
- Create: `apps/web/src/features/blog/components/blog-post-card.tsx`

**Step 1: Create the blog list page**

This is a server component under the `(marketing)` route group (which already has the marketing layout with footer and cookie consent). It fetches published posts and renders the list.

```tsx
import { Metadata } from "next";
import { APP_NAME } from "@/lib/config";
import { getPublishedBlogPosts } from "@/features/blog/queries";
import { BlogList } from "@/features/blog/components/blog-list";

export const metadata: Metadata = {
  title: `Blog | ${APP_NAME}`,
  description: `Latest news, updates, and insights from ${APP_NAME}.`,
};

export default async function BlogPage() {
  const posts = await getPublishedBlogPosts();

  return (
    <div className="min-h-screen">
      {/* Header — reuse the marketing header pattern from the landing page */}
      <header className="border-b">
        <div className="container mx-auto flex h-16 items-center justify-between px-4">
          {/* Same header as landing page — APP_NAME + nav buttons */}
        </div>
      </header>

      <main className="container mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="mb-12 text-center">
          <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">Blog</h1>
          <p className="mt-4 text-lg text-muted-foreground">
            Latest news, updates, and insights.
          </p>
        </div>

        <BlogList initialPosts={posts} />
      </main>
    </div>
  );
}
```

**Step 2: Create the blog list component**

Client component that renders:
- Category filter pills at the top (All, General, Product, Technical, Community) — `rounded-full px-4` pill buttons
- Responsive grid: `grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8`
- Each post rendered as `BlogPostCard`
- Client-side category filtering (filter the initialPosts array)
- Empty state if no posts

**Step 3: Create the blog post card component**

Card showing:
- Cover image (aspect-video, rounded-xl, object-cover) — fallback to a gradient placeholder if no cover
- Category badge (colored pill)
- Title (text-xl font-semibold, line-clamp-2)
- Excerpt (text-muted-foreground, line-clamp-3)
- Author avatar + name + formatted date at bottom
- Entire card is a `Link` to `/blog/{slug}`
- Hover effects: `hover:translate-x-0.5 transition-all` (per dashboard polish patterns)

**Step 4: Commit**

```bash
git add apps/web/src/app/(marketing)/blog/ apps/web/src/features/blog/components/
git commit -m "feat(blog): add public blog list page with category filters"
```

---

### Task 10: Public Blog Post Page (`/blog/[slug]`)

**Files:**
- Create: `apps/web/src/app/(marketing)/blog/[slug]/page.tsx`
- Create: `apps/web/src/features/blog/components/blog-post-content.tsx`

**Step 1: Create the blog post page**

Server component with `generateMetadata` for SEO:

```tsx
import { Metadata } from "next";
import { notFound } from "next/navigation";
import { APP_NAME } from "@/lib/config";
import { getPublishedBlogPostBySlug } from "@/features/blog/queries";
import { BlogPostContent } from "@/features/blog/components/blog-post-content";

interface Props {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPublishedBlogPostBySlug(slug);
  if (!post) return { title: "Post Not Found" };

  const title = post.meta_title || post.title;
  const description = post.meta_description || post.excerpt || "";

  return {
    title: `${title} | ${APP_NAME}`,
    description,
    openGraph: {
      title,
      description,
      type: "article",
      publishedTime: post.published_at ?? undefined,
      authors: [post.author_name],
      images: post.cover_image_url ? [{ url: post.cover_image_url }] : [],
    },
  };
}

export default async function BlogPostPage({ params }: Props) {
  const { slug } = await params;
  const post = await getPublishedBlogPostBySlug(slug);
  if (!post) notFound();

  return <BlogPostContent post={post} />;
}
```

**Step 2: Create the blog post content component**

Clean reading layout:
- Full-width header with back link to `/blog`
- Cover image as hero (full-width, max-h-[480px], object-cover, rounded-xl)
- Narrow content column (`max-w-3xl mx-auto`)
- Category badge + formatted date + reading time estimate
- Title (text-3xl sm:text-4xl font-bold)
- Author info: avatar + name
- Body: rendered HTML in a `prose dark:prose-invert` container
- Structured data (Article JSON-LD script tag)

**Step 3: Commit**

```bash
git add apps/web/src/app/(marketing)/blog/ apps/web/src/features/blog/components/
git commit -m "feat(blog): add public blog post page with SEO and clean reading layout"
```

---

### Task 11: Mobile Blog Screens

**Files:**
- Create: `apps/mobile/app/(app)/(tabs)/you/blog.tsx`
- Create: `apps/mobile/app/(app)/(tabs)/you/blog-detail.tsx`

**Step 1: Create the blog list screen**

Follow the pattern from `apps/mobile/app/(app)/(tabs)/you/changelog.tsx`:

- `ScreenLayout` with `ScreenHeader` (title "Blog", back button)
- Fetch published blog posts from Supabase on mount
- Category filter pills (horizontal `ScrollView` with pill buttons)
- `FlatList` of blog post cards: cover image, title, category badge, date, author, excerpt
- Pull to refresh
- Empty state when no posts
- Tap navigates to blog detail screen

**Step 2: Create the blog detail screen**

- `ScreenLayout` with `ScreenHeader` (title = post title, back button)
- Cover image at top (full width, aspect-video)
- Title, category badge, date, author name
- Body rendered as HTML — use the same HTML stripping/rendering approach as changelog
  - For simple rendering, strip HTML and show as plain text
  - For richer rendering, use `react-native-render-html` if already installed, or WebView
  - Check what the changelog screen does and follow the same approach

**Step 3: Add blog row to You tab**

In `apps/mobile/app/(app)/(tabs)/you/index.tsx`, add a "Blog" `SettingsRow` in an appropriate section (near "What's New" / changelog). Conditionally show based on `blog_enabled` feature flag.

**Step 4: Commit**

```bash
git add apps/mobile/app/(app)/(tabs)/you/
git commit -m "feat(blog): add mobile blog list and detail screens"
```

---

### Task 12: Feature Documentation

**Files:**
- Create: `apps/web/src/features/blog/CLAUDE.md`
- Modify: `CLAUDE.md` (root)

**Step 1: Create the feature CLAUDE.md**

```markdown
# Blog

## Purpose

Admin-authored blog with rich text content, inline images, SEO support, and public-facing reading experience. Part of the marketing site.

## Database

- `blog_posts` table with RLS (anyone reads published, admins CRUD)
- Columns: title, slug (unique), body (HTML via Tiptap), excerpt, cover_image_url, category, status (draft/published), meta_title, meta_description, author_id, published_at
- Storage: `blog-images` bucket for cover images and inline images

## Server Actions (`admin-actions.ts`)

- `createBlogPost`, `updateBlogPost`, `publishBlogPost`, `unpublishBlogPost`, `deleteBlogPost`
- Publishing triggers notification fan-out to subscribed users (product_updates preference)

## Queries (`queries.ts`)

- `getAllBlogPosts()` — admin view (includes drafts)
- `getPublishedBlogPosts(category?)` — public view (published only, optional category filter)
- `getPublishedBlogPostBySlug(slug)` — single post by slug
- All return `BlogPostWithAuthor` with joined author_name and author_avatar_url

## Admin UI

- `/admin/blog` — 40/60 split table + panel layout
- Panel uses `RichTextEditor` with inline image upload, cover image upload, SEO fields

## Public UI

- `/blog` — grid of published posts with category filter pills (under (marketing) route group)
- `/blog/[slug]` — full post page with SEO meta tags, OG image, clean reading layout

## Mobile

- You tab → Blog — list of published posts with category filters
- Blog detail screen — cover image, title, body

## Feature Flag

- `blog_enabled` in `app_settings`
- Controls: sidebar link visibility, admin page access, mobile You tab row
```

**Step 2: Update root CLAUDE.md**

Add a "Blog" section to the root CLAUDE.md following the pattern of existing feature sections (Feedback & Support, Invites, etc.):

```markdown
## Blog

Admin-authored blog with public-facing reading experience:

- **Database:** `blog_posts` table with draft/publish workflow, SEO fields (slug, meta_title, meta_description)
- **Storage:** `blog-images` Supabase Storage bucket for cover images and inline editor images
- **Admin UI:** `/admin/blog` — 40/60 split table + panel with Tiptap rich text editor (inline image upload), cover image upload, SEO fields
- **Public UI (Web):** `/blog` (post grid with category filters) and `/blog/[slug]` (full post with SEO)
- **Mobile UI:** You tab → Blog screen with list and detail views
- **Categories:** general, product, technical, community
- **Feature flag:** `blog_enabled` in `app_settings`
- **Notifications:** Publishing notifies users subscribed to `product_updates` preference
- **Server actions:** `apps/web/src/features/blog/admin-actions.ts`
- **Feature docs:** `apps/web/src/features/blog/CLAUDE.md`
- **Shared types:** `BlogPost`, `BlogCategory`, `BlogStatus` in `@procraft/shared`
```

**Step 3: Commit**

```bash
git add apps/web/src/features/blog/CLAUDE.md CLAUDE.md
git commit -m "docs(blog): add feature documentation and update root CLAUDE.md"
```

---

### Task 13: Final Integration Check

**Step 1: Verify the web app builds**

```bash
npm run build:web
```

Fix any TypeScript errors that arise.

**Step 2: Test the admin flow manually**

1. Start dev: `npm run dev:web`
2. Log in as admin
3. Navigate to `/admin/blog`
4. Create a new blog post with title, body, cover image, category
5. Verify slug auto-generates
6. Save as draft, then publish
7. Check `/blog` shows the published post
8. Check `/blog/{slug}` shows the full post with correct SEO meta

**Step 3: Test feature flag**

1. Go to `/admin/settings/features`
2. Toggle `blog_enabled` off
3. Verify `/blog` page handles the disabled state
4. Verify sidebar "Blog" link disappears

**Step 4: Run security advisors**

Use the Supabase MCP `get_advisors` tool with type "security" to check for any missing RLS policies.

**Step 5: Final commit (if any fixes)**

```bash
git add -A
git commit -m "fix(blog): address build errors and integration issues"
```
