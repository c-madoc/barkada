# Changelog / What's New — Design

## Overview

Admin-managed changelog system where admins create structured entries (title, rich HTML body, category tag) with draft/publish workflow. Users see a "What's New" link with an unread badge, leading to a dedicated changelog page. Publishing can optionally notify all users via the existing notification pipeline.

## Data Model

### `changelog_entries` table

| Column | Type | Notes |
|--------|------|-------|
| `id` | uuid PK | Default `gen_random_uuid()` |
| `title` | text NOT NULL | Entry title |
| `body` | text | HTML from Tiptap editor |
| `category` | text NOT NULL | CHECK: `new_feature`, `improvement`, `bug_fix`, `announcement` |
| `status` | text NOT NULL DEFAULT 'draft' | CHECK: `draft`, `published` |
| `published_at` | timestamptz | Set when status changes to `published` |
| `author_id` | uuid FK → profiles NOT NULL | Admin who created it |
| `send_notification` | boolean DEFAULT false | Whether to notify users on publish |
| `action_url` | text | Optional link |
| `created_at` | timestamptz DEFAULT now() | |
| `updated_at` | timestamptz DEFAULT now() | |

### Unread tracking

Add `changelog_last_seen_at timestamptz` column to `profiles`. When a user opens the changelog page, update this timestamp. Badge displays when any published entry has `published_at > changelog_last_seen_at`.

### RLS Policies

- All authenticated users can SELECT where `status = 'published'`
- Admins can SELECT all rows (drafts + published)
- Admins can INSERT, UPDATE, DELETE

## Admin UI

### Route: `/admin/changelog`

Added to `adminNavItems` in `@/lib/nav.ts`.

### List view

- Table of all entries (drafts + published), newest first
- Columns: title, category badge, status badge, published date, author
- "New Entry" button in header
- Click row to edit

### Create/Edit form

- Title input
- Category select (`New Feature`, `Improvement`, `Bug Fix`, `Announcement`)
- Tiptap rich text editor for body (reuses extensions/toolbar pattern from `features/content/`)
- Optional action URL input
- "Send notification to users" toggle
- Actions: Save as Draft, Publish, Unpublish, Delete (with confirmation)

## User-Facing UI

### Web

- "What's New" link at bottom of sidebar, below main nav items, above footer/user menu
- Dot badge when unread entries exist (`published_at > changelog_last_seen_at`)
- Route: `/dashboard/changelog` — reverse-chronological list of published entries
- Each entry: category badge, title, published date, author name, HTML body rendered with `prose` classes
- Opening the page updates `changelog_last_seen_at`

### Mobile

- "What's New" row in You tab, in a section near the bottom (above Sign Out)
- Dot badge for unread entries
- Screen: reverse-chronological list of published entries
- Opening the screen clears unread state

## Notification Integration

When an admin publishes an entry with "Send notification" toggled on:

- Server action calls `createNotification()` for each active user
- Notification type: `product_updates` (users can opt out via existing notification preferences)
- Notification title: the changelog entry title
- Notification body: truncated plain-text excerpt of the HTML body
- `action_url`: `/dashboard/changelog`
- Reuses entire existing pipeline: Realtime for in-app, webhook → Trigger.dev → Expo for push

## Technology

- **Editor:** Tiptap v3 (already installed — `@tiptap/react`, `@tiptap/starter-kit`, `@tiptap/extension-link`, `@tiptap/extension-placeholder`)
- **Content format:** HTML strings (same as content pages)
- **Rendering:** `@tailwindcss/typography` `prose` classes (already installed)
- **Sanitization:** `isomorphic-dompurify` (already installed)
