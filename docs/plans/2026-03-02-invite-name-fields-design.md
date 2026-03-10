# Invite Name Fields Design

## Goal

Add optional `first_name` and `last_name` fields to the invite flow so inviters can include the invitee's name. When provided, the name pre-fills the signup form.

## Database Changes

- Add `first_name text` and `last_name text` (nullable) to the `invites` table
- Update `create_invite(p_email, p_role)` RPC to accept `p_first_name text default null` and `p_last_name text default null`, storing them on the invite record
- Update `admin_get_invites()` to return the new columns
- Update `validate_invite_token()` to return `first_name` and `last_name`

## Shared Types

- Add `first_name?: string | null` and `last_name?: string | null` to the `Invite` interface in `@procraft/shared`

## Web — User Invite Form (`/settings/invites`)

- Add optional First Name and Last Name text inputs
- Pass through `sendInvite` server action to the RPC

## Web — Admin Invites (`/admin/invites`)

- Same optional name inputs on the form
- Show invitee name in the table when provided

## Mobile — Invite Screen

- Add optional first/last name inputs
- Pass to `create_invite()` RPC

## Signup Pre-fill

- `/invite/[token]` landing page passes `first_name` and `last_name` as query params alongside `email` when redirecting to signup
- Signup form reads and pre-fills from those params

## Email Personalization

- If first name provided, personalize invite email greeting (e.g. "Hi Sarah," instead of "Hi,")

## Unchanged

- Names fully optional — no validation
- Rate limiting, token generation, expiry, acceptance flow all unchanged
