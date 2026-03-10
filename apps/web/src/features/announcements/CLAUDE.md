# Announcements

## Purpose

Rich announcements (general, maintenance, community, event) with draft/publish workflow. Part of the unified Updates feed alongside changelog versions.

## Database

- `announcements` table with RLS (users see published, admins CRUD)
- Columns: title, body (HTML via Tiptap), category, image_url, status (draft/published), published_at, author_id
- Storage: `announcements` bucket for optional images

## Server Actions (`actions.ts`)

- `createAnnouncement`, `updateAnnouncement`, `publishAnnouncement`, `unpublishAnnouncement`, `deleteAnnouncement`
- Publishing triggers notification fan-out to subscribed users

## Queries (`queries.ts`)

- `getAllAnnouncements()` -- admin view (includes drafts)
- `getPublishedAnnouncements()` -- user view (published only)
- Both return `AnnouncementWithAuthor` with joined author_name

## Admin UI

- Tab in `/admin/updates` (alongside Changelog tab)
- 40/60 split table + panel layout (same pattern as changelog)
- Panel uses `RichTextEditor` for body editing

## User UI

- Mixed into Updates timeline at `/dashboard/updates`
- Interleaved with changelog versions, sorted by published_at
- Category badges: purple (general), orange (maintenance), teal (community), pink (event)

## Realtime

- Subscribed via expanded `useChangelog` hook (same channel as changelog)
- Unread tracking checks both announcements and changelog_versions against `profiles.updates_last_seen_at`
