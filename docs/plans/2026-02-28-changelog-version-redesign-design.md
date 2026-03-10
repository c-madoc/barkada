# Changelog Version-Based Redesign

## Date: 2026-02-28

## Overview

Redesign the changelog system from standalone entries to a version-based model where items are grouped under versioned releases. Add user-controlled notification subscription that syncs with the settings page.

## Key Decisions

- **Data model:** Two tables — `changelog_versions` + `changelog_items`
- **Versioning:** Freeform text (admin types any string)
- **Item format:** Title + plain-text description (no rich text per item)
- **Notifications:** User-controlled subscription via `product_updates` preference. Publishing always notifies subscribed users. No admin toggle.
- **Admin layout:** 40/60 split-panel consistent with existing admin patterns
- **User layout:** Timeline view with filter pills, subscription toggle at top

## Database Schema

### `changelog_versions` table

| Column | Type | Notes |
|--------|------|-------|
| id | uuid PK | gen_random_uuid() |
| version | text NOT NULL | Freeform: "3.2.0", "February Update", etc. |
| date | date NOT NULL | Release date |
| tag | text | Optional: "Latest", "Major", "Beta", "Hotfix", or NULL |
| status | text NOT NULL DEFAULT 'draft' | 'draft' or 'published' |
| published_at | timestamptz | Set on publish, NULL when draft |
| author_id | uuid NOT NULL | FK -> profiles(id) ON DELETE CASCADE |
| created_at | timestamptz DEFAULT now() | |
| updated_at | timestamptz DEFAULT now() | Auto-updated by trigger |

### `changelog_items` table

| Column | Type | Notes |
|--------|------|-------|
| id | uuid PK | gen_random_uuid() |
| version_id | uuid NOT NULL | FK -> changelog_versions(id) ON DELETE CASCADE |
| type | text NOT NULL | CHECK: new_feature, improvement, bug_fix, deprecated |
| title | text NOT NULL | e.g. "AI-Powered Search" |
| description | text DEFAULT '' | Plain text, 1-2 sentences |
| sort_order | integer NOT NULL DEFAULT 0 | Ordering within version |
| created_at | timestamptz DEFAULT now() | |

### RLS Policies

- Authenticated users: SELECT on versions WHERE status = 'published', SELECT on items WHERE version is published
- Admins: full CRUD on both tables

### Migration

- Drop old `changelog_entries` table (no user data to preserve pre-launch)
- Keep `profiles.changelog_last_seen_at` for unread tracking
- Add partial index on `changelog_versions(published_at DESC) WHERE status = 'published'`

## User-Facing Page (`/dashboard/changelog`)

### Header

- Eyebrow: "CHANGELOG" (small, muted, monospace/tracking-widest)
- Title: "What's new" (large heading, ~text-3xl)
- Subtitle: "All the latest updates, improvements, and fixes."
- Subscription row: "Get notified about new updates" + Switch. Controls `notification_preferences.product_updates`. Uses existing `updateNotificationPreferences` server action.

### Filter Bar

- Pill buttons: All, New, Improved, Fixed, Deprecated
- Client-side filtering of the loaded versions/items

### Timeline View

- Vertical line on left (thin border, extends between version blocks)
- Each version block:
  - Timeline dot (accent color for latest, muted for older)
  - Version header: version string (mono font), optional tag badge, date
  - Item cards: type badge (colored bg), title (bold), description (muted)
- Type badge colors:
  - new_feature: green
  - improvement: indigo/blue
  - bug_fix: amber
  - deprecated: red

### Unread Tracking

- `markSeen()` called on mount (same as before)
- Sidebar/mobile nav unread dot driven by `changelog_last_seen_at` vs `published_at`
- Realtime subscription on `changelog_versions` INSERT/UPDATE where status = 'published'

## Admin Page (`/admin/changelog`)

### Table (left, 40%)

- Columns: Version, Status (badge), Date, Items count
- "New Version" button in header
- Click row to open detail panel

### Detail Panel (right, 60%)

#### Header
- Version title or "New Version", close button

#### Meta Fields
- Version (text input)
- Date (date picker)
- Tag (select: None, Latest, Major, Beta, Hotfix)

#### Items Section
- "Changes (N)" header + "Add change" button
- Each item: drag grip, type badge, title, description, delete button (on hover)
- Add change: inline form with type select, title input, description textarea, save/cancel

#### Footer Actions
- Draft: "Save Draft" + "Publish"
- Published: "Unpublish" + "Save"
- Delete (with AlertDialog confirmation)

### Mobile
- Same panel renders in ShadCN Drawer

## Notification Flow

### User Subscription
- `notification_preferences.product_updates` controls subscription
- Default: subscribed (null or true)
- Toggle on changelog page and settings/notifications page are the same preference
- Both use `updateNotificationPreferences` server action

### On Publish
1. `publishChangelogVersion(id)` server action
2. Fetch active profiles WHERE `notification_preferences->'product_updates'` IS NULL OR = true
3. Create notification for each: type "system", title "Version X released", body = item titles summary
4. Flows through existing pipeline: notifications table -> Realtime + push webhook

### Removed
- `send_notification` column/toggle — replaced by user-controlled subscription
- Admin no longer decides notification behavior per entry

## Shared Types

```typescript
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

## Files to Create/Modify

### New Files
- Migration: `supabase/migrations/XXXX_changelog_version_redesign.sql`
- User timeline: `apps/web/src/features/changelog/components/changelog-timeline.tsx`
- Admin version panel: `apps/web/src/features/changelog/components/changelog-version-panel.tsx`
- Admin version table: `apps/web/src/features/changelog/components/changelog-version-table.tsx`

### Modified Files
- `packages/shared/src/types/index.ts` — replace ChangelogEntry with new types
- `apps/web/src/features/changelog/queries.ts` — rewrite for two-table model
- `apps/web/src/features/changelog/actions.ts` — rewrite for version-based CRUD
- `apps/web/src/features/changelog/use-changelog-unread.ts` — update realtime channel
- `apps/web/src/app/(dashboard)/dashboard/changelog/page.tsx` — use new timeline component
- `apps/web/src/app/(dashboard)/admin/changelog/page.tsx` — use new table component
- `apps/web/src/features/settings/components/notification-form.tsx` — ensure product_updates label mentions changelog

### Removed Files
- `apps/web/src/features/changelog/components/changelog-list.tsx`
- `apps/web/src/features/changelog/components/changelog-detail-panel.tsx`
- `apps/web/src/features/changelog/components/changelog-form.tsx`
- `apps/web/src/features/changelog/components/changelog-table.tsx`
- `apps/web/src/app/(dashboard)/admin/changelog/new/page.tsx`
- `apps/web/src/app/(dashboard)/admin/changelog/[id]/page.tsx`
