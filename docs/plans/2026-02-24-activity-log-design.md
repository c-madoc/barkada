# Activity Log System — Design

**Date:** 2026-02-24
**Status:** Approved

## Overview

Extensible activity logging system that captures auth events, admin actions, user profile changes, and settings modifications in a unified timeline. Displayed in the admin user detail panel.

## Architecture: Postgres Trigger + Helper Function

- Single `activity_log` table in public schema
- Postgres trigger on `auth.audit_log_entries` auto-copies auth events
- `log_activity()` Postgres function for custom events called from server actions
- TypeScript wrapper in `src/features/activity/` for ergonomic usage

## Schema

```sql
create table public.activity_log (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users(id) on delete cascade,
  actor_id     uuid references auth.users(id) on delete set null,
  category     text not null,        -- 'auth', 'admin', 'profile', 'settings', 'app'
  action       text not null,        -- 'login', 'role_changed', 'avatar_updated'
  description  text,                 -- 'Signed in', 'Role changed from user to admin'
  target_type  text,                 -- 'user', 'setting', 'profile', null for auth
  metadata     jsonb default '{}',
  ip_address   inet,
  created_at   timestamptz not null default now()
);
```

### Columns

- `user_id` — the user this event is about (whose timeline it appears on)
- `actor_id` — who performed the action (same as user_id for self-service, different for admin, null for system)
- `category` — broad grouping: `auth`, `admin`, `profile`, `settings`, `app`
- `action` — specific event type within category
- `description` — human-readable label stored at write time
- `target_type` — entity type affected: `user`, `setting`, `profile`, null for auth
- `metadata` — JSONB for before/after values, context

### Indexes

- `(user_id, created_at DESC)` — user timeline queries
- `(category, created_at DESC)` — category filtering
- `(actor_id, created_at DESC)` — admin audit queries

### RLS

- Admin-only read access
- Insert via `log_activity()` function (SECURITY DEFINER)

## Auth Event Trigger

Trigger on `auth.audit_log_entries` AFTER INSERT:

| Supabase action | Description |
|-----------------|-------------|
| login | Signed in |
| logout | Signed out |
| user_signedup | Account created |
| token_refreshed | Session refreshed |
| user_updated | Account updated |
| password_recovery | Password reset requested |

Maps to `category='auth'`, `target_type=NULL`.

## `log_activity()` Helper

```sql
log_activity(
  p_user_id     uuid,
  p_actor_id    uuid,
  p_category    text,
  p_action      text,
  p_description text,
  p_target_type text,
  p_metadata    jsonb,
  p_ip_address  inet
)
```

Called from server actions via Supabase RPC.

## Events to Log

| Category | Action | Description | Target Type | Source |
|----------|--------|-------------|-------------|--------|
| auth | login | Signed in | null | Trigger |
| auth | logout | Signed out | null | Trigger |
| auth | user_signedup | Account created | null | Trigger |
| auth | token_refreshed | Session refreshed | null | Trigger |
| auth | user_updated | Account updated | null | Trigger |
| auth | password_recovery | Password reset requested | null | Trigger |
| admin | suspended | User suspended | user | suspendUser() |
| admin | unsuspended | User unsuspended | user | unsuspendUser() |
| admin | role_changed | Role changed from X to Y | user | updateUserRole() |
| admin | deleted | User deleted | user | deleteUser() |
| admin | password_reset | Password reset sent by admin | user | resetUserPassword() |
| admin | profile_edited | Profile edited by admin | user | updateUserProfile() |
| profile | name_changed | Name updated | profile | Profile form |
| profile | avatar_changed | Avatar updated | profile | Avatar upload |
| profile | email_changed | Email change requested | profile | Account form |
| settings | setting_updated | Setting "X" updated | setting | updateAppSettings() |

## Updated Query

Rewrite `admin_get_user_activity` RPC to query `activity_log` table. Returns: id, user_id, actor_id, category, action, description, target_type, metadata, ip_address, created_at. Supports pagination via limit/offset. Joins profiles for actor display name.

## UI Changes

Enhance existing activity section in user-detail-panel.tsx:

- Icon per category: lock (auth), shield (admin), user (profile), gear (settings)
- Description text from the `description` column
- Actor name shown when actor differs from user (e.g. "by Admin Name")
- Relative timestamps
- Existing "Load more" pagination continues to work

## Feature Structure

```
src/features/activity/
  helpers.ts    — logActivity() TypeScript wrapper
  types.ts      — ActivityLogEntry interface
```

## Extensibility

New categories added by:
1. Define new category/action constants
2. Call `logActivity()` from the relevant server action
3. Add icon mapping in the UI component

No schema changes needed for new event types.
