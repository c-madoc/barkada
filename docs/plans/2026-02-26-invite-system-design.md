# Invite System / Referral Links — Design

## Overview

Cross-platform invite system allowing admins and users to invite new members via email magic links. Includes referral tracking, rate limiting, admin controls, and full integration with the existing notification, email, and activity logging infrastructure.

## Data Model

### `invites` table

| Column | Type | Description |
|--------|------|-------------|
| `id` | uuid (PK, default gen_random_uuid()) | |
| `token` | text (unique, not null) | URL-safe token for the magic link |
| `invited_by` | uuid (FK profiles, not null) | Who sent the invite |
| `email` | text (not null) | Recipient email (lowercased) |
| `role` | text (default 'user') | Role to assign on acceptance. Only admins can set non-'user' roles |
| `status` | text (default 'pending') | `pending`, `accepted`, `expired`, `revoked` |
| `accepted_by` | uuid (FK profiles, nullable) | The user who accepted the invite |
| `expires_at` | timestamptz (not null) | When the invite expires |
| `accepted_at` | timestamptz (nullable) | When it was accepted |
| `created_at` | timestamptz (default now()) | |

**Indexes:**
- Unique on `token`
- Index on `email` + `status` (duplicate invite checks)
- Index on `invited_by` + `created_at` (rate limit queries)
- Index on `status` + `expires_at` (cleanup cron)

**Constraints:**
- `status` check: must be one of `pending`, `accepted`, `expired`, `revoked`
- `role` check: must be one of `user`, `admin`

### `app_settings` additions

| Key | Default | Description |
|-----|---------|-------------|
| `invites_enabled` | `true` | Global toggle for user invites (admins can always invite) |
| `invite_expiry_days` | `7` | Days until an invite expires |
| `invite_limit_count` | `10` | Max invites a user can send per period |
| `invite_limit_period_days` | `30` | The rate limit period in days |

### Referral tracking

Handled by `invited_by` / `accepted_by` on the `invites` table. No separate table needed. Referral chain queries join `invites.accepted_by` → `profiles`.

## Flows

### Sending an invite

1. User enters recipient email on invite form
2. Server action validates:
   - User is not suspended
   - Invites are enabled (app setting) — admins bypass this check
   - Rate limit not exceeded (count ALL invites created in period, regardless of status — revoked invites still count)
   - Email is not already a registered member
   - No duplicate pending invite for same email from same sender
3. Creates `invites` row with cryptographically random token + calculated expiry
4. Triggers `send-invite-email` Trigger.dev task
5. Logs to `activity_log` (category: `invite`, action: `sent`)

**Admin-specific:** Admin invite form includes a role selector. Regular users can only invite as `user` role.

### Receiving an invite

1. Recipient clicks magic link → `/invite/[token]`
2. Page validates token via Postgres function: exists, status is `pending`, not past `expires_at`
3. Valid → redirects to sign-up with `?invite=<token>` query param, email pre-filled
4. Invalid/expired → friendly error page with app branding

### Accepting (sign-up completion)

1. User completes sign-up with `?invite=<token>` param present
2. Database trigger on `profiles` INSERT checks for matching pending, non-expired invite by email
3. Updates invite: `status = 'accepted'`, `accepted_by = new_user.id`, `accepted_at = now()`
4. Notifies the inviter via `notify_user()`: "Your invite to [email] was accepted"
5. Logs to `activity_log` (action: `accepted`)

### Revoking an invite

1. Sender or admin clicks revoke on a pending invite
2. Sets `status = 'revoked'`
3. Magic link immediately stops working
4. **Still counts toward rate limit** — prevents send-revoke-repeat spam
5. Logs to `activity_log` (action: `revoked`)

### Expiration cleanup

- Trigger.dev cron task runs daily
- Updates all invites where `status = 'pending'` AND `expires_at < now()` to `status = 'expired'`

## UI

### Web — Settings page (`/settings/invites`)

- **Invite form:** email input + send button
- **Sent invites table:** email, status badge (pending/accepted/expired/revoked), sent date, actions (revoke for pending)
- **Rate limit display:** "3 of 10 invites remaining this month"
- **Referral stats:** "2 people joined from your invites"

### Web — Admin panel (`/admin/invites`)

- **Invite form:** email input + role selector + send button
- **All invites table:** searchable, filterable by status/sender. Shows all invites across the platform
- **Invite settings:** toggle invites on/off, configure expiry days, limit count, limit period
- **Referral leaderboard:** top inviters with accept counts

### Mobile — You tab → Invites screen

- Same pattern as other settings screens (settings-row navigation)
- Invite form at top
- FlatList of sent invites with status badges
- Remaining count displayed
- Action menu on pending invites to revoke

### Invite landing page (`/invite/[token]`) — Web only

- Public page, no auth required
- Valid token: app branding, "You've been invited by [Name]", CTA → sign-up with email pre-filled
- Invalid/expired: friendly error message

### Sign-up page changes (web + mobile)

- When `?invite=<token>` (web) or deep link param (mobile) is present:
  - Email field pre-filled and read-only
  - "Invited by [Name]" badge for social proof
  - Token passed through sign-up flow for post-signup processing

## Background Tasks (Trigger.dev)

### `send-invite-email`

- Receives: invite ID, inviter name, recipient email, token, app name
- Renders React Email template (same pattern as existing `send-email`)
- Content: app branding, inviter name, magic link button, expiry note
- 3-attempt retry

### `expire-stale-invites`

- Cron: runs daily
- Bulk updates `pending` invites past `expires_at` to `expired`

## Database Triggers

### `handle_invite_acceptance`

- Fires on `profiles` INSERT
- Matches new user's email to pending, non-expired invite
- Updates invite status, sets `accepted_by` and `accepted_at`
- Calls `notify_user()` for the inviter
- Logs to `activity_log`

## RLS Policies

- **Users:** SELECT/INSERT/UPDATE own invites (UPDATE limited to revoking pending)
- **Admins:** SELECT/UPDATE all invites, INSERT with any role
- **Public:** No direct access. Token validation via a Postgres function (`validate_invite_token`)

## Integration Points

| System | Integration |
|--------|-------------|
| Notifications | Inviter notified on acceptance |
| Activity log | All invite actions logged (sent, accepted, revoked, expired) |
| Email | Resend + React Email + Trigger.dev pipeline |
| App settings | Invite config in existing `app_settings` table |
| Admin panel | Invite management alongside user management |
| Shared types | `Invite`, `InviteStatus` types in `@procraft/shared` |

## Shared Types (`@procraft/shared`)

```ts
type InviteStatus = "pending" | "accepted" | "expired" | "revoked";

interface Invite {
  id: string;
  token: string;
  invited_by: string;
  email: string;
  role: string;
  status: InviteStatus;
  accepted_by: string | null;
  expires_at: string;
  accepted_at: string | null;
  created_at: string;
}
```
