# Onboarding Flow Design

> Minimal checkpoint onboarding — a dismissible modal/sheet with a checklist shown on first login. Users complete items at their own pace.

## Goals

- Give new users a clear starting point after sign-up
- Surface 2 quick-win actions: email verification (already done) and avatar upload
- Keep it lightweight — no wizard, no blocking flow, fully dismissible
- Cross-platform: web (ShadCN Dialog) + mobile (bottom sheet)
- Admin-configurable: global toggle to enable/disable

## Non-Goals

- Multi-step wizard or guided tour
- New profile fields (bio, location, etc.)
- Per-step completion tracking (steps are computed from existing data)
- Welcome email (verification email is the first touchpoint)

---

## Data Model

### Migration: Add `onboarding_completed_at` to profiles

```sql
ALTER TABLE profiles
ADD COLUMN onboarding_completed_at timestamptz;
```

- `NULL` → show onboarding modal
- Non-NULL → user dismissed, never show again

### App Setting

Add `enable_onboarding` to `app_settings` defaults:

| Key | Default | Purpose |
|-----|---------|---------|
| `enable_onboarding` | `true` | Global toggle for onboarding flow |

### Checklist Items (Computed, Not Stored)

| Item | Check Condition | Action |
|------|----------------|--------|
| Verify your email | `auth.users.email_confirmed_at IS NOT NULL` | Always checked (gate enforces this) |
| Upload a profile photo | `profiles.avatar_url IS NOT NULL` | Links to settings/edit-profile |

Items are derived from existing data at render time. No separate completion tracking.

---

## Web Implementation

### Component: `OnboardingDialog`

**Location:** `apps/web/src/features/onboarding/onboarding-dialog.tsx`

**Trigger:** Rendered on the dashboard page. Opens automatically if:
- `profile.onboarding_completed_at === null`
- `app_settings.enable_onboarding === true`

**Content:**
- Heading: "Welcome to {APP_NAME}!"
- Subtext: "Here are a few things to get you started."
- Checklist (2 items) with green check / gray circle icons
- Progress: "1/2 complete" or "2/2 complete"
- Dismiss button: "Got it"

**Behavior:**
- Clicking "Upload a profile photo" navigates to `/dashboard/settings/account`, dialog closes
- Clicking "Got it" calls `dismissOnboarding()` server action
- If user navigates away without dismissing, modal shows again on next dashboard visit

### Server Actions

**Location:** `apps/web/src/features/onboarding/actions.ts`

- `dismissOnboarding()` — sets `onboarding_completed_at = now()`, logs to activity_log
- `getOnboardingStatus()` — returns `{ dismissed: boolean, items: { emailVerified: boolean, avatarUploaded: boolean } }`

### Feature Directory

```
apps/web/src/features/onboarding/
├── onboarding-dialog.tsx
├── actions.ts
└── CLAUDE.md
```

---

## Mobile Implementation

### Component: `OnboardingSheet`

**Location:** `apps/mobile/components/onboarding-sheet.tsx`

**Trigger:** Rendered on the Home tab. Shows automatically if:
- `profile.onboarding_completed_at === null`
- `enable_onboarding` setting is true

**Content:** Same structure as web — welcome heading, checklist, progress, dismiss button.

**Behavior:**
- "Upload a profile photo" navigates to `edit-profile` screen
- "Got it" calls Supabase update on profiles table directly
- Bottom sheet pattern consistent with existing admin user detail sheet

---

## Notifications & Activity Logging

### Welcome Notification (on signup)

When a new user is created, send a system notification:
- Type: `system`
- Title: "Welcome to {APP_NAME}!"
- Body: "Complete your profile to get started."
- Action URL: `/dashboard`

Delivered via existing `notify_user()` RPC, triggered in the `on_auth_user_created` flow.

### Activity Log (on dismiss)

When user dismisses onboarding:
- Category: `onboarding`
- Action: `dismissed`
- Description: "User dismissed onboarding checklist"

### Admin Visibility

- `onboarding_completed_at` is on the profiles table, visible in existing admin user detail views
- No special admin UI needed

---

## Admin Configuration

The `enable_onboarding` setting in `app_settings`:
- Added to `settings-defaults.ts` in the Features section
- Togglable from `/admin/settings` Features tab
- When disabled, onboarding modal never shows regardless of `onboarding_completed_at`

---

## Summary

| Aspect | Decision |
|--------|----------|
| Approach | Minimal checkpoint (dismissible modal with checklist) |
| State tracking | Single `onboarding_completed_at` column on profiles |
| Checklist items | Email verified + avatar uploaded (computed from existing data) |
| Web UX | ShadCN Dialog on dashboard page |
| Mobile UX | Bottom sheet on Home tab |
| Admin control | `enable_onboarding` toggle in app_settings |
| Notifications | Welcome notification on signup |
| Activity logging | Log dismiss action |
| New profile fields | None |
| Welcome email | None (verification email suffices) |
