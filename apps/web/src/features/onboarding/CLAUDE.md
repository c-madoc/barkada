# Onboarding Feature

## Overview

Dismissible onboarding checklist shown as a modal dialog on the user's first dashboard visit.

## Architecture

- **State:** `profiles.onboarding_completed_at` — NULL = show, non-NULL = dismissed
- **Admin toggle:** `enable_onboarding` in `app_settings` (default true)
- **Checklist items:** Computed from existing data (email_confirmed_at, avatar_url), not stored separately
- **Welcome notification:** Database trigger `on_profile_created_welcome_notification` sends system notification on signup

## Files

- `actions.ts` — Server actions: `getOnboardingStatus()`, `dismissOnboarding()`
- `onboarding-dialog.tsx` — ShadCN Dialog component rendered on dashboard page

## Patterns

- Dialog opens automatically when `show` is true (controlled via `open` state initialized to `true`)
- Dismiss calls server action which sets `onboarding_completed_at` and logs to activity_log
- Checklist items link to relevant settings pages (e.g., avatar upload)

## Mobile Counterpart

- `apps/mobile/components/onboarding-sheet.tsx` — Bottom sheet on Home tab
- Uses `@gorhom/bottom-sheet` with same logic (check `profile.onboarding_completed_at`)
