# Real-Time Admin Access Enforcement

**Date:** 2026-02-27
**Status:** Approved

## Problem

When a user's role is changed from `admin` to `user`, both web and mobile apps update their local state via Supabase Realtime but don't navigate the user away from admin pages they're currently viewing. A demoted user can continue viewing (but not acting on, due to RLS) admin screens until they manually navigate away.

## Solution

Add a `useAdminGuard()` hook on each platform that watches the real-time role state and silently redirects to the main page when role changes from admin to non-admin. No toast or modal — the existing "Role Updated" notification provides context.

### Web App

- **Hook:** `apps/web/src/hooks/use-admin-guard.ts`
- **Watches:** `useProfile()` role state (already real-time via Realtime subscription)
- **Redirects to:** `/dashboard` using `router.replace()`
- **Used in:** Admin layout client wrapper (`apps/web/src/app/(dashboard)/admin/layout.tsx`)
- **Guard logic:** Only triggers when role transitions from `"admin"` to `"user"` (not on initial mount when role isn't loaded yet)

### Mobile App

- **Hook:** `apps/mobile/hooks/use-admin-guard.ts`
- **Watches:** `useAuth()` profile role (already real-time via AuthProvider subscription)
- **Redirects to:** You tab index using `router.replace("/(app)/(tabs)/you")`
- **Used in:** Each admin screen (admin-dashboard, admin-users, admin-settings) since there's no shared admin layout wrapping all three
- **Guard logic:** Same — only triggers on role transition, not initial mount

### Key Design Decisions

- **No new Realtime subscriptions** — both apps already subscribe to profile changes
- **`replace()` not `push()`** — removes admin page from navigation history
- **Silent redirect** — existing "Role Updated" notification covers the explanation
- **Ref-based previous role tracking** — prevents false triggers on initial render when role loads from null/undefined to actual value
