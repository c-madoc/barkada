# Feedback & Support System — Design Doc

> Full support ticket system with threaded conversations, file attachments, admin assignment, priority/status management, and cross-platform delivery (web + mobile).

## Overview

Users submit support tickets categorized by type (bug report, feature request, question, account issue). Admins manage tickets in a dedicated admin panel with assignment, priority changes, status tracking, and internal notes. Both users and admins can reply in threaded conversations. Notifications flow through the existing pipeline (in-app + push), with email delivery for admin replies and urgent tickets.

The feature is called **"Support"** in the user-facing UI and appears in the sidebar directly below Changelog.

---

## Data Model

### `feedback_tickets`

| Column | Type | Notes |
|--------|------|-------|
| `id` | uuid PK | `gen_random_uuid()` |
| `user_id` | uuid FK → profiles | Submitter |
| `assigned_to` | uuid FK → profiles (nullable) | Admin handling the ticket |
| `category` | text | `bug_report`, `feature_request`, `question`, `account_issue` |
| `priority` | text | `low`, `medium`, `high`, `urgent` |
| `status` | text | `open`, `in_progress`, `resolved`, `closed` |
| `subject` | text | Short title |
| `body` | text | Initial description |
| `created_at` | timestamptz | |
| `updated_at` | timestamptz | Auto-updated on changes |
| `resolved_at` | timestamptz (nullable) | When marked resolved |
| `closed_at` | timestamptz (nullable) | When closed |

Indexes: `(user_id, created_at)`, `(status, created_at)`, `(assigned_to, status)`, `(priority, status)`

### `feedback_messages`

| Column | Type | Notes |
|--------|------|-------|
| `id` | uuid PK | |
| `ticket_id` | uuid FK → feedback_tickets ON DELETE CASCADE | |
| `user_id` | uuid FK → profiles | Author (user or admin) |
| `body` | text | Message content |
| `is_internal` | boolean DEFAULT false | true = admin-only note |
| `created_at` | timestamptz | |

Index: `(ticket_id, created_at)`

### `feedback_attachments`

| Column | Type | Notes |
|--------|------|-------|
| `id` | uuid PK | |
| `ticket_id` | uuid FK → feedback_tickets ON DELETE CASCADE | |
| `message_id` | uuid FK → feedback_messages ON DELETE CASCADE (nullable) | Null = attached to initial submission |
| `user_id` | uuid FK → profiles | Uploader |
| `file_name` | text | Original filename |
| `file_path` | text | Supabase Storage path |
| `file_size` | integer | Bytes |
| `content_type` | text | MIME type |
| `created_at` | timestamptz | |

Index: `(ticket_id)`

### Storage

- Supabase Storage bucket: `feedback-attachments`
- Path convention: `{ticket_id}/{attachment_id}/{file_name}`
- RLS: Users upload to their own tickets, admins upload to any

### `app_settings` additions

- `feedback_enabled` (boolean, default `true`)

### RLS Policies

- **Users:** SELECT/INSERT own tickets and messages. Cannot see `is_internal = true` messages. SELECT own attachments.
- **Admins:** Full CRUD on all tickets, messages, attachments. Can see internal notes.

---

## Shared Types (`@procraft/shared`)

```ts
export type FeedbackCategory = "bug_report" | "feature_request" | "question" | "account_issue";
export type FeedbackPriority = "low" | "medium" | "high" | "urgent";
export type FeedbackStatus = "open" | "in_progress" | "resolved" | "closed";

export interface FeedbackTicket {
  id: string;
  user_id: string;
  assigned_to: string | null;
  category: FeedbackCategory;
  priority: FeedbackPriority;
  status: FeedbackStatus;
  subject: string;
  body: string;
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
  closed_at: string | null;
}

export interface FeedbackMessage {
  id: string;
  ticket_id: string;
  user_id: string;
  body: string;
  is_internal: boolean;
  created_at: string;
}

export interface FeedbackAttachment {
  id: string;
  ticket_id: string;
  message_id: string | null;
  user_id: string;
  file_name: string;
  file_path: string;
  file_size: number;
  content_type: string;
  created_at: string;
}
```

Add `"feedback"` to the existing `NotificationType` union.

---

## API / Server Actions

### User actions (`features/feedback/actions.ts`)

| Action | Description |
|--------|-------------|
| `createTicket(formData)` | Submit new ticket with category, priority, subject, body, attachments. Notifies all admins. |
| `addMessage(formData)` | Reply to own ticket. Notifies assigned admin (or all admins if unassigned). |
| `getMyTickets()` | List user's tickets with status, priority, latest message preview. |
| `getTicketDetail(ticketId)` | Full ticket + messages (excluding internal) + attachments. Own tickets only. |
| `reopenTicket(ticketId)` | Reopen a resolved ticket (sets status to `open`). |

### Admin actions (`features/feedback/admin-actions.ts`)

| Action | Description |
|--------|-------------|
| `getAllTickets(filters?)` | List all tickets with filtering by status, category, priority, assigned_to. |
| `getTicketDetail(ticketId)` | Full ticket including internal notes. |
| `addMessage(formData)` | Admin reply — public or internal note. Public reply notifies user via in-app + email. |
| `updateTicketStatus(ticketId, status)` | Change status. Notifies user on changes. |
| `assignTicket(ticketId, adminId)` | Assign/reassign. Notifies assigned admin. |
| `updateTicketPriority(ticketId, priority)` | Change priority level. |

### Activity Logging

Every mutation logs to `activity_log` with category `feedback`:
- `ticket_created`, `ticket_replied`, `ticket_status_changed`, `ticket_assigned`, `ticket_reopened`, `ticket_priority_changed`

---

## Notifications & Email

### Notification flows

| Event | Recipient | Channel |
|-------|-----------|---------|
| New ticket created | All admins | In-app |
| User replies | Assigned admin (or all admins) | In-app |
| Admin replies (public) | Ticket owner | In-app + email |
| Status changed | Ticket owner | In-app |
| Ticket assigned | Assigned admin | In-app |
| Urgent ticket created | All admins | In-app + email |

### Trigger.dev tasks

| Task | Description |
|------|-------------|
| `send-feedback-reply-email` | Email to user when admin replies. Includes reply text, ticket subject, link to ticket. |
| `send-feedback-urgent-email` | Email to all admins on urgent ticket. Includes ticket details, link to admin panel. |

### Email templates (`apps/web/src/emails/`)

- `feedback-reply.tsx` — "You have a new reply on: [subject]" with message body + "View Ticket" button
- `feedback-urgent.tsx` — "Urgent support ticket: [subject]" with details + "View in Admin" button

---

## Web UI

### Navigation Placement

**Sidebar:** "Support" link placed directly below "Changelog" in the bottom section of `AppSidebar`, using `LifeBuoy` icon from lucide-react. Same structure as the Changelog link — standalone `SidebarMenu` in a `div` wrapper.

**Mobile nav:** "Support" link placed directly below "Changelog" in the bottom footer section of `MobileNav`, same style as the Changelog link.

**Nav config:** Add `/dashboard/support` route to `pageRoutes` in `lib/nav.ts`.

**Admin nav:** Add "Support" to `adminNavItems` in `lib/nav.ts` (route: `/admin/feedback`).

### User pages

**`/dashboard/support`** — My Tickets
- List of user's tickets: subject, category badge, priority badge, status badge, last updated
- "New Ticket" button
- Click to view detail

**`/dashboard/support/new`** — Submit Ticket
- Form: category dropdown, priority dropdown, subject input, body textarea (plain text), file upload zone
- Validates required fields, enforces max file size

**`/dashboard/support/[id]`** — Ticket Detail
- Header: subject, category/priority/status badges, created date
- Conversation thread: chronological messages with avatars, timestamps, user/support labels
- Attachments: images inline, files as download links
- Reply box at bottom with file upload
- "Reopen" button if resolved

### Admin pages

**`/admin/feedback`** — All Tickets
- Filterable table: status, category, priority, assigned_to
- Search by subject/description
- Quick-assign dropdown in rows
- Detail panel (40/60 split like changelog admin)

**Admin ticket detail panel:**
- Everything user sees PLUS internal notes (yellow/amber background)
- Toggle: "Internal note" vs "Public reply"
- Status/priority/assignment controls
- Activity timeline from activity_log

### Admin settings

Add `feedback_enabled` toggle to `/admin/settings/features`.

---

## Mobile UI

### User screens

**You tab → "Support"** — New item in settings list (below "What's New", uses `LifeBuoy` icon)

**`feedback.tsx`** — Ticket list (FlatList, pull-to-refresh, header button for new ticket)

**`feedback-new.tsx`** — New ticket form (category/priority pickers, subject, body, file/image picker via Expo)

**`feedback-detail.tsx`** — Ticket detail with conversation thread, attachments, reply input (keyboard-aware)

### Push notifications

Uses existing push pipeline. Tapping a feedback notification deep links to ticket detail.

### No mobile admin management

Ticket admin management stays web-only. Admins receive push notifications for new/urgent tickets with links to web admin panel.

---

## Error Handling

- File upload failures: toast with retry option, don't block ticket submission
- Ticket not found / no permission: redirect to support list with toast
- Attachment size limit: client-side validation before upload (configurable, suggest 10MB per file)
- Rate limiting: not needed for initial implementation (users rarely spam support), can add via `app_settings` later if needed
