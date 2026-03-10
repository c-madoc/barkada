# Admin App Settings — Design

## Overview

Add app-level settings to the admin area, mirroring the user settings sidebar-nav pattern. Settings are stored in a key-value `app_settings` table and organized into three sub-pages.

## Database

### `app_settings` table

| Column | Type | Notes |
|--------|------|-------|
| `key` | `text PRIMARY KEY` | Setting identifier (e.g. `app_name`) |
| `value` | `jsonb NOT NULL` | Flexible — strings, booleans, objects |
| `updated_at` | `timestamptz` | Auto-updated via trigger |
| `updated_by` | `uuid FK profiles` | Which admin last changed it |

RLS: Only admins can read/write. Uses existing `is_admin()` function.

Key-value avoids schema migrations when adding new settings. Defaults defined in application code.

## Pages

### General (`/admin/settings`)

App identity and defaults:
- **App name** — text input, default: "App Template"
- **App tagline** — text input, default: empty
- **Default user role** — select: `user` | `admin`, default: `user`
- **Maintenance mode** — toggle, default: off

### Branding (`/admin/settings/branding`)

Visual customization:
- **Logo URL** — text input, default: empty
- **Primary color** — hex color input, default: empty (uses theme default)
- **Custom footer text** — text input, default: empty

### Features (`/admin/settings/features`)

Operational toggles:
- **Allow new signups** — toggle, default: true
- **Enable email notifications** — toggle, default: true
- **Enable user avatars** — toggle, default: true
- **Require email verification** — toggle, default: true

## Architecture

### Navigation

Replicates user settings pattern:
- Admin settings layout with `AdminSettingsNav` component
- Mobile: `<Select>` dropdown
- Desktop: Vertical link list in left sidebar
- Items: General, Branding, Features

### Data Flow

1. Server component page fetches settings via `getAppSettings(keys[])`
2. Passes current values as props to client form component
3. Client form calls server action `updateAppSettings(formData)`
4. Server action validates admin role, upserts key-value pairs
5. Revalidates `/admin/settings` path

### Server Actions (`src/features/admin/actions.ts`)

- `getAppSettings(keys?: string[])` — fetch all or specific settings
- `updateAppSettings(settings: Record<string, unknown>)` — bulk upsert with admin check

### Defaults

Application code defines defaults for all settings. Missing keys in DB fall back to defaults. This means the app works with an empty `app_settings` table.

## Files

- `supabase/migrations/TIMESTAMP_create_app_settings.sql` — table, RLS, trigger
- `src/app/(dashboard)/admin/settings/layout.tsx` — sub-nav layout
- `src/app/(dashboard)/admin/settings/page.tsx` — General settings page
- `src/app/(dashboard)/admin/settings/branding/page.tsx` — Branding settings page
- `src/app/(dashboard)/admin/settings/features/page.tsx` — Features settings page
- `src/features/admin/components/admin-settings-nav.tsx` — sidebar nav component
- `src/features/admin/components/general-settings-form.tsx` — General form
- `src/features/admin/components/branding-settings-form.tsx` — Branding form
- `src/features/admin/components/feature-settings-form.tsx` — Features form
- `src/features/admin/actions.ts` — extend with settings server actions
