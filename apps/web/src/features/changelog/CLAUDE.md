# Changelog Feature

Version-based changelog system. Admins create versioned releases with typed change items. Users see a timeline view with filter pills and can subscribe/unsubscribe from update notifications.

Part of the unified Updates feed (alongside announcements). See also: `apps/web/src/features/announcements/CLAUDE.md`.

## Routes

- **User:** `/dashboard/updates` (formerly `/dashboard/changelog`)
- **Admin:** `/admin/updates` (formerly `/admin/changelog`) -- tabbed UI with Changelog and Announcements tabs

## Renames

These were renamed when the feed was unified with announcements:
- Column: `profiles.changelog_last_seen_at` -> `profiles.updates_last_seen_at`
- Query: `hasUnreadChangelog` -> `hasUnreadUpdates`
- Action: `markChangelogSeen` -> `markUpdatesSeen`

## Files

- `queries.ts` — Server-side query functions (getAllChangelogVersions, getPublishedChangelogVersions, getChangelogVersion, hasUnreadUpdates)
- `actions.ts` — Server actions for version CRUD (create/update/publish/unpublish/delete), item CRUD (create/update/delete/reorder), markUpdatesSeen, and private sendChangelogNotifications helper
- `use-changelog-unread.ts` — Client-side real-time unread tracking hook (singleton store with ref-counting, Supabase Realtime subscription on changelog_versions + announcements)
- `use-changelog.ts` — Client-side real-time changelog data hook (singleton store with ref-counting, Supabase Realtime subscription on changelog_versions + changelog_items, refetches on change)
- `components/changelog-timeline.tsx` — User-facing timeline view with filter pills, inline subscribe/unsubscribe button, version blocks with typed item cards
- `components/changelog-version-table.tsx` — Admin table with 40/60 split panel (desktop) / Drawer (mobile). Lists versions with status, date, item count.
- `components/changelog-version-panel.tsx` — Admin create/edit panel for versions with inline item management (add/delete items, version metadata fields)

## Database

Two tables:
- `changelog_versions` — version metadata (version string, date, tag, status, published_at, author_id)
- `changelog_items` — typed change items per version (type, title, description, sort_order). FK to versions with CASCADE delete.

Item types: `new_feature`, `improvement`, `bug_fix`, `deprecated`

## Unread Tracking

`profiles.updates_last_seen_at` stores when user last viewed the updates feed. Badge shows when any published changelog version or announcement has `published_at > updates_last_seen_at`.

Realtime subscription on `changelog_versions` and `announcements` INSERT + UPDATE. When a published item arrives, sets `hasUnread = true`.

## Realtime

Two realtime hooks:

1. `use-changelog-unread.ts` — Badge/dot indicator. Listens to changelog_versions + announcements INSERT/UPDATE. Shared across sidebar + mobile nav + updates page.
2. `use-changelog.ts` — Full data. Listens to changelog_versions + changelog_items (all events). On any change, refetches published versions via browser Supabase client. Seeded from server-rendered props.

Both follow the singleton store + ref-counting + useSyncExternalStore pattern. Both await auth before subscribing.

## Notification Subscription

User-controlled via `notification_preferences.product_updates` (JSONB on profiles). Inline button appears on:
- Changelog page (right-aligned in header on desktop, stacked below on mobile)
- Settings > Notifications page

When not subscribed: outline "Subscribe to updates" button. When subscribed: "Subscribed" text with unsubscribe link.

Both use the same preference and the same `updateNotificationPreferences` action.

On publish, `sendChangelogNotifications()` fans out to users where `product_updates` is not explicitly `false`. Default is subscribed.

## Categories / Item Types

- `new_feature` — New (green badge)
- `improvement` — Improved (blue badge)
- `bug_fix` — Fixed (amber badge)
- `deprecated` — Deprecated (red badge)

## Styling

The user-facing timeline follows the dashboard polish patterns:
- Filter pills: `rounded-full` pill-shaped ShadCN Buttons
- Item cards: `rounded-xl` with `hover:translate-x-0.5 transition-all` nudge
- Descriptions: `font-light` for lighter visual weight
- Timeline line: gradient fade via `bg-gradient-to-b from-border via-border to-transparent`
- Version block spacing: `pb-14` (56px) for generous breathing room
- Subscription UI: inline text/button, no container card
