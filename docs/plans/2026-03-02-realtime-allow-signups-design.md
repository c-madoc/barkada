# Real-time `allow_signups` Toggle on Auth Pages

## Problem

When an admin toggles the `allow_signups` setting, users on the auth page don't see the change until they refresh. The page should react in real-time, swapping between the signup form and waitlist form instantly.

## Approach

Use Supabase Realtime `postgres_changes` subscription on the `app_settings` table filtered to `key=eq.allow_signups`. Both web and mobile auth pages subscribe on mount, update local state on change, and clean up on unmount.

No auth wait is needed — the auth page is for unauthenticated users, and `app_settings` has anon-readable RLS. The anon key (baked into the Supabase client) provides sufficient access.

## Web (`auth-panel.tsx`)

1. Rename prop from `signupsEnabled` to `initialSignupsEnabled` (or similar internal convention)
2. Add `useState` initialized from the server prop
3. Add `useEffect` subscribing to `postgres_changes` UPDATE events on `app_settings` with filter `key=eq.allow_signups`
4. On event, update local state from `payload.new.value`
5. Clean up channel on unmount
6. The existing `showWaitlistForm` derivation and animations react automatically

## Mobile (`sign-up.tsx`)

1. After the initial `useEffect` fetch, set up a Realtime subscription on the same table/filter
2. On UPDATE event, update `signupsEnabled` state
3. Clean up subscription on unmount

## What doesn't change

- Server-side initial fetch in `page.tsx` (good for SSR, prevents flash)
- Server-side `allow_signups` validation in `signUp` action (security)
- Waitlist token and invite token bypass logic
- Mobile initial fetch (still needed for first load)
