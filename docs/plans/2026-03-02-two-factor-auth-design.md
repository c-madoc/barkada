# Two-Factor Authentication (2FA) Design

**Date:** 2026-03-02
**Status:** Approved

## Overview

Add TOTP-based two-factor authentication to both web and mobile apps using Supabase's built-in MFA API. Users can opt-in via a new Security settings page. Recovery codes provide backup access.

## Decisions

- **Method:** TOTP only (authenticator apps — Google Authenticator, Authy, 1Password, etc.)
- **Enforcement:** Opt-in only, no admin enforcement
- **Recovery:** 10 one-time backup codes generated on enrollment
- **Platforms:** Web + Mobile from the start
- **Settings location:** New `/settings/security` page (web), Security screen in You tab (mobile)
- **Approach:** Supabase Native MFA API (enroll, challenge, verify)

## Authentication Flow

### Current (no 2FA)
1. User enters email + password → signed in → dashboard

### With 2FA enabled
1. User enters email + password → AAL1 session
2. App checks `getAuthenticatorAssuranceLevel()` — detects `nextLevel === 'aal2'`
3. Redirect to TOTP verification screen
4. User enters 6-digit code (or recovery code)
5. Verified → session elevated to AAL2 → dashboard

Users without 2FA see no change to their sign-in experience.

## Enrollment Flow

### Settings > Security page

**2FA disabled state:**
- Card explaining 2FA with "Enable Two-Factor Authentication" button

**Enable flow (dialog/sheet):**
1. Call `supabase.auth.mfa.enroll({ factorType: 'totp' })` → returns QR URI + secret
2. Display QR code and copyable manual secret
3. User enters 6-digit verification code to confirm
4. Call `supabase.auth.mfa.challenge()` then `verify()` to activate
5. Generate 10 recovery codes, store bcrypt hashes in `mfa_recovery_codes` table
6. Show recovery codes with copy/download options
7. Warning: "Save these codes. You won't be able to see them again."

**2FA enabled state:**
- Green status badge showing 2FA is active
- "Regenerate Recovery Codes" button (requires TOTP confirmation)
- "Disable 2FA" button (requires TOTP confirmation)

## Database

### New table: `mfa_recovery_codes`

```sql
CREATE TABLE public.mfa_recovery_codes (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid REFERENCES auth.users ON DELETE CASCADE NOT NULL,
  code_hash text NOT NULL,
  used_at timestamptz,
  created_at timestamptz DEFAULT now() NOT NULL
);
```

- 10 codes per enrollment, bcrypt hashed
- Single-use: `used_at` set when consumed
- Regeneration deletes old codes, creates 10 new ones
- RLS: users read/use only their own codes

### Feature flag

Add `mfa_enabled` to `app_settings` (default: `true`).

### Activity log events

| Category | Action | Description |
|----------|--------|-------------|
| security | mfa_enrolled | User enabled 2FA |
| security | mfa_disabled | User disabled 2FA |
| security | mfa_verified | Successful TOTP verification at sign-in |
| security | recovery_code_used | Recovery code used instead of TOTP |
| security | recovery_codes_regenerated | Recovery codes regenerated |

## Sign-in Challenge UI

### Web — `/auth/verify-mfa`
- App logo, "Enter verification code" heading
- 6-digit input field with "Verify" button
- "Use a recovery code instead" link (swaps to recovery code input)
- Error: shake animation + message, allow retry
- Success: redirect to dashboard

### Mobile — verify-mfa screen
- Centered layout with 6-digit input and submit button
- "Use recovery code" toggle at bottom
- Error: Alert dialog + retry
- Success: navigate to app tabs

### Auth integration
- **Web:** After `signInWithPassword()`, check AAL. If AAL1 with nextLevel AAL2, redirect to `/auth/verify-mfa`.
- **Mobile:** After sign-in, check AAL in AuthProvider. If pending AAL2, show MFA challenge screen before main app.

## File Structure

### Shared (`packages/shared/src/mfa.ts`)
```ts
export type MfaFactor = {
  id: string;
  type: 'totp';
  status: 'verified' | 'unverified';
  createdAt: string;
};
```

### Web
```
apps/web/src/features/mfa/
  actions.ts                  — server actions
  components/
    mfa-setup-card.tsx        — enable/disable card
    mfa-enroll-dialog.tsx     — QR code + verify dialog
    recovery-codes-dialog.tsx — recovery codes display
    mfa-challenge-form.tsx    — TOTP input for sign-in
apps/web/src/app/(dashboard)/settings/security/
  page.tsx
apps/web/src/app/(auth)/auth/verify-mfa/
  page.tsx
```

### Mobile
```
apps/mobile/app/(app)/(tabs)/you/security.tsx
apps/mobile/components/mfa/
  mfa-setup-card.tsx
  mfa-enroll-sheet.tsx
  recovery-codes-sheet.tsx
apps/mobile/app/(auth)/verify-mfa.tsx
```
