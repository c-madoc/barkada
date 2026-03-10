# Realtime Admin User Table

**Date:** 2026-02-28
**Status:** Approved

## Problem

The admin user management table (`/admin/users`) is entirely server-rendered. When a user's profile changes (name, avatar, role, status), the table doesn't reflect it until the admin navigates away and back. We want the table to update in real-time.

## Design

### Approach: Patch Rows In-Place

Create a `useAdminUsers` hook using the singleton store + `useSyncExternalStore` pattern (matching `use-notifications.ts`, `use-invites.ts`, `use-profile.ts`). The hook subscribes to `profiles` table UPDATE events and patches rows currently visible in the table.

### Data Flow

```
Server component (page.tsx)
  └─ Fetches users via admin_get_users() RPC
  └─ Passes initial data to UserTable

UserTable (client component)
  └─ Calls useAdminUsers(initialUsers)
  └─ Hook seeds store with server data on mount/navigation
  └─ Subscribes to profiles table UPDATE via Realtime
  └─ On UPDATE event:
       1. Check: is this a last_seen/updated_at-only change? → skip
       2. Check: is this user ID in our current page? → skip if not
       3. Patch the matching row with changed fields
  └─ React re-renders only the affected row
```

### Key Decisions

1. **Singleton store pattern** — Matches existing codebase conventions
2. **Seed on navigation** — When pagination/sort/filter changes, server re-fetches and passes new `initialUsers`. Hook re-seeds the store.
3. **Filter out `last_seen`-only events** — Skip events where only `last_seen` and/or `updated_at` changed. Scales to thousands of users.
4. **Defensive field-checking** — Only patch fields present in the Realtime payload (guards against partial updates).
5. **No new migrations needed** — `profiles` already in Realtime publication with `REPLICA IDENTITY FULL`.

### What Updates Live

| Field | Updates via Realtime? |
|-------|----------------------|
| `first_name` | Yes |
| `last_name` | Yes |
| `avatar_url` | Yes |
| `role` | Yes |
| `status` | Yes |
| `suspended_reason` | Yes |
| `last_seen` | No (filtered out) |
| `updated_at` | No (filtered out) |
| `email` | No (from `auth.users`, not `profiles`) |

### Files to Create/Modify

- **New:** `apps/web/src/app/(dashboard)/admin/users/use-admin-users.ts`
- **Modify:** `apps/web/src/app/(dashboard)/admin/users/user-table.tsx`

### Detail Panel

`user-detail-panel.tsx` already has its own Realtime subscriptions. No changes needed.
