# MFA Feature

## Purpose
TOTP-based two-factor authentication. Enrollment, verification, and recovery code management.

## Relationships
- **Depends on:** Supabase Auth MFA API, `lib/supabase/server.ts`, `features/activity/helpers.ts`
- **Depended on by:** `features/auth/actions.ts` (sign-in redirect), `(auth)/auth/verify-mfa` page, `(dashboard)/settings/security` page

## Decisions
- "Supabase native MFA" — Uses Supabase's built-in `auth.mfa` API for factor management. No custom TOTP library.
- "Server-side recovery codes" — Recovery codes stored as bcrypt hashes in `mfa_recovery_codes` table. Supabase doesn't have built-in recovery code support.
- "Opt-in only" — No enforcement. Users enable 2FA voluntarily via Settings > Security.

## Patterns
- Enrollment: `mfa.enroll()` → show QR → `mfa.challenge()` + `mfa.verify()` → generate recovery codes
- Sign-in challenge: password auth → check AAL → redirect to `/auth/verify-mfa` if AAL1 with nextLevel AAL2
- Disable: requires valid TOTP code → `mfa.unenroll()` → delete recovery codes
- All state changes logged to activity_log with category "security"

## Gotchas
- `mfa.enroll()` creates an UNVERIFIED factor. Must `challenge()` + `verify()` to activate it.
- Recovery code verification on mobile is web-only for now (bcrypt needs server-side).
- Feature visibility controlled by `mfa_enabled` app_setting.
