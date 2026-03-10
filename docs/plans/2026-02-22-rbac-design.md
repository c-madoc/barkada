# RBAC Design

## Overview

Add role-based access control with an `admin` role. Admins get an additional collapsible section in the sidebar with admin-only pages. Non-admins see a standard user experience. Admins can toggle "View as User" to preview what regular users see.

## Data Model

Simple `role` column on the existing `profiles` table.

- `role text default 'user'` — values: `'admin'`, `'user'`
- First user to sign up automatically gets `'admin'`
- Subsequent users default to `'user'`
- Admins can change other users' roles via the User Management page

**Why not a junction table?** Only two roles exist. A column is simpler, faster (no joins), and easy to migrate from later if multi-role support is ever needed.

## Database Changes

### Migration: Add role column

```sql
ALTER TABLE public.profiles ADD COLUMN role text DEFAULT 'user' NOT NULL;
```

### Migration: Modify signup trigger

Update the `handle_new_user` trigger function to assign `'admin'` when `profiles` is empty (first user), otherwise `'user'`.

### RLS Policies

- Admins can SELECT all profiles (for user management)
- Admins can UPDATE role on other profiles (for role assignment)
- Existing self-read/self-update policies remain unchanged

## Authorization Layer

**`src/features/auth/roles.ts`** — shared helpers:

- `getUserRole()` — fetches current user's role from profiles (server-side)
- `requireAdmin()` — checks role, redirects to `/dashboard` if not admin
- `isAdmin(role: string)` — simple boolean check

Used in admin layouts and server actions. No proxy.ts changes needed.

## Routes

| Route | Purpose |
|-------|---------|
| `/admin/users` | List users, view roles, assign/revoke admin |
| `/admin/settings` | App-level settings (placeholder initially) |

### Admin Layout (`src/app/(dashboard)/admin/layout.tsx`)

- Server component that calls `requireAdmin()`
- Redirects non-admins to `/dashboard`
- Wraps all `/admin/*` pages

## Sidebar Changes

### Admin Section (bottom of nav, above footer)

- Collapsible dropdown labeled "Admin" with Shield icon
- Only rendered when `user.role === 'admin'` AND not in "View as User" mode
- Contains nav items: Users, Settings

### "View as" Toggle

- Located inside the admin dropdown section
- Toggle switch: "Admin view" / "User view"
- State stored in a cookie (`view-as-role`) — per-session, not persisted to DB
- When "User view" is active:
  - Admin section hides from sidebar
  - Admin routes redirect to `/dashboard`
  - A small "Return to Admin" button remains visible at the bottom of nav
- Server actions always check real role (not the view-as state) — prevents actual access loss
- Only visible to admins

## Nav Config Changes

**`src/lib/nav.ts`** — extend with:

```typescript
export const adminNavItems: NavItem[] = [
  { title: "Users", href: "/admin/users", icon: Users },
  { title: "Settings", href: "/admin/settings", icon: Settings },
];
```

Sidebar conditionally renders admin section based on role + view-as state.

## Security Model

1. **Database (RLS):** Role column + policies enforce data access
2. **Server (layout):** Admin layout checks role, redirects unauthorized
3. **UI (sidebar):** Admin nav items hidden from non-admins
4. **Defense in depth:** All three layers must pass — UI hiding alone is not sufficient

## Access Denied Behavior

- Non-admin users never see admin nav items
- Direct navigation to `/admin/*` redirects to `/dashboard`
- No 403 page — routes silently don't exist for non-admins
