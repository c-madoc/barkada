# Admin User Management — Design

## Overview

Improve the admin users page with search, filters, sorting, pagination, a user detail slide-over panel, and expanded admin actions (suspend, delete, password reset, edit profile).

## Architecture

**Approach:** Server components with URL-based state. Search, filters, sorting, and pagination stored as URL search params (`?q=`, `?role=`, `?status=`, `?sort=`, `?page=`, `?per_page=`). Client components only for interactive bits (debounced search input, filter dropdowns).

**Why:** Shareable/bookmarkable URLs, browser back/forward works naturally, server-rendered for performance, scales to 1,000+ users with server-side queries.

## Database Changes

### New columns on `profiles`

| Column | Type | Default | Notes |
|--------|------|---------|-------|
| `status` | `text` | `'active'` | Values: `'active'`, `'suspended'` |
| `last_seen` | `timestamptz` | `null` | Updated on authenticated requests |

"Inactive" is computed: `last_seen` older than 30 days = inactive. Only `suspended` is an explicit stored state.

### Postgres function: `admin_get_users`

Server-side function that joins `profiles` with `auth.users` (for email, auth metadata), applies search/filters, and returns paginated results. Runs with admin privileges, respects RLS.

### `last_seen` tracking

Updated in `proxy.ts` on authenticated requests, throttled to once per 5 minutes to avoid excessive writes.

## User List Table

### Columns

| Column | Details |
|--------|---------|
| User | Avatar + full name + email below name |
| Role | Badge (admin/user) |
| Status | Green "Active", amber "Inactive", red "Suspended" |
| Last seen | Relative time ("2 hours ago") |
| Joined | Date |
| Actions | Three-dot menu: View, Edit, Suspend, Reset password, Delete |

### Search

Debounced text input (300ms) searching across name and email. Updates `?q=` URL param.

### Filters

- **Role:** Dropdown — All / Admin / User
- **Status:** Dropdown — All / Active / Inactive / Suspended
- **Joined:** Presets — All time / Last 7 days / Last 30 days / Last 90 days / Custom range

### Sorting

Clickable column headers. URL params: `?sort=name|role|status|last_seen|created_at` and `?order=asc|desc`.

### Pagination

Bottom of table. Page size selector (10/25/50), prev/next buttons, "Showing X-Y of Z users". URL params: `?page=` and `?per_page=`.

## User Detail Slide-over Panel

Opens on row click or "View" action. ~480px wide on desktop, full-screen on mobile. Slides in from the right.

### Header

Large avatar (64px) + full name + email. Status badge + role badge. Close button top-right.

### Quick actions bar

Edit profile, Suspend/Unsuspend, Reset password, Delete (destructive).

### Info sections

**Account Info:**
- User ID (copyable)
- Join date, last seen (relative time)
- Email verified status

**Auth Details:**
- Auth provider
- Last sign-in date
- Sign-in count

**Activity Log:**
- Timeline from `auth.audit_log_entries`
- Events: sign-ins, password changes, email changes, role changes
- Last 20 entries with "Load more"

### Action confirmations

- **Suspend:** Confirmation dialog with optional reason textarea
- **Delete:** Danger dialog requiring typing user's name
- **Password reset:** Simple confirm dialog
- **Edit:** Inline form in the panel (name, role)

## Server Actions

| Action | Purpose |
|--------|---------|
| `getUsers(params)` | Paginated, filtered, sorted query joining profiles + auth.users |
| `getUser(userId)` | Full user detail for slide-over with auth metadata |
| `getUserActivity(userId)` | Audit log entries for a user |
| `suspendUser(userId, reason?)` | Sets `status = 'suspended'` |
| `unsuspendUser(userId)` | Sets `status = 'active'` |
| `deleteUser(userId)` | Deletes via Supabase Admin API (cascades) |
| `resetUserPassword(userId)` | Sends password reset email via Admin API |
| `updateUserProfile(userId, data)` | Admin edits name/role |
| `updateLastSeen()` | Called from proxy.ts, throttled to 5min |

## File Structure

```
src/app/(dashboard)/admin/users/
  page.tsx                    — Server component, reads URL params, queries data
  user-table.tsx              — Table display component
  user-search.tsx             — Client: debounced search input
  user-filters.tsx            — Client: role/status/date filter dropdowns
  user-table-pagination.tsx   — Client: pagination controls
  user-detail-panel.tsx       — Client: slide-over panel
  user-actions-menu.tsx       — Client: three-dot actions dropdown
  role-select.tsx             — Existing: inline role selector (keep)

src/features/admin/
  actions.ts                  — Updated with new server actions
  queries.ts                  — Updated with new query functions
  types.ts                    — New types for filters, pagination, user detail

supabase/migrations/
  <timestamp>_add_user_status_and_last_seen.sql
  <timestamp>_create_admin_get_users_function.sql
```
