# Changelog Realtime + Subscribe UI Redesign

## Overview

Two changes to the dashboard changelog page (`/dashboard/changelog`):

1. **Realtime subscription** — live updates when changelog data changes in the database
2. **Subscribe UI redesign** — replace the full-width Switch card with an inline button

## 1. Realtime Subscription

### Pattern

Singleton store with ref-counting + `useSyncExternalStore`, matching existing hooks (`useInvites`, `useAdminUsers`, `useNotifications`).

### Hook: `useChangelog`

New file: `apps/web/src/features/changelog/use-changelog.ts`

- Accepts server-rendered `ChangelogVersionWithItems[]` as initial seed
- Subscribes to Supabase Realtime on both `changelog_versions` and `changelog_items` tables (INSERT, UPDATE, DELETE)
- On any change: refetches full published versions list via `getPublishedChangelogVersions()` (avoids complex nested client-side merging)
- Awaits `supabase.auth.getSession()` before subscribing (required pattern)
- Singleton — multiple components share one WebSocket subscription
- Returns `{ versions, loading }`

### Why refetch instead of patch

Changelog items are nested inside versions. Patching individual items client-side would require matching items to versions, handling reorders, and dealing with deletes. A full refetch of published versions (small dataset, infrequent changes) is simpler and reliable.

## 2. Subscribe UI Redesign

### Current

Full-width bordered card with Bell icon, label, description, and Switch toggle.

### New

Lightweight inline element, right-aligned with the page header on desktop.

**Not subscribed:**
```
What's New                          [🔔 Subscribe to updates]
All the latest updates...
```
- Primary-styled button with Bell icon

**Subscribed:**
```
What's New                          ✓ Subscribed · Unsubscribe
All the latest updates...
```
- "Subscribed" text with check icon in `text-muted-foreground`
- "Unsubscribe" as a subtle ghost/link button

**Mobile:** Stacks below the header text (no horizontal space for side-by-side).

### Layout change

Header becomes a flex row with `justify-between` on `md:` breakpoint:
- Left: changelog label, h1, subtitle
- Right: subscription UI (vertically centered)

On mobile, the subscription UI renders below the subtitle.

## Data Flow

No changes to the underlying preference mechanism. Still uses `updateNotificationPreferences` server action writing to `profiles.notification_preferences.product_updates`.

## Files Changed

| File | Change |
|------|--------|
| `features/changelog/use-changelog.ts` | New — singleton realtime hook |
| `features/changelog/components/changelog-timeline.tsx` | Use `useChangelog` hook, redesign subscription UI layout |
| `features/changelog/queries.ts` | Add client-callable version of `getPublishedChangelogVersions` |
| `features/changelog/CLAUDE.md` | Document new hook and UI pattern |
