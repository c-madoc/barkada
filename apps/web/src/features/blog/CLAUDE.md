# Blog

## Purpose

Admin-authored blog with rich text content, inline images, SEO support, and public-facing reading experience. Part of the marketing site.

## Database

- `blog_posts` table with RLS (anyone reads published, admins CRUD)
- Columns: title, slug (unique), body (HTML via Tiptap), excerpt, cover_image_url, category, status (draft/published), meta_title, meta_description, author_id, author_display, author_display_name, published_at
- `author_display`: 'profile' (show name+avatar), 'custom' (show custom name only), or 'hidden' (no author shown)
- `author_display_name`: custom display name text (only used when author_display='custom')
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

- `/admin/updates?view=blog` — Blog tab within the unified Updates page (40/60 split table + panel)
- Panel uses `RichTextEditor` with inline image upload, cover image upload, SEO fields
- "Post as" radio group beside category: Profile (name+avatar), Custom name (text only), Hidden
- Blog tab is gated by `blog_enabled` feature flag

## Public UI

- `/blog` — grid of published posts with category filter pills (under (marketing) route group)
- `/blog/[slug]` — full post page with SEO meta tags, OG image, clean reading layout

## Mobile

- You tab → Blog — list of published posts with category filters
- Blog detail screen — cover image, title, body

## Feature Flag

- `blog_enabled` in `app_settings`
- Controls: admin updates Blog tab visibility, mobile You tab row
