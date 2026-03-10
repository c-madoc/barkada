# Waitlist System Design

## Problem

The `allow_signups` admin setting exists but is never enforced. When disabled, users can still sign up normally. We need to:
1. Enforce the setting on signup pages
2. Convert the signup page into a waitlist form when signups are disabled
3. Provide admin tools to manage the waitlist

## Approach

Standalone waitlist system (Approach A) — a dedicated `waitlist` table, separate from the invite system. Waitlisted people have no account until an admin approves them.

## Database

### New table: `waitlist`

| Column | Type | Notes |
|--------|------|-------|
| `id` | uuid (PK) | `gen_random_uuid()` |
| `email` | text, NOT NULL, UNIQUE | Lowercase, validated |
| `first_name` | text, NOT NULL | |
| `last_name` | text, NOT NULL | |
| `status` | text, NOT NULL, DEFAULT 'pending' | `pending`, `approved`, `rejected` |
| `token` | text, UNIQUE | Generated on approval, used in signup link |
| `approved_by` | uuid (FK → profiles) | Admin who approved |
| `approved_at` | timestamptz | When approved |
| `created_at` | timestamptz, DEFAULT now() | When they joined |

### RLS Policies

- **Anon INSERT:** Anyone can join the waitlist (validated that `allow_signups` is false)
- **Admin SELECT/UPDATE:** Admins can view and manage all entries
- **Authenticated SELECT own:** Users can check their own waitlist status by email

### App Settings Changes

- Add `allow_signups` to the authenticated-readable feature flags RLS policy so signup pages can check it client-side

## Signup Flow

### When `allow_signups = false`:
- Web and mobile signup pages fetch the `allow_signups` setting
- Replace the normal signup form with a waitlist form (first name, last name, email)
- On submit: INSERT into `waitlist`, show "You're on the list!" confirmation
- Duplicate email: show "You're already on the waitlist" message

### When `allow_signups = true`:
- Normal signup behavior, unchanged

### Approved signup link:
- Approval generates a token and sends an email with link: `/auth?waitlist_token=TOKEN&email=EMAIL&first_name=NAME&last_name=NAME`
- Signup page detects `waitlist_token` param, pre-fills fields, allows signup even when signups are disabled
- On account creation, a trigger or check marks the waitlist entry as used

## Admin UI

### New page: `/admin/waitlist`
- 40/60 split table + panel layout (same pattern as support, invites)
- Table columns: Name, Email, Status, Date Joined
- Filter by status: Pending / Approved / Rejected / All
- Panel: entry details + Approve / Reject buttons
- Approve action: generates token, triggers approval email
- Bulk approve for efficiency

### Sidebar
- Add "Waitlist" link in admin sidebar (near Users/Invites)

## Email

### Trigger.dev task: `send-waitlist-approval-email`
- Sends via Resend + React Email
- "You're in!" email with CTA button linking to pre-filled signup page
- Includes first name personalization

## Activity Logging

- Log waitlist joins (category: `waitlist`)
- Log approvals and rejections (category: `admin`)

## Mobile

- Mobile sign-up screen checks `allow_signups` setting
- When disabled, shows waitlist form (same fields as web)
- Approval email link opens in browser → web signup page

## Shared Types

Add to `@procraft/shared`:
- `WaitlistEntry` type
- `WaitlistStatus` type (`'pending' | 'approved' | 'rejected'`)

## Server Actions

- `joinWaitlist(formData)` — public action, inserts into waitlist
- `approveWaitlistEntry(id)` — admin action, generates token, sends email
- `rejectWaitlistEntry(id)` — admin action
- `bulkApproveWaitlist(ids)` — admin action
- `getWaitlistEntries(filter)` — admin action

## Out of Scope

- Waitlist entry expiry (entries stay pending indefinitely)
- Position/queue number display
- Self-service status checking page
- Waitlist analytics/dashboard
