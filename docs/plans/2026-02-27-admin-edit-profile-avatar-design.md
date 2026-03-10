# Admin Edit Profile Modal with Avatar

## Overview

Enhance the admin user management edit dialog to support changing a user's profile picture, first name, and last name. Avatar displayed above name fields, with ability to upload a new avatar or remove the existing one.

## UI Layout

- Avatar centered at top (64px), showing current photo or initials fallback
- "Change avatar" button opens file picker (PNG/JPEG/WebP, 2MB max)
- "Remove" button appears when avatar exists — clears back to initials
- Name fields: `grid grid-cols-1 sm:grid-cols-2 gap-4` (stacked mobile, side-by-side desktop)

## Backend Changes

1. **Extend `updateUserProfile`** — accept FormData, add avatar upload/removal logic (same pattern as settings `updateProfile`)
2. **New migration** — storage RLS policies for admins to manage any user's avatar in `avatars` bucket
3. **Avatar removal** — delete storage files, set `avatar_url` to null

## Activity Logging

- Name change: existing pattern
- Avatar upload: `"Updated avatar"`
- Avatar removal: `"Removed avatar"`

## Files Modified

- `apps/web/src/app/(dashboard)/admin/users/user-table.tsx` — enhanced edit dialog UI
- `apps/web/src/features/admin/actions.ts` — extended `updateUserProfile` with avatar support
- New migration for admin avatar storage policies
