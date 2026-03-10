# Blog Feature Design

## Overview

Admin-authored blog with rich text content, inline images, cover images, SEO support, and a public-facing reading experience. Available on web (public route) and mobile app.

## Requirements

- **Admin authoring:** Admins create/edit/publish blog posts via `/admin/blog` using the 40/60 split panel pattern
- **Rich content:** Tiptap editor with inline image upload + optional cover image per post
- **Draft/publish workflow:** Posts start as drafts, admins publish when ready
- **Fixed categories:** General, Product, Technical, Community
- **SEO:** Custom slugs, meta title/description, OG image (cover image), `generateMetadata`
- **Public route:** `/blog` (list) and `/blog/[slug]` (post) — no auth required
- **Mobile:** Blog list + detail screens in the Expo app
- **Feature flag:** `blog_enabled` in `app_settings`
- **Notifications:** Notify subscribed users on publish (reuse `product_updates` preference)

## Database

### `blog_posts` table

```sql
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
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
```

### RLS Policies

- **Public read:** Anyone (anon + authenticated) can SELECT where `status = 'published'`
- **Admin full access:** `is_admin()` can SELECT all, INSERT, UPDATE, DELETE

### Indexes

- `idx_blog_posts_published` on `(published_at DESC) WHERE status = 'published'` — fast public listing
- `idx_blog_posts_slug` on `(slug)` — fast slug lookup (already unique constraint)
- `idx_blog_posts_category` on `(category) WHERE status = 'published'` — category filtering

### Realtime

- Enable replica identity full + add to supabase_realtime publication (for admin panel live updates)

### Updated_at trigger

- Reuse `handle_updated_at()` trigger

## Storage

### `blog-images` bucket

- **Public read:** true (images displayed on public blog pages)
- **File size limit:** 10MB
- **Allowed MIME types:** image/jpeg, image/png, image/webp, image/gif
- **RLS:** Admin-only upload/update/delete, public read
- **Path structure:** `posts/{post_id}/{filename}` for cover images, `inline/{uuid}/{filename}` for inline editor images

## Feature Flag

- Key: `blog_enabled` in `app_settings`
- Default: `true`
- Add to `allow_authenticated_read_feature_flags` RLS policy
- Admin toggle on `/admin/settings/features`
- When disabled: public `/blog` route shows nothing or redirects, admin page shows disabled message, mobile hides blog entry

## Shared Types (`@procraft/shared`)

```ts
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
  // Joined fields
  author?: {
    id: string;
    first_name: string;
    last_name: string;
    avatar_url: string | null;
  };
}
```

## Web — Admin UI (`/admin/blog`)

### Layout

40/60 split table + panel, matching existing admin patterns (announcements, changelog, support).

### Table (left, 40%)

- Columns: Title, Category (badge), Status (draft/published badge), Author, Date
- Filters: category dropdown, status dropdown
- Search by title
- "New Post" button opens panel in create mode
- Row click opens panel in edit mode

### Panel (right, 60%)

- **Create/edit form:**
  - Title input
  - Slug input (auto-generated from title, editable)
  - Category selector (dropdown)
  - Cover image upload (drag-and-drop or click, preview)
  - Tiptap rich text editor with inline image upload toolbar button
  - Excerpt textarea (optional, auto-generated from body if empty)
  - SEO section (collapsible): meta title, meta description
- **Actions:**
  - Save Draft
  - Publish (sets `published_at`, changes status)
  - Unpublish (reverts to draft)
  - Delete (with confirmation)
- Mobile: rendered in `<Drawer>` instead of inline panel

## Web — Public UI (`/blog`)

### Blog List Page (`/blog`)

- Grid layout with post cards (cover image, category badge, title, excerpt, date, author avatar + name)
- Category filter pills at the top
- Responsive: 3 columns desktop, 2 tablet, 1 mobile
- Pagination or "Load more"
- `generateMetadata` with generic blog meta tags

### Blog Post Page (`/blog/[slug]`)

- Clean reading layout (narrow content column, ~720px max-width)
- Cover image as hero (full-width above content)
- Title, author (avatar + name), date, category badge
- Rendered HTML body
- `generateMetadata` with post-specific title, description, OG image

### SEO

- `generateMetadata` on both `/blog` and `/blog/[slug]`
- OG image from cover_image_url
- Structured data (Article schema) on post pages

## Mobile (Expo)

### Blog List Screen

- Accessible from You tab → "Blog" or dedicated navigation entry
- Card list: cover image, title, category badge, date, author, excerpt
- Category filter (horizontal scrollable pills)
- Pull to refresh

### Blog Detail Screen

- Cover image at top
- Title, author, date, category
- HTML body rendered (using existing HTML rendering approach from announcements)

## Tiptap Image Extension

Extend the existing `rich-text-editor.tsx`:

- Add image upload button to toolbar
- On click: file picker → upload to `blog-images` bucket at `inline/{uuid}/{filename}` → insert `<img src="public_url">` into editor
- Support drag-and-drop image insertion
- Image resize/alignment optional (can add later)

## Notifications

On publish, notify users subscribed to `product_updates` preference:
- Type: `system`
- Title: "New blog post: {title}"
- Body: excerpt or first ~100 chars
- Action URL: `/blog/{slug}`

## Activity Logging

Log admin actions to `activity_log`:
- `blog_post_created`, `blog_post_published`, `blog_post_unpublished`, `blog_post_updated`, `blog_post_deleted`
- Category: `admin`
- Target type: `blog_post`

## File Structure

```
apps/web/src/features/blog/
├── actions.ts              # Public queries (getPublishedPosts, getPostBySlug)
├── admin-actions.ts        # Admin CRUD (create, update, publish, delete)
├── queries.ts              # Server-side query functions
├── CLAUDE.md               # Feature documentation
└── components/
    ├── blog-post-table.tsx       # Admin table
    ├── blog-post-panel.tsx       # Admin create/edit panel
    ├── blog-list.tsx             # Public blog list
    ├── blog-post-card.tsx        # Card component for list
    └── blog-post-content.tsx     # Post reading view

apps/web/src/app/(public)/blog/
├── page.tsx                # Blog list page
└── [slug]/
    └── page.tsx            # Blog post page

apps/web/src/app/(app)/admin/blog/
└── page.tsx                # Admin blog management

apps/mobile/app/(app)/(tabs)/you/blog/
├── index.tsx               # Blog list screen
└── [slug].tsx              # Blog detail screen
```
