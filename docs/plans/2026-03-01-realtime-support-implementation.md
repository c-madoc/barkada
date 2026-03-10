# Real-Time Support Centre Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Enable real-time updates across the entire support centre so admin and user views update live when tickets change, messages arrive, or status/priority/assignment is modified.

**Architecture:** Subscribe to Supabase `postgres_changes` on `feedback_tickets`, `feedback_messages`, and `feedback_attachments`. Use the refresh-on-change pattern (like `admin-invite-realtime.tsx`) — on any relevant change, call existing `fetchTickets()` / detail-fetch callbacks rather than patching state from raw payloads. Two hooks: one for admin, one for user, each accepting callbacks from their parent table component.

**Tech Stack:** Supabase Realtime (`postgres_changes`), React hooks, existing server actions

---

### Task 1: Database Migration — Add Feedback Tables to Realtime Publication

**Files:**
- Create: `supabase/migrations/<timestamp>_add_feedback_realtime.sql` (via `apply_migration` MCP tool)

**Step 1: Apply migration**

Use the Supabase MCP `apply_migration` tool with name `add_feedback_realtime` and this SQL:

```sql
-- Enable REPLICA IDENTITY FULL on feedback tables so UPDATE events
-- include all columns (needed for row-level filters and old payload).
ALTER TABLE public.feedback_tickets REPLICA IDENTITY FULL;
ALTER TABLE public.feedback_messages REPLICA IDENTITY FULL;

-- Add feedback tables to the Realtime publication.
ALTER PUBLICATION supabase_realtime ADD TABLE public.feedback_tickets;
ALTER PUBLICATION supabase_realtime ADD TABLE public.feedback_messages;
ALTER PUBLICATION supabase_realtime ADD TABLE public.feedback_attachments;
```

**Step 2: Verify**

Use the Supabase MCP `execute_sql` tool:

```sql
SELECT tablename FROM pg_publication_tables WHERE pubname = 'supabase_realtime' ORDER BY tablename;
```

Expected: `feedback_attachments`, `feedback_messages`, `feedback_tickets` all appear in the list alongside existing tables (`activity_log`, `announcements`, `changelog_items`, `changelog_versions`, `invites`, `notifications`, `profiles`).

**Step 3: Commit**

```bash
git add supabase/migrations/
git commit -m "feat: add feedback tables to Supabase Realtime publication"
```

---

### Task 2: Create Admin Support Realtime Hook

**Files:**
- Create: `apps/web/src/features/feedback/use-admin-support-realtime.ts`

**Step 1: Create the hook file**

This hook follows the `admin-invite-realtime.tsx` pattern — `cancelled` flag, auth-before-subscribe, callback-based. It is NOT a singleton (rendered once per admin page). It accepts `selectedTicketId` so it can trigger detail refreshes when the currently-viewed ticket changes.

```ts
"use client";

import { useEffect, useRef } from "react";
import { createClient } from "@/lib/supabase/client";

const supabase = createClient();

interface UseAdminSupportRealtimeOptions {
  selectedTicketId: string | null;
  onTicketsChange: () => void;
  onDetailChange: () => void;
}

/**
 * Subscribes to feedback_tickets and feedback_messages changes via
 * Supabase Realtime. Calls onTicketsChange() on any ticket list change,
 * and onDetailChange() when the currently selected ticket is affected.
 *
 * Follows the auth-before-subscribe pattern required by @supabase/ssr.
 */
export function useAdminSupportRealtime({
  selectedTicketId,
  onTicketsChange,
  onDetailChange,
}: UseAdminSupportRealtimeOptions) {
  // Use refs so the callbacks inside the realtime handler always see
  // the latest values without re-subscribing on every render.
  const selectedTicketIdRef = useRef(selectedTicketId);
  selectedTicketIdRef.current = selectedTicketId;

  const onTicketsChangeRef = useRef(onTicketsChange);
  onTicketsChangeRef.current = onTicketsChange;

  const onDetailChangeRef = useRef(onDetailChange);
  onDetailChangeRef.current = onDetailChange;

  useEffect(() => {
    let cancelled = false;
    let cleanup: (() => void) | undefined;

    async function setup() {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session || cancelled) return;

      const channel = supabase
        .channel(`admin-support:${Date.now()}`)
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "feedback_tickets",
          },
          () => {
            if (cancelled) return;
            onTicketsChangeRef.current();
          }
        )
        .on(
          "postgres_changes",
          {
            event: "UPDATE",
            schema: "public",
            table: "feedback_tickets",
          },
          (payload) => {
            if (cancelled) return;
            onTicketsChangeRef.current();
            // If the updated ticket is the one currently selected, refresh detail
            if (
              selectedTicketIdRef.current &&
              (payload.new as { id?: string })?.id ===
                selectedTicketIdRef.current
            ) {
              onDetailChangeRef.current();
            }
          }
        )
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "feedback_messages",
          },
          (payload) => {
            if (cancelled) return;
            // A new message means the ticket list preview may have changed
            onTicketsChangeRef.current();
            // If this message belongs to the selected ticket, refresh detail
            if (
              selectedTicketIdRef.current &&
              (payload.new as { ticket_id?: string })?.ticket_id ===
                selectedTicketIdRef.current
            ) {
              onDetailChangeRef.current();
            }
          }
        )
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "feedback_attachments",
          },
          (payload) => {
            if (cancelled) return;
            // If this attachment belongs to the selected ticket, refresh detail
            if (
              selectedTicketIdRef.current &&
              (payload.new as { ticket_id?: string })?.ticket_id ===
                selectedTicketIdRef.current
            ) {
              onDetailChangeRef.current();
            }
          }
        )
        .subscribe((status, err) => {
          if (err) {
            console.error("[admin-support] Realtime subscription error:", err);
          }
        });

      if (!cancelled) {
        cleanup = () => {
          supabase.removeChannel(channel);
        };
      } else {
        supabase.removeChannel(channel);
      }
    }

    setup();

    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, []);
}
```

**Step 2: Commit**

```bash
git add apps/web/src/features/feedback/use-admin-support-realtime.ts
git commit -m "feat: add admin support realtime hook"
```

---

### Task 3: Create User Support Realtime Hook

**Files:**
- Create: `apps/web/src/features/feedback/use-user-support-realtime.ts`

**Step 1: Create the hook file**

Same pattern as the admin hook but with a `user_id` filter on tickets (users only see their own). Messages can't be filtered by ownership at the Supabase level (no `user_id` FK on messages that maps to "tickets this user owns"), so we subscribe to all message INSERTs and filter client-side by checking if the message's `ticket_id` matches the selected ticket.

```ts
"use client";

import { useEffect, useRef } from "react";
import { createClient } from "@/lib/supabase/client";

const supabase = createClient();

interface UseUserSupportRealtimeOptions {
  userId: string;
  selectedTicketId: string | null;
  onTicketsChange: () => void;
  onDetailChange: () => void;
}

/**
 * Subscribes to feedback changes relevant to a specific user.
 * Tickets are filtered by user_id. Messages trigger detail refresh
 * only when they match the currently selected ticket.
 *
 * Follows the auth-before-subscribe pattern required by @supabase/ssr.
 */
export function useUserSupportRealtime({
  userId,
  selectedTicketId,
  onTicketsChange,
  onDetailChange,
}: UseUserSupportRealtimeOptions) {
  const selectedTicketIdRef = useRef(selectedTicketId);
  selectedTicketIdRef.current = selectedTicketId;

  const onTicketsChangeRef = useRef(onTicketsChange);
  onTicketsChangeRef.current = onTicketsChange;

  const onDetailChangeRef = useRef(onDetailChange);
  onDetailChangeRef.current = onDetailChange;

  useEffect(() => {
    let cancelled = false;
    let cleanup: (() => void) | undefined;

    async function setup() {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session || cancelled) return;

      const channel = supabase
        .channel(`user-support:${userId}:${Date.now()}`)
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "feedback_tickets",
            filter: `user_id=eq.${userId}`,
          },
          () => {
            if (cancelled) return;
            onTicketsChangeRef.current();
          }
        )
        .on(
          "postgres_changes",
          {
            event: "UPDATE",
            schema: "public",
            table: "feedback_tickets",
            filter: `user_id=eq.${userId}`,
          },
          (payload) => {
            if (cancelled) return;
            onTicketsChangeRef.current();
            if (
              selectedTicketIdRef.current &&
              (payload.new as { id?: string })?.id ===
                selectedTicketIdRef.current
            ) {
              onDetailChangeRef.current();
            }
          }
        )
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "feedback_messages",
          },
          (payload) => {
            if (cancelled) return;
            const ticketId = (payload.new as { ticket_id?: string })
              ?.ticket_id;
            if (!ticketId) return;
            // Always refresh the list — a new message may update preview text
            onTicketsChangeRef.current();
            // If this message belongs to the selected ticket, refresh detail
            if (
              selectedTicketIdRef.current &&
              ticketId === selectedTicketIdRef.current
            ) {
              onDetailChangeRef.current();
            }
          }
        )
        .subscribe((status, err) => {
          if (err) {
            console.error("[user-support] Realtime subscription error:", err);
          }
        });

      if (!cancelled) {
        cleanup = () => {
          supabase.removeChannel(channel);
        };
      } else {
        supabase.removeChannel(channel);
      }
    }

    setup();

    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, [userId]);
}
```

**Step 2: Commit**

```bash
git add apps/web/src/features/feedback/use-user-support-realtime.ts
git commit -m "feat: add user support realtime hook"
```

---

### Task 4: Wire Admin Hook into AdminTicketTable

**Files:**
- Modify: `apps/web/src/features/feedback/components/admin-ticket-table.tsx`

**Step 1: Add import and hook call**

At the top of `admin-ticket-table.tsx`, add the import:

```ts
import { useAdminSupportRealtime } from "@/features/feedback/use-admin-support-realtime";
```

Inside the `AdminTicketTable` component, after the existing state declarations and before the `return`, add the hook call:

```ts
// Real-time updates — refetch list and detail on any ticket/message change
useAdminSupportRealtime({
  selectedTicketId,
  onTicketsChange: fetchTickets,
  onDetailChange: () => {
    if (selectedTicketId) {
      startDetailTransition(async () => {
        const result = await getAdminTicketDetail(selectedTicketId);
        if (!("error" in result)) setDetailData(result);
      });
    }
  },
});
```

Place this after the `fetchTickets` callback is defined (around line 141) and after `selectedTicketId` is available (it's declared at line 96). A good location is right after the `handleDetailUpdate` function (around line 169), just before the filter handlers.

Note: `onTicketsChange` gets the `fetchTickets` function which already uses current filter state via the `useCallback` closure. `onDetailChange` refetches only the detail panel for the selected ticket.

**Step 2: Commit**

```bash
git add apps/web/src/features/feedback/components/admin-ticket-table.tsx
git commit -m "feat: wire realtime into admin support ticket table"
```

---

### Task 5: Wire User Hook into UserTicketTable

**Files:**
- Modify: `apps/web/src/features/feedback/components/user-ticket-table.tsx`
- Modify: `apps/web/src/app/(dashboard)/dashboard/support/page.tsx`

**Step 1: Pass userId to UserTicketTable**

The user hook needs the authenticated user's ID to filter ticket subscriptions. The server component page already has access to auth. Modify `page.tsx` to pass the userId:

In `apps/web/src/app/(dashboard)/dashboard/support/page.tsx`, add auth and pass userId:

```tsx
import { createClient } from "@/lib/supabase/server";
import { getMyTickets } from "@/features/feedback/actions";
import { UserTicketTable } from "@/features/feedback/components/user-ticket-table";

export default async function SupportPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const result = await getMyTickets();

  return (
    <UserTicketTable
      userId={user!.id}
      initialTickets={result.tickets}
      initialTotalCount={result.totalCount}
      initialPage={result.page}
    />
  );
}
```

**Step 2: Update UserTicketTable props and add hook**

In `user-ticket-table.tsx`:

Add the import at the top:

```ts
import { useUserSupportRealtime } from "@/features/feedback/use-user-support-realtime";
```

Add `userId` to the props interface:

```ts
interface UserTicketTableProps {
  userId: string;
  initialTickets: TicketWithPreview[];
  initialTotalCount: number;
  initialPage: number;
}
```

Update the destructured props:

```ts
export function UserTicketTable({
  userId,
  initialTickets,
  initialTotalCount,
  initialPage,
}: UserTicketTableProps) {
```

Derive `selectedTicketId` from `panelView` for the hook:

```ts
const selectedTicketId =
  panelView.kind === "detail" ? panelView.ticketId : null;
```

Add the hook call after `handleDetailUpdate` (around line 164), before the filter handlers:

```ts
// Real-time updates
useUserSupportRealtime({
  userId,
  selectedTicketId,
  onTicketsChange: fetchTickets,
  onDetailChange: () => {
    if (panelView.kind === "detail") {
      startDetailTransition(async () => {
        const result = await getTicketDetail(panelView.ticketId);
        if (!("error" in result)) setDetailData(result);
      });
    }
  },
});
```

**Step 3: Commit**

```bash
git add apps/web/src/features/feedback/components/user-ticket-table.tsx apps/web/src/app/(dashboard)/dashboard/support/page.tsx
git commit -m "feat: wire realtime into user support ticket table"
```

---

### Task 6: Update Feature Documentation

**Files:**
- Modify: `apps/web/src/features/feedback/CLAUDE.md`

**Step 1: Add realtime section to CLAUDE.md**

Add a `## Realtime` section to the feedback CLAUDE.md documenting the two hooks, the migration, and the pattern used. Also add the hook files to the Key Files section.

Add to Key Files:

```
- `use-admin-support-realtime.ts` — Admin Realtime hook: subscribes to all ticket/message changes, calls callbacks for list + detail refresh
- `use-user-support-realtime.ts` — User Realtime hook: subscribes to user's ticket changes + all message INSERTs, calls callbacks for list + detail refresh
```

Add new section:

```markdown
## Realtime

Both admin and user support pages receive live updates via Supabase Realtime `postgres_changes` subscriptions.

**Tables in publication:** `feedback_tickets` (REPLICA IDENTITY FULL), `feedback_messages` (REPLICA IDENTITY FULL), `feedback_attachments`

**Pattern:** Refresh-on-change — hooks call parent callbacks to refetch data via existing server actions rather than patching state from raw payloads. This avoids reconstructing complex joined data (submitter names, assignee names, message authors, attachments).

**Hooks:**
- `use-admin-support-realtime.ts` — Subscribes to all ticket INSERT/UPDATE + message INSERT (no filter, admin sees everything). Triggers list refetch + detail refetch when selected ticket is affected.
- `use-user-support-realtime.ts` — Subscribes to ticket INSERT/UPDATE filtered by `user_id` + all message INSERT (filtered client-side by `ticket_id`). Same dual callback pattern.

Both hooks follow the `cancelled` flag + auth-before-subscribe pattern. Use refs for callbacks and `selectedTicketId` to avoid re-subscribing on every render.
```

**Step 2: Commit**

```bash
git add apps/web/src/features/feedback/CLAUDE.md
git commit -m "docs: add realtime section to feedback feature docs"
```
