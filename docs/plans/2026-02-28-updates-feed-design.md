# Updates Feed Design

Expand the changelog system into a unified "Updates" feed that includes both changelog versions and announcements. Reuses existing changelog infrastructure and page, adding announcements as a new content type with rich text editing via Tiptap.

## Data Model

### New `announcements` table

| Column | Type | Notes |
|--------|------|-------|
| `id` | uuid PK | `gen_random_uuid()` |
| `title` | text NOT NULL | Announcement title |
| `body` | text NOT NULL DEFAULT '' | Rich text HTML via Tiptap |
| `category` | text | `general`, `maintenance`, `community`, `event` |
| `image_url` | text | Optional image (Supabase Storage) |
| `status` | text NOT NULL DEFAULT 'draft' | `draft` or `published` |
| `published_at` | timestamptz | Set on publish |
| `author_id` | uuid FK → profiles | |
| `created_at` | timestamptz | |
| `updated_at` | timestamptz | |

RLS: Users see published only, admins full CRUD. Same pattern as `changelog_versions`.

Realtime enabled with `REPLICA IDENTITY FULL`.

### Column rename

`profiles.changelog_last_seen_at` → `profiles.updates_last_seen_at`

One timestamp covers both content types since they share the same feed page.

### Storage

New `announcements` Supabase Storage bucket for optional images. Public read, admin-only upload.

### Shared types (`@procraft/shared`)

```ts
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

## Admin UI

### Route change

`/admin/changelog` → `/admin/updates`

### Layout

Two tabs at top: **Changelog** | **Announcements**

**Changelog tab** — No changes. Existing table + 40/60 split panel.

**Announcements tab** — Same 40/60 split layout:

- **Left (40%): Table** — Columns: Title, Category (badge), Status (badge), Date, Author. Click row to edit.
- **Right (60%): Sticky panel** — Create/edit form:
  - Title input
  - Category dropdown (General, Maintenance, Community, Event, None)
  - Tiptap rich text editor (reusable component)
  - Optional image upload
  - Footer: Save Draft / Publish / Unpublish / Delete (same state pattern as changelog)
- **Mobile:** Panel becomes drawer

### Admin sidebar

"Changelog" → "Updates" (label + href)

## Reusable Tiptap Editor Component

Extract a generic `RichTextEditor` from the existing content editor toolbar pattern.

**Location:** `apps/web/src/components/rich-text-editor.tsx`

**Props:** `content: string`, `onChange: (html: string) => void`, `placeholder?: string`

**Extensions:** StarterKit + Link + Placeholder (same as existing)

**Toolbar:** Bold, Italic, H2, H3, Bullet list, Ordered list, Blockquote, Link, Undo, Redo

## User-Facing Feed

### Route change

`/dashboard/changelog` → `/dashboard/updates`

### Header

- Label: "UPDATES" (uppercase mono)
- Heading: "What's New"
- Description: "All the latest updates, announcements, and changes"
- Subscription toggle (existing `product_updates` preference)

### Filter pills

`All | Announcements | New | Improved | Fixed | Deprecated`

- "All" — everything interleaved by `published_at`
- "Announcements" — announcements only
- Rest — changelog items by type (existing behavior)

### Timeline — mixed feed

Changelog versions render as today (version label, tag badge, date, items list).

Announcements render as distinct cards:
- Category badge (purple=General, orange=Maintenance, teal=Community, pink=Event)
- Title (larger/bolder)
- Body as rendered HTML with prose styling
- Optional image below body
- Author name + date
- Visual differentiation: distinct icon on timeline dot or subtle left border accent

Feed sorted by `published_at` DESC across both types.

### Realtime

Existing `useChangelog` hook expands to subscribe to `announcements` table too. Both types merge into one sorted array.

### Unread badge

Sidebar badge checks both `changelog_versions` and `announcements` against `updates_last_seen_at`.

## Notifications

On publish, same pipeline as changelog:
- `sendAnnouncementNotification(title, category, announcementId)` helper
- Notifies users where `notification_preferences.product_updates !== false`
- Notification: type `"system"`, title = announcement title, body = first ~100 chars plain text from HTML, `actionUrl = "/dashboard/updates"`
- Push delivery via existing DB trigger → webhook → Trigger.dev pipeline

## Mobile

- "What's New" screen fetches from both tables
- Same mixed timeline / filter concept
- Labels update to match web
- Brings mobile up to date with current `changelog_versions` + `changelog_items` schema (mobile currently on old schema)

## Route & Reference Changes

| Old | New |
|-----|-----|
| `/dashboard/changelog` | `/dashboard/updates` |
| `/admin/changelog` | `/admin/updates` |
| `profiles.changelog_last_seen_at` | `profiles.updates_last_seen_at` |
| Sidebar labels "Changelog" | Sidebar labels "Updates" |

All references across web and mobile apps need updating.
