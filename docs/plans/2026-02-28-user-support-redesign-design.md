# User Support Page Redesign

## Goal

Redesign the user-facing support page (`/dashboard/support`) to match the admin support page's 40/60 split panel layout with filters, replacing the current simple card list + separate page navigation.

## Current State

- Simple card list at `/dashboard/support` with no filters
- Separate pages for new ticket (`/dashboard/support/new`) and detail (`/dashboard/support/[id]`)
- Chat-bubble conversation on detail page
- `getMyTickets()` returns all tickets with no filtering or pagination

## Design

### Desktop Layout (md+)

40/60 split panel:
- **Left (40%):** Ticket table with filters above, pagination below
- **Right (60%):** Sticky detail panel showing ticket detail + conversation, or new ticket form

When no ticket selected, right panel shows "Select a ticket" empty state. "New Ticket" button swaps detail panel to inline creation form.

### Filter Bar

Above the table:
- **Status pills:** All, Open, In Progress, Resolved, Closed (horizontal buttons)
- **Category dropdown:** All Categories, Bug Report, Feature Request, Question, Account Issue
- **Priority dropdown:** All Priorities, Low, Medium, High, Urgent
- **Search input:** Search by subject text

### Table Columns

Panel closed: Subject, Category, Priority, Status, Created
Panel open: Subject, Category, Status (hide priority/created to save space)

### Detail Panel

- Ticket subject + opened date
- Category, Priority, Status badges (read-only)
- Reopen button (only for resolved tickets)
- Conversation thread (user messages right-aligned primary bg, support replies left-aligned muted bg)
- Reply form with attachment support (hidden for closed tickets)

### New Ticket Inline Form

Same fields as current form (category, priority, subject, description, attachments) rendered in the right panel instead of a separate page.

### Mobile (< md)

- Full-width ticket cards with filters above
- Tap navigates to `/dashboard/support/[id]`
- "New Ticket" navigates to `/dashboard/support/new`
- Existing detail and form pages remain functional

### Differences from Admin

| Feature | Admin | User |
|---------|-------|------|
| Status/Priority/Assignment controls | Dropdowns | Read-only badges |
| Internal notes | Toggle | Hidden |
| Submitter column | Yes | No |
| Reopen button | No (status dropdown) | Yes (resolved tickets) |
| New ticket inline | No | Yes |

### Backend Changes

Add filter/pagination parameters to `getMyTickets()`:
- `status?: FeedbackStatus`
- `category?: FeedbackCategory`
- `priority?: FeedbackPriority`
- `search?: string`
- `page?: number`

Return `{ tickets, totalCount, page }` to support pagination.

## Components

1. **User ticket table** — new component mirroring admin table structure, adapted for user context
2. **User detail panel** — inline panel with conversation thread and reply form
3. **Inline ticket form** — existing form adapted to render in the panel
4. **Updated page** — single page orchestrating the split layout
