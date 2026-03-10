# Admin Dashboard — Design

## Overview

New admin-only dashboard page at `/admin/dashboard` providing at-a-glance stats on users and app settings status. Sits at the top of the admin nav section.

## Route & Navigation

- **Route:** `/admin/dashboard`
- **Sidebar:** "Dashboard" item at the top of the admin nav (above Users and Settings)
- **Icon:** `LayoutDashboard` from lucide-react

## Page Sections

### 1. Stats Cards

Responsive grid (1 col mobile, 2 col sm, 4 col md+):

| Card | Data | Query |
|------|------|-------|
| Total Users | Count of all profiles | `profiles` count |
| New Users (7d) | Signups in last 7 days | `profiles` where `created_at` > now - 7d |
| New Users (30d) | Signups in last 30 days | `profiles` where `created_at` > now - 30d |
| New Users (90d) | Signups in last 90 days | `profiles` where `created_at` > now - 90d |

Each card: large number + descriptive label. No charts.

### 2. App Status

Card with status badges for key app settings:

| Setting | Display |
|---------|---------|
| Maintenance Mode | on/off badge |
| Signups Enabled | on/off badge |
| Email Verification Required | on/off badge |
| Notifications Enabled | on/off badge |

Includes a link to `/admin/settings` for editing.

## Data Fetching

- Async server component (matches existing patterns)
- Access control via `/admin/layout.tsx` (`requireAdmin()`)
- Direct Supabase queries for profile counts
- Reuses `getAppSettings()` for settings status

## No Database Changes

All data from existing `profiles` and `app_settings` tables.
