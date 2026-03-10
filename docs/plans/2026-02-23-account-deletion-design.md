# Account Deletion — Design

**Date:** 2026-02-23
**Status:** Approved

---

## Summary

Add a new Account settings page (`/settings/account`) with self-service account deletion. Include "Coming soon" placeholders for email address change and session management.

## Page Structure

New page at `/settings/account` with three sections:

1. **Email Address** — "Coming soon" card showing current email, disabled controls
2. **Session Management** — "Coming soon" card with placeholder
3. **Danger Zone** — Red-bordered card with account deletion

## Deletion Flow

1. User clicks "Delete Account" button (destructive variant)
2. Confirmation dialog opens with:
   - Warning text explaining consequences (permanent data deletion, irreversible)
   - Input field requiring user to type `delete my account` to enable confirm button
3. On confirm, server action:
   - Verifies authentication
   - Checks if user is sole admin — blocks with error if so
   - Calls Supabase Admin API (service role client) to delete the auth user
   - Existing `ON DELETE CASCADE` on `profiles.id` handles profile cleanup
   - Signs out and redirects to home page

## Sole Admin Guard

Query `profiles` table for count of `role = 'admin'`. If user is an admin and count is 1, block deletion with an explanatory message.

## Technical Details

- **Service role client** — regular anon client can't delete auth users. Create a service role Supabase client for this action only.
- **Navigation** — Add "Account" with `UserCog` icon to `SettingsNav`, placed after Notifications.
- **Patterns** — Card-based layout, `useActionState`, toast notifications, same mobile header pattern as other settings pages.

## What Gets Deleted

- Auth user (Supabase `auth.users`) — deleted via Admin API
- Profile row (`profiles`) — cascade delete via FK
- Storage avatars — orphaned but harmless (cleanup can be added later)

## Out of Scope

- Email address change (placeholder only)
- Session management (placeholder only)
- Avatar cleanup on deletion
- Admin-initiated user deletion (separate feature)
