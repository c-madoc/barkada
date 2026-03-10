# Real-Time Support Centre

## Goal

Enable real-time updates across the entire support centre — both admin and user sides. When a message is sent, a status changes, or a ticket is created, all relevant open views update live without manual refresh.

## Approach

**Refresh-on-change pattern** — subscribe to `postgres_changes` on feedback tables and refetch data via existing server actions when changes arrive. This matches the patterns used by `use-changelog.ts` and `admin-invite-realtime.tsx`.

Incremental patching was considered but rejected because support data has complex joins (submitter names, assignee names, message authors, attachments) that would be painful to reconstruct from raw Realtime payloads.

## Database Changes

### Migration: Add feedback tables to Realtime publication

```sql
ALTER TABLE public.feedback_tickets REPLICA IDENTITY FULL;
ALTER TABLE public.feedback_messages REPLICA IDENTITY FULL;

ALTER PUBLICATION supabase_realtime ADD TABLE public.feedback_tickets;
ALTER PUBLICATION supabase_realtime ADD TABLE public.feedback_messages;
ALTER PUBLICATION supabase_realtime ADD TABLE public.feedback_attachments;
```

`REPLICA IDENTITY FULL` on tickets and messages ensures UPDATE events include all columns (needed for row-level filters and the `old` payload).

## Hooks

### 1. `use-admin-support-realtime.ts` — Admin ticket table

- **Subscribes to:** `feedback_tickets` (INSERT, UPDATE) + `feedback_messages` (INSERT)
- **Filter:** None (admin sees all tickets)
- **On change:** Calls `onTicketsChange()` callback → parent refetches ticket list via `getAllTickets()`
- **On message/ticket change matching selected ticket:** Also calls `onDetailChange()` → parent refetches detail via `getAdminTicketDetail()`
- **Pattern:** `cancelled` flag + auth-before-subscribe guard. NOT a singleton (rendered once per admin page).

### 2. `use-user-support-realtime.ts` — User ticket table

- **Subscribes to:** `feedback_tickets` filtered by `user_id=eq.${userId}` + `feedback_messages` (INSERT, filtered by joining to user's tickets client-side)
- **Filter:** `user_id` on tickets; messages filtered client-side since we can't filter by joined ticket ownership
- **On change:** Calls `onTicketsChange()` → parent refetches via `getMyTickets()`
- **On message/ticket change matching selected ticket:** Also calls `onDetailChange()` → parent refetches detail
- **Pattern:** `cancelled` flag + auth-before-subscribe guard.

### 3. Detail panel auto-refresh

Both hooks accept a `selectedTicketId` parameter. When a change arrives for that specific ticket (ticket UPDATE or new message with matching `ticket_id`), they trigger the detail refetch callback in addition to the list refetch.

## Component Integration

### `AdminTicketTable`
- Renders `useAdminSupportRealtime({ onTicketsChange, onDetailChange, selectedTicketId })`
- `onTicketsChange` → calls existing `fetchTickets()` with current filters
- `onDetailChange` → calls existing detail fetch for selected ticket

### `UserTicketTable`
- Renders `useUserSupportRealtime({ userId, onTicketsChange, onDetailChange, selectedTicketId })`
- `onTicketsChange` → calls existing `fetchTickets()` with current filters
- `onDetailChange` → calls existing detail fetch for selected ticket

### Standalone pages (`[id]/page.tsx`)
- These are server-rendered fallbacks for mobile/direct links
- Add a small `SupportDetailRealtime` null component that subscribes to the specific ticket and calls `router.refresh()` on change

## What updates live

| Surface | Trigger | Effect |
|---------|---------|--------|
| Admin ticket list | Any ticket INSERT/UPDATE | Refetch list |
| Admin detail panel | Message INSERT or ticket UPDATE for selected ticket | Refetch detail |
| User ticket list | Ticket INSERT/UPDATE for user's tickets | Refetch list |
| User detail panel | Message INSERT or ticket UPDATE for selected ticket | Refetch detail |
| Standalone detail pages | Message INSERT or ticket UPDATE for that ticket | `router.refresh()` |
