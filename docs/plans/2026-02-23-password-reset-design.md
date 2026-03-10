# Password Reset Flow — Design

**Date:** 2026-02-23
**Status:** Approved

---

## Overview

Two new pages, two new server actions, a proxy update, and a callback enhancement. No database changes — Supabase auth handles token generation, email sending, and verification.

## User Journey

1. User clicks "Forgot password?" on login page
2. `/forgot-password` — enters email, submits
3. Supabase sends reset email with PKCE code link to `/callback?code=xxx&next=/reset-password`
4. `/callback` — exchanges code for session, redirects to `/reset-password`
5. `/reset-password` — enters new password + confirmation, submits
6. `supabase.auth.updateUser({ password })` called, redirects to `/dashboard`

## Decisions

| Decision | Choice | Why |
|----------|--------|-----|
| Email sender | Supabase built-in | Zero config, handles token + email automatically |
| Reset flow | PKCE via `/callback` | Matches existing OAuth callback pattern |
| Route group | `(auth)` + proxy exception | Consistent card layout, needs exception for authenticated users |
| Post-reset redirect | `/dashboard` | User already has session from PKCE exchange |

## Files to Create

| File | Purpose |
|------|---------|
| `src/app/(auth)/forgot-password/page.tsx` | Thin page wrapper |
| `src/features/auth/components/forgot-password-form.tsx` | Email input form with `useActionState` |
| `src/app/(auth)/reset-password/page.tsx` | Thin page wrapper |
| `src/features/auth/components/reset-password-form.tsx` | New password + confirm form with `useActionState` |

## Files to Modify

| File | Change |
|------|--------|
| `src/features/auth/actions.ts` | Add `requestPasswordReset()` and `resetPassword()` actions |
| `src/lib/supabase/proxy.ts` | Allow authenticated users on `/reset-password` |
| `src/features/auth/components/login-form.tsx` | Add "Forgot password?" link |

## Server Actions

### `requestPasswordReset(formData)`

- Extract email from FormData
- Call `supabase.auth.resetPasswordForEmail(email, { redirectTo: origin + '/callback?next=/reset-password' })`
- Always return same success message regardless of whether email exists (prevent enumeration)
- Message: "If an account exists with that email, you'll receive a reset link."

### `resetPassword(formData)`

- Extract password + confirm_password
- Validate: 8-char minimum, passwords match (same rules as existing password change)
- Call `supabase.auth.updateUser({ password })`
- On success: `redirect('/dashboard')`
- On error: return `{ error }` for inline display

## Proxy Update

Add `/reset-password` as exception to the authenticated-user redirect. Currently the proxy redirects authenticated users from `/login` and `/signup` to `/dashboard` — authenticated users must reach `/reset-password` since they just got a session from the PKCE callback.

## Form Patterns

Both forms follow existing conventions:
- Card layout (CardHeader + CardContent)
- `useActionState` for pending state and error handling
- Button text changes during submission ("Sending..." / "Resetting...")
- Errors displayed inline via `state?.error`
- Success via `state?.message` (forgot-password) or redirect (reset-password)

## Validation

| Rule | Where |
|------|-------|
| Email format | Browser `type="email"` + Supabase |
| Password min 8 chars | Server action |
| Passwords match | Server action |
| Valid reset token | Supabase PKCE exchange |

## Security

- Email enumeration prevention — same message regardless of email existence
- Token expiry — 1 hour (Supabase `otp_expiry = 3600`)
- PKCE — code exchanged server-side, never exposed to client
- Rate limiting — out of scope (tracked separately in status doc)
