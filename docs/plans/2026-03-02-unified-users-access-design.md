# Unified "Users & Access" Admin Page — Design

**Date:** 2026-03-02

## Problem

The admin sidebar has too many top-level items. Users, Invites, and Waitlist are all "people management" concerns that belong under one roof.

## Design

### Page header

- Title: **"Users & Access"**
- Subtitle: "Manage users, invitations, and waitlist."

### Segmented control

Sits below the header, above the filters. Three segments:

- **Users** (default) — with count badge, e.g. `Users (12)`
- **Invites** — with count badge, e.g. `Invites (3)`
- **Waitlist** — with count badge, e.g. `Waitlist (5)`

Switching the segment swaps out everything below it: filters, table, and detail panel. The URL updates via query param (`/admin/users?view=invites`) so direct links and browser back work.

### Per-view behavior

| View | Filters | Table columns | Detail panel (40/60) |
|------|---------|---------------|---------------------|
| **Users** | Search, role, status, time | Same as current | Same as current |
| **Invites** | Search, status filter (pending/accepted/expired/revoked) | Email, Invited by, Status, Sent date, Actions | New panel: recipient info, invite details, status timeline, revoke action |
| **Waitlist** | Search, status filter (all/pending/approved/rejected) | Same as current | Same as current |

All three views use the same 40/60 split pattern: table on left (full width when nothing selected, 40% when panel open), detail panel on right (60%).

### What moves / gets removed

- **Admin invite form** — removed (admins use the regular user invite flow)
- **Invite settings** (enabled toggle, limits, expiry) — moved to Admin Settings > Features
- **Sidebar nav** — "Invites" and "Waitlist" items removed; single "Users" entry remains

### Mobile behavior

- Segmented control stays visible at top
- Detail panels open in bottom drawers (same as today)

### URL structure

- `/admin/users` — Users view (default)
- `/admin/users?view=invites` — Invites view
- `/admin/users?view=waitlist` — Waitlist view

Old routes (`/admin/invites`, `/admin/waitlist`) should redirect to the new query-param URLs.
