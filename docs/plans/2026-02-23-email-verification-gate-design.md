# Email Verification Gate — Design

**Date:** 2026-02-23
**Status:** Approved

---

## Summary

Wire up the existing `require_email_verification` admin feature flag so it actually enforces email verification. When enabled, unverified users are redirected to a `/verify-email` page instead of accessing the dashboard. Admins are exempt.

## How It Works

1. Admin toggles `require_email_verification` in Feature Settings (already built).
2. Proxy checks on every dashboard request:
   - Is user authenticated? (existing)
   - Is `require_email_verification` enabled in `app_settings`?
   - Is user's `email_confirmed_at` null?
   - Is user an admin? (admins exempt)
   - If flag on + unverified + not admin → redirect to `/verify-email`
3. `/verify-email` page shows "Check your email" message with resend button.
4. If already verified or flag is off → redirect to `/dashboard`.

## Key Decisions

- **Proxy-level enforcement** — blocks before page renders, can't be bypassed
- **Admins exempt** — prevents lockout scenarios
- **Public-read RLS** for `require_email_verification` key — lets proxy read the flag without service role
- **Flag defaults to `true`** — already the case in `settings-defaults.ts`

## Changes

| File | Change |
|------|--------|
| `src/lib/supabase/proxy.ts` | Add verification check after auth check |
| `src/app/(auth)/verify-email/page.tsx` | New page — verification message + resend button |
| `src/features/auth/actions.ts` | Add `resendVerificationEmail` server action |
| Migration | Add public-read RLS policy for `require_email_verification` key |

## What Doesn't Change

- Admin feature flags UI
- Signup flow (Supabase sends verification email)
- Login flow
