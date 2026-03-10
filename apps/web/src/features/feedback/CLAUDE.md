# Feedback & Support Feature

## Overview

Full support ticket system with threaded conversations, file attachments, admin assignment, priority/status management, and email notifications.

## Architecture

- **Database:** `feedback_tickets`, `feedback_messages`, `feedback_attachments` tables with RLS. Users see own tickets; admins see all. Internal messages hidden from non-admins via RLS.
- **Storage:** `feedback-attachments` Supabase Storage bucket (10MB limit, images/PDF/text/zip)
- **Email:** Trigger.dev `send-feedback-reply-email` (user gets notified of admin reply) + `send-feedback-urgent-email` (admins notified of urgent tickets)
- **Notifications:** Uses existing `notify_user()` RPC pipeline via service client (bypasses RLS for cross-user notifications)
- **Feature flag:** `feedback_enabled` in `app_settings` — checked on ticket creation

## Key Files

- `actions.ts` — User server actions: `createTicket()`, `addMessage()`, `getMyTickets(filters?)`, `getTicketDetail()`, `reopenTicket()`
- `admin-actions.ts` — Admin server actions: `getAllTickets()`, `getAdminTicketDetail()`, `addAdminMessage()`, `updateTicketStatus()`, `assignTicket()`, `updateTicketPriority()`, `getAdminUsers()`
- `components/user-ticket-table.tsx` — User 40/60 split panel with filters, search, inline detail + new ticket form. Main orchestrator for `/dashboard/support`
- `components/user-ticket-detail-panel.tsx` — Inline user ticket detail with conversation thread, reply form, reopen button
- `components/inline-ticket-form.tsx` — Panel-based new ticket form (replaces separate page on desktop)
- `components/attachment-upload.tsx` — Drag/select file picker (client-only, no upload)
- `components/feedback-badges.tsx` — Shared badge components (Category, Priority, Status) and timestamp formatters
- `components/admin-ticket-table.tsx` — Admin 40/60 split panel with filters, search, Drawer on mobile
- `components/admin-ticket-detail.tsx` — Admin detail with status/priority/assign controls, internal notes
- `components/admin-conversation-thread.tsx` — Admin conversation thread with user/admin/internal note styling
- `components/admin-ticket-list-items.tsx` — Shared table row, mobile card, and pagination components
- `use-admin-support-realtime.ts` — Admin Realtime hook: subscribes to all ticket/message changes, calls callbacks for list + detail refresh
- `use-user-support-realtime.ts` — User Realtime hook: subscribes to user's ticket changes + all message INSERTs, calls callbacks for list + detail refresh
- `components/ticket-list.tsx` — Legacy user card list (used by standalone `[id]` page)
- `components/ticket-form.tsx` — Legacy standalone new ticket form (used by `/dashboard/support/new`)
- `components/ticket-detail.tsx` — Legacy standalone ticket header (used by `/dashboard/support/[id]`)
- `components/ticket-conversation.tsx` — Legacy standalone conversation (used by `/dashboard/support/[id]`)

## Database Tables

| Table | Purpose |
|-------|---------|
| `feedback_tickets` | Tickets with category, priority, status, assignment |
| `feedback_messages` | Threaded replies. `is_internal` flag for admin-only notes |
| `feedback_attachments` | File metadata. Actual files in `feedback-attachments` storage bucket |

## Ticket Lifecycle

`open` → `in_progress` → `resolved` → `closed`

Users can reopen `resolved` tickets (sets status back to `open`). Admins can set any status. `resolved_at` and `closed_at` timestamps are managed automatically.

## Authorization

- **Users:** Create tickets, add messages to own tickets, view own tickets, reopen own resolved tickets
- **Admins:** View all tickets, reply (public or internal), change status/priority/assignment
- **Service client:** Used by `notifyUser()` helper to create cross-user notifications (regular users can't call `notify_user()` RPC directly)

## Creating a Ticket Programmatically

```ts
import { createTicket } from "@/features/feedback/actions";
const formData = new FormData();
formData.set("category", "bug_report"); // bug_report | feature_request | question | account_issue
formData.set("priority", "medium");     // low | medium | high | urgent
formData.set("subject", "Something is broken");
formData.set("body", "Detailed description...");
await createTicket(formData);
```

## UI Pattern

Both admin and user support pages use a **40/60 split panel layout** on desktop:
- Left (40%): Ticket table with status pills, category/priority dropdowns, search, and pagination
- Right (60%): Sticky inline detail panel (or new ticket form for user page)

On mobile, both pages use a **Drawer** (slide-up sheet) instead of page navigation.

`getMyTickets()` accepts optional filters (`status`, `category`, `priority`, `search`, `page`) and returns `{ tickets, totalCount, page }` for pagination support.

## Routes

| Route | Purpose |
|-------|---------|
| `/dashboard/support` | User split-panel support page (primary) |
| `/dashboard/support/new` | Standalone new ticket form (mobile/direct link fallback) |
| `/dashboard/support/[id]` | Standalone ticket detail (mobile/direct link fallback) |
| `/admin/support` | Admin split-panel ticket management |
| `/admin/support/[id]` | Admin standalone detail (direct link fallback) |

## Realtime

Both admin and user support pages receive live updates via Supabase Realtime `postgres_changes` subscriptions.

**Tables in publication:** `feedback_tickets` (REPLICA IDENTITY FULL), `feedback_messages` (REPLICA IDENTITY FULL), `feedback_attachments`

**Pattern:** Refresh-on-change — hooks call parent callbacks to refetch data via existing server actions rather than patching state from raw payloads. This avoids reconstructing complex joined data (submitter names, assignee names, message authors, attachments).

**Hooks:**
- `use-admin-support-realtime.ts` — Subscribes to all ticket INSERT/UPDATE + message INSERT + attachment INSERT (no filter, admin sees everything). Triggers list refetch + detail refetch when selected ticket is affected.
- `use-user-support-realtime.ts` — Subscribes to ticket INSERT/UPDATE filtered by `user_id` + all message INSERT (filtered client-side by `ticket_id`). Same dual callback pattern.

Both hooks follow the `cancelled` flag + auth-before-subscribe pattern. Use refs for callbacks and `selectedTicketId` to avoid re-subscribing on every render.
