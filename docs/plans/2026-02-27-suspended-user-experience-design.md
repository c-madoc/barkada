# Suspended User Experience — Design

**Date:** 2026-02-27

## Problem

When an admin suspends a user, the user receives a notification but can still sign in, navigate, and use the app normally. There is no client-side enforcement of the suspension.

## Solution

Force suspended users onto a dedicated "Account Suspended" screen with no ability to navigate. The sidebar (web) / tab bar (mobile) remains visible but all routes are blocked. Real-time enforcement means suspension/unsuspension takes effect instantly.

## Requirements

- Both web and mobile
- Sidebar/nav still visible but all routes blocked
- Show suspension reason if admin provided one
- Sign out button available
- Real-time: suspension appears instantly, unsuspension restores access instantly

## Web Implementation

### 1. Proxy Gate (`proxy.ts`)

Primary enforcement on every server request. After getting the user, fetch `status` from profiles (combine with existing email verification profile fetch). If suspended → redirect to `/dashboard/suspended`. If on `/dashboard/suspended` and not suspended → redirect to `/dashboard`.

### 2. Suspended Page (`(dashboard)/suspended/page.tsx`)

Server component inside the dashboard layout. Sidebar stays visible. Content:
- Shield/ban icon
- "Account Suspended" heading
- Explanation text
- Suspension reason (if provided) in a muted callout
- Sign out button
- "Contact an administrator" note

### 3. Real-Time Guard (`SuspensionGuard` client component)

Placed in the dashboard layout. Subscribes to the current user's profile status via Supabase Realtime:
- Status changes to `suspended` → `router.replace('/dashboard/suspended')`
- Status changes to `active` (while on suspended page) → `router.replace('/dashboard')`

The proxy handles page loads/refreshes; the realtime listener handles instant in-session enforcement.

## Mobile Implementation

### 1. Profile Type Update

Add `status` and `suspended_reason` to the `Profile` type in `auth-provider.tsx`. Include in `fetchProfile()` select and in the realtime subscription payload mapping.

### 2. Suspended Overlay (`app/(app)/_layout.tsx`)

When `profile.status === 'suspended'`, render a full-screen absolute overlay on top of `<Slot />`. The Slot keeps rendering underneath (Expo Router requirement — never conditionally swap navigators). Content matches web: icon, heading, reason, sign out button.

### 3. Real-Time Enforcement

Already handled — the auth provider's realtime subscription updates `profile.status` immediately when an admin suspends/unsuspends. The overlay appears/disappears instantly.

## Enforcement Flow

```
Admin suspends user
  → profiles.status = 'suspended' in DB
  → Supabase Realtime fires postgres_changes event
  → Web: SuspensionGuard receives event → router.replace('/dashboard/suspended')
  → Mobile: AuthProvider receives event → profile.status updates → overlay appears
  → Any subsequent web page load: proxy catches status → redirects to /suspended
```

```
Admin unsuspends user
  → profiles.status = 'active' in DB
  → Supabase Realtime fires event
  → Web: SuspensionGuard receives event → router.replace('/dashboard')
  → Mobile: profile.status updates → overlay disappears
```
