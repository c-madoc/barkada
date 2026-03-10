# Settings Page Reorganization Design

**Date:** 2026-03-02

## Overview

Simplify the settings section by consolidating 7 pages into 5. Merge password, email, and sessions into a unified Security page. Move the Danger Zone to the Profile page. Remove the standalone Password and Account pages.

## Current → New Structure

**Before (7 pages):**
Profile | Password | Security | Appearance | Notifications | Invites | Account

**After (5 pages):**
Profile | Security | Appearance | Notifications | Invites

## Page Changes

### Profile (`/settings`) — add Danger Zone

Existing sections (unchanged):
- Avatar upload
- First name / Last name fields
- Read-only email display

New section:
- **Danger Zone** card at the bottom (moved from Account page) — delete account with confirmation dialog

### Security (`/settings/security`) — consolidated security hub

Always visible (no `mfa_enabled` feature flag gating). Sections in order:

1. **Change Password** — `PasswordForm` component (new password + confirm + submit)
2. **Email Address** — "Coming soon" card (change email, currently read-only)
3. **Two-Factor Authentication** — `MfaSetupCard` (enroll/disable 2FA, recovery codes)
4. **Sessions** — "Coming soon" card (view/manage active sessions)

Each section is a separate Card, stacked vertically.

### Removed Pages

- `/settings/password` — merged into Security
- `/settings/account` — Danger Zone → Profile, Email & Sessions → Security

### Unchanged Pages

- Appearance (`/settings/appearance`)
- Notifications (`/settings/notifications`)
- Invites (`/settings/invites`)

## Navigation Updates

- Remove "Password" and "Account" nav items from `settings-nav.tsx`
- Remove `mfa_enabled` conditional from Security nav item (always visible)
- Security icon stays as Shield

## Component Reuse

All existing components are reused as-is, just relocated:
- `PasswordForm` → rendered on Security page
- `MfaSetupCard` + dialogs → stay on Security page
- Email/Sessions cards from `AccountForm` → extracted to Security page
- Danger Zone from `AccountForm` → extracted to Profile page
