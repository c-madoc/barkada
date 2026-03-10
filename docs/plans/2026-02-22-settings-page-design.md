# Settings Page Design

## Overview

Settings page for managing account profile, password, appearance, and notification preferences. Lives under the dashboard route group at `/settings` with URL-based sub-routing and a vertical nav sidebar.

## Routing & Layout

- Shared `settings/layout.tsx` with vertical nav on left (~200px), content area on right
- `/settings` — Profile section (default, no redirect)
- `/settings/password` — Password change
- `/settings/appearance` — Theme picker
- `/settings/notifications` — Email notification toggles
- Mobile: nav stacks above content
- Active nav item highlighted based on current pathname (client component for `usePathname`)

## Sections

### Profile (`/settings`)

- **Avatar:** Circular preview with "Change avatar" button. File picker accepts image/png, image/jpeg, image/webp. Client-side preview before save. Uploaded to Supabase Storage `avatars` bucket. Old file deleted on replacement.
- **First name / Last name:** Text inputs, pre-filled from `profiles` table.
- **Email:** Read-only display from `auth.users`. No inline change.
- **Save behavior:** Single "Save changes" button, disabled until form is dirty. Loading state while saving. Success/error toasts via Sonner.

### Password (`/settings/password`)

- **Fields:** New password + confirm password. No current password (Supabase `updateUser` works for authenticated users).
- **Validation:** Min 8 characters, passwords must match, server-side validation from Supabase.
- **Flow:** Server action calls `supabase.auth.updateUser({ password })`. Success toast + form clears. Errors below form.

### Appearance (`/settings/appearance`)

- **Theme picker:** Three visual cards (Light, Dark, System) with mini previews of each theme.
- **Behavior:** Applies immediately via `next-themes`. No save button. Client-side only (localStorage).

### Notifications (`/settings/notifications`)

- **Toggles:** Product updates, Marketing, Security alerts (always on, disabled toggle).
- **Save behavior:** Auto-save on toggle with brief toast confirmation.
- **Storage:** JSONB column `notification_preferences` on `profiles` table.
- **Default:** `{"product_updates": true, "marketing": true, "security_alerts": true}`

## New Infrastructure

### Supabase Storage

- Bucket: `avatars` (public)
- Allowed types: image/png, image/jpeg, image/webp
- Max file size: ~2MB
- Path convention: `{user_id}/avatar.{ext}`
- RLS: Users can only upload/delete their own files

### Database Migration

```sql
ALTER TABLE profiles
ADD COLUMN notification_preferences JSONB
DEFAULT '{"product_updates": true, "marketing": true, "security_alerts": true}';
```

### Feature Directory

```
src/features/settings/
├── actions.ts              # Server actions: updateProfile, updatePassword, updateNotificationPreferences
└── components/
    ├── settings-nav.tsx    # Vertical nav (client component)
    ├── profile-form.tsx    # Profile form with avatar upload
    ├── password-form.tsx   # Password change form
    ├── appearance-form.tsx # Theme picker cards
    └── notification-form.tsx # Notification toggles
```

### Route Pages

```
src/app/(dashboard)/settings/
├── layout.tsx              # Settings layout with nav + content grid
├── page.tsx                # Renders ProfileForm
├── password/page.tsx       # Renders PasswordForm
├── appearance/page.tsx     # Renders AppearanceForm
└── notifications/page.tsx  # Renders NotificationForm
```

## Design Decisions

- **JSONB over separate table** for notification prefs — only a few toggles, no need for normalization overhead.
- **No current password field** — Supabase handles this for authenticated sessions.
- **No email change** — requires verification flow, out of scope for initial build.
- **Theme has no save button** — `next-themes` handles persistence in localStorage, instant feedback is better UX.
- **Avatar path uses user_id** — ensures uniqueness, simplifies cleanup.
