# Invites Feature

## Overview

Cross-platform invite system with magic links, referral tracking, rate limiting, and admin controls.

## Architecture

- **Database:** `invites` table with RLS. `create_invite()` RPC handles all validation and rate limiting server-side.
- **Email:** Trigger.dev `send-invite-email` task -> Resend -> React Email template
- **Acceptance:** Database trigger on `profiles` INSERT matches by email, updates invite status, notifies inviter
- **Expiry:** Trigger.dev cron `expire-stale-invites` runs daily at 3 AM UTC

## Key Files

- `actions.ts` -- `sendInvite()`, `revokeInvite()` server actions
- `queries.ts` -- `getUserInvites()`, `getAdminInvites()`
- `components/invite-form.tsx` -- Email input + send button + rate limit display
- `components/invite-table.tsx` -- User's sent invites table
- `components/admin-invite-table.tsx` -- All invites with search/filter/pagination (admin view)
- `components/invite-settings-form.tsx` -- Admin invite config controls

## Rate Limiting

Controlled by `app_settings`:
- `invites_enabled` -- global toggle (admins bypass)
- `invite_limit_count` -- max invites per period
- `invite_limit_period_days` -- rate limit window
- `invite_expiry_days` -- days until invite expires

**Revoked invites still count toward the rate limit.** This prevents send-revoke-repeat abuse.

## Creating an Invite Programmatically

From a server action:
```ts
import { sendInvite } from "@/features/invites/actions";
const formData = new FormData();
formData.set("email", "user@example.com");
formData.set("role", "user"); // or "admin" (admin only)
await sendInvite(formData);
```
