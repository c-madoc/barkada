# Feedback & Support System — Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Build a full support ticket system with threaded conversations, file attachments, admin assignment, priority/status management, and cross-platform delivery.

**Architecture:** Three database tables (`feedback_tickets`, `feedback_messages`, `feedback_attachments`) with Supabase Storage for files. Server actions follow the existing pattern (auth guard, mutation, activity log, revalidate). Notifications use the existing pipeline. Email via Trigger.dev + Resend. Web UI at `/dashboard/support` (user) and `/admin/feedback` (admin). Mobile via You tab screens.

**Tech Stack:** Next.js 16, Supabase (Postgres + RLS + Storage + Realtime), Trigger.dev v3, Resend + React Email, Expo Router, NativeWind

**Design doc:** `docs/plans/2026-02-28-feedback-support-design.md`

---

## Task 1: Shared Types

**Files:**
- Modify: `packages/shared/src/types/index.ts`
- Modify: `packages/shared/src/index.ts`

**Step 1: Add feedback types to shared types**

Add to the end of `packages/shared/src/types/index.ts`:

```ts
// Feedback & Support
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

**Step 2: Update barrel export**

Add to `packages/shared/src/index.ts` exports:

```ts
export type {
  // ... existing exports ...
  FeedbackCategory,
  FeedbackPriority,
  FeedbackStatus,
  FeedbackTicket,
  FeedbackMessage,
  FeedbackAttachment,
} from "./types";
```

**Step 3: Update NotificationType**

In `packages/shared/src/types/index.ts`, change:

```ts
export type NotificationType = "admin" | "feedback" | "security" | "social" | "system";
```

**Step 4: Commit**

```bash
git add packages/shared/
git commit -m "feat(shared): add feedback & support types"
```

---

## Task 2: Database Migration — Tables & RLS

**Files:**
- Create: `supabase/migrations/<timestamp>_create_feedback_support.sql`

**Step 1: Create the migration**

Apply via Supabase MCP `apply_migration` with name `create_feedback_support`:

```sql
-- ============================================================
-- Feedback & Support System
-- ============================================================

-- feedback_tickets: one row per support ticket
CREATE TABLE public.feedback_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  assigned_to uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  category text NOT NULL CHECK (category IN ('bug_report', 'feature_request', 'question', 'account_issue')),
  priority text NOT NULL DEFAULT 'low' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved', 'closed')),
  subject text NOT NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  closed_at timestamptz
);

-- feedback_messages: threaded replies on tickets
CREATE TABLE public.feedback_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL REFERENCES public.feedback_tickets(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  body text NOT NULL,
  is_internal boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- feedback_attachments: files on tickets or messages
CREATE TABLE public.feedback_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL REFERENCES public.feedback_tickets(id) ON DELETE CASCADE,
  message_id uuid REFERENCES public.feedback_messages(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  file_name text NOT NULL,
  file_path text NOT NULL,
  file_size integer NOT NULL,
  content_type text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Indexes
CREATE INDEX idx_feedback_tickets_user_created ON public.feedback_tickets(user_id, created_at DESC);
CREATE INDEX idx_feedback_tickets_status_created ON public.feedback_tickets(status, created_at DESC);
CREATE INDEX idx_feedback_tickets_assigned_status ON public.feedback_tickets(assigned_to, status);
CREATE INDEX idx_feedback_tickets_priority_status ON public.feedback_tickets(priority, status);
CREATE INDEX idx_feedback_messages_ticket_created ON public.feedback_messages(ticket_id, created_at);
CREATE INDEX idx_feedback_attachments_ticket ON public.feedback_attachments(ticket_id);

-- updated_at trigger
CREATE TRIGGER set_feedback_tickets_updated_at
  BEFORE UPDATE ON public.feedback_tickets
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- ============================================================
-- RLS
-- ============================================================
ALTER TABLE public.feedback_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feedback_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feedback_attachments ENABLE ROW LEVEL SECURITY;

-- Tickets: users see own, admins see all
CREATE POLICY "Users can view own tickets"
  ON public.feedback_tickets FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());

CREATE POLICY "Users can create tickets"
  ON public.feedback_tickets FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Users can update own tickets (reopen)"
  ON public.feedback_tickets FOR UPDATE TO authenticated
  USING (user_id = auth.uid() AND status = 'resolved')
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Admins can update any ticket"
  ON public.feedback_tickets FOR UPDATE TO authenticated
  USING (public.is_admin());

-- Messages: users see non-internal on own tickets, admins see all
CREATE POLICY "Users can view messages on own tickets"
  ON public.feedback_messages FOR SELECT TO authenticated
  USING (
    (is_internal = false AND EXISTS (
      SELECT 1 FROM public.feedback_tickets t WHERE t.id = ticket_id AND t.user_id = auth.uid()
    ))
    OR public.is_admin()
  );

CREATE POLICY "Users can add messages to own tickets"
  ON public.feedback_messages FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND is_internal = false
    AND EXISTS (
      SELECT 1 FROM public.feedback_tickets t WHERE t.id = ticket_id AND t.user_id = auth.uid()
    )
  );

CREATE POLICY "Admins can add messages to any ticket"
  ON public.feedback_messages FOR INSERT TO authenticated
  WITH CHECK (public.is_admin() AND user_id = auth.uid());

-- Attachments: users see on own tickets, admins see all
CREATE POLICY "Users can view attachments on own tickets"
  ON public.feedback_attachments FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.feedback_tickets t WHERE t.id = ticket_id AND t.user_id = auth.uid()
    )
    OR public.is_admin()
  );

CREATE POLICY "Users can add attachments to own tickets"
  ON public.feedback_attachments FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.feedback_tickets t WHERE t.id = ticket_id AND t.user_id = auth.uid()
    )
  );

CREATE POLICY "Admins can add attachments to any ticket"
  ON public.feedback_attachments FOR INSERT TO authenticated
  WITH CHECK (public.is_admin() AND user_id = auth.uid());

-- ============================================================
-- Feature flag
-- ============================================================
INSERT INTO public.app_settings (key, value)
VALUES ('feedback_enabled', 'true')
ON CONFLICT (key) DO NOTHING;
```

**Step 2: Verify migration applied**

Run: `SELECT count(*) FROM information_schema.tables WHERE table_name LIKE 'feedback_%';`
Expected: 3

**Step 3: Commit**

```bash
git add supabase/migrations/
git commit -m "feat(db): add feedback_tickets, feedback_messages, feedback_attachments tables"
```

---

## Task 3: Database Migration — Storage Bucket

**Files:**
- Create: `supabase/migrations/<timestamp>_create_feedback_storage.sql`

**Step 1: Create storage bucket migration**

Apply via Supabase MCP `apply_migration` with name `create_feedback_storage`:

```sql
-- Create feedback-attachments storage bucket
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'feedback-attachments',
  'feedback-attachments',
  false,
  10485760, -- 10MB
  ARRAY['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'application/pdf', 'text/plain', 'application/zip']
);

-- Users can upload to their own ticket folders
CREATE POLICY "Users can upload feedback attachments"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'feedback-attachments'
    AND (storage.foldername(name))[1] IN (
      SELECT id::text FROM public.feedback_tickets WHERE user_id = auth.uid()
    )
  );

-- Users can view attachments on their own tickets
CREATE POLICY "Users can view own feedback attachments"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'feedback-attachments'
    AND (
      (storage.foldername(name))[1] IN (
        SELECT id::text FROM public.feedback_tickets WHERE user_id = auth.uid()
      )
      OR public.is_admin()
    )
  );

-- Admins can upload to any ticket folder
CREATE POLICY "Admins can upload feedback attachments"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'feedback-attachments'
    AND public.is_admin()
  );

-- Admins can delete attachments
CREATE POLICY "Admins can delete feedback attachments"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'feedback-attachments'
    AND public.is_admin()
  );
```

**Step 2: Commit**

```bash
git add supabase/migrations/
git commit -m "feat(db): add feedback-attachments storage bucket with RLS"
```

---

## Task 4: Web — Server Actions (User)

**Files:**
- Create: `apps/web/src/features/feedback/actions.ts`

**Step 1: Create user-facing server actions**

Create `apps/web/src/features/feedback/actions.ts` with these actions:

- `createTicket(formData)` — validates fields, inserts ticket, uploads attachments to storage, inserts attachment records, logs activity, notifies all admins (+ email if urgent), revalidates paths
- `addMessage(formData)` — validates auth + ownership, inserts message, optionally uploads attachments, notifies assigned admin (or all admins if unassigned), revalidates
- `getMyTickets()` — queries user's tickets ordered by `created_at DESC`, returns with latest message preview
- `getTicketDetail(ticketId)` — queries ticket + messages (non-internal via RLS) + attachments, verifies ownership
- `reopenTicket(ticketId)` — updates status to `open` on own resolved ticket, logs activity, notifies assigned admin

Follow exact patterns from `apps/web/src/features/invites/actions.ts`:
- `"use server"` directive
- `createClient()` from `@/lib/supabase/server`
- `supabase.auth.getUser()` for auth
- Return `{ error: string }` or `{ success: true }`
- `logActivity()` from `@/features/activity/helpers`
- `revalidatePath()` after mutations
- `createNotification()` from `@/features/notifications/actions`

**Step 2: Commit**

```bash
git add apps/web/src/features/feedback/
git commit -m "feat(web): add feedback user server actions"
```

---

## Task 5: Web — Server Actions (Admin)

**Files:**
- Create: `apps/web/src/features/feedback/admin-actions.ts`

**Step 1: Create admin server actions**

Create `apps/web/src/features/feedback/admin-actions.ts` with:

- `getAllTickets(filters?)` — queries all tickets with optional filters (status, category, priority, assigned_to), paginated, includes submitter profile (first_name, last_name) and assignee profile via joins
- `getAdminTicketDetail(ticketId)` — full ticket with ALL messages (including internal), attachments, submitter info
- `addAdminMessage(formData)` — admin reply (public or internal). If public: notifies user via in-app + triggers email task. If internal: no notification. Logs activity.
- `updateTicketStatus(ticketId, status)` — requires admin. Sets `resolved_at` when resolving, `closed_at` when closing. Notifies user. Logs activity.
- `assignTicket(ticketId, adminId)` — requires admin. Notifies the assigned admin. Logs activity.
- `updateTicketPriority(ticketId, priority)` — requires admin. Logs activity.

All admin actions use `requireAdmin()` guard pattern. Check `apps/web/src/features/auth/roles.ts` for the exact import.

**Step 2: Commit**

```bash
git add apps/web/src/features/feedback/
git commit -m "feat(web): add feedback admin server actions"
```

---

## Task 6: Trigger.dev Email Tasks + Templates

**Files:**
- Create: `trigger/send-feedback-reply-email.ts`
- Create: `trigger/send-feedback-urgent-email.ts`
- Create: `apps/web/src/emails/feedback-reply.tsx`
- Create: `apps/web/src/emails/feedback-urgent.tsx`

**Step 1: Create email templates**

Follow the exact pattern from `apps/web/src/emails/invite.tsx`:
- Import `{ Heading, Text, Button, Section }` from `@react-email/components`
- Import `{ EmailLayout }` from `./components/layout`
- Import `{ APP_NAME }` from `@procraft/shared`
- Use inline style objects (not Tailwind)

`feedback-reply.tsx` — "You have a reply on: [subject]" with the message body text, a "View Ticket" button linking to `/dashboard/support/[id]`

`feedback-urgent.tsx` — "Urgent support ticket: [subject]" with category, priority badge, body preview, and a "View in Admin" button linking to `/admin/feedback`

**Step 2: Create Trigger.dev tasks**

Follow the exact pattern from `trigger/send-invite-email.ts`:
- `task()` from `@trigger.dev/sdk`
- `Resend` client with `process.env.RESEND_API_KEY`
- Retry config: `{ maxAttempts: 3, factor: 2, minTimeoutInMs: 1000, maxTimeoutInMs: 10000 }`
- Import React Email component from `../apps/web/src/emails/...`

`send-feedback-reply-email` — payload: `{ recipientEmail, ticketId, ticketSubject, replyBody }`
`send-feedback-urgent-email` — payload: `{ adminEmails: string[], ticketId, ticketSubject, ticketBody, category }`

**Step 3: Commit**

```bash
git add trigger/ apps/web/src/emails/
git commit -m "feat: add feedback email templates and Trigger.dev tasks"
```

---

## Task 7: Web — Navigation Updates

**Files:**
- Modify: `apps/web/src/lib/nav.ts`
- Modify: `apps/web/src/components/app-sidebar.tsx`
- Modify: `apps/web/src/components/mobile-nav.tsx`

**Step 1: Add routes to nav config**

In `apps/web/src/lib/nav.ts`:

1. Add `LifeBuoy` and `MessageSquare` to lucide imports (Support = LifeBuoy for user, MessageSquare for admin)
2. Add to `adminNavItems` (before Testing): `{ title: "Support", href: "/admin/feedback", icon: MessageSquare }`
3. Add to `pageRoutes`:
   - `"/dashboard/support"`: `{ title: "Support", description: "Get help or track your requests" }`
   - `"/admin/feedback"`: `{ title: "Support Tickets", description: "Manage support tickets" }`

**Step 2: Add "Support" to sidebar**

In `apps/web/src/components/app-sidebar.tsx`:

1. Add `LifeBuoy` to lucide imports
2. Below the Changelog `<div>` section (line ~166-182), add a matching "Support" section:

```tsx
{/* Support — below changelog */}
<div className="px-2 pb-1">
  <SidebarMenu>
    <SidebarMenuItem>
      <SidebarMenuButton asChild tooltip="Support" className="px-0" isActive={pathname === "/dashboard/support" || pathname.startsWith("/dashboard/support/")}>
        <Link href="/dashboard/support">
          <div className="flex w-10 shrink-0 items-center justify-center">
            <LifeBuoy className="size-4" />
          </div>
          <span>Support</span>
        </Link>
      </SidebarMenuButton>
    </SidebarMenuItem>
  </SidebarMenu>
</div>
```

**Step 3: Add "Support" to mobile nav**

In `apps/web/src/components/mobile-nav.tsx`:

1. Add `LifeBuoy` to lucide imports
2. Below the Changelog `<Link>` (line ~195-209), add a matching Support link:

```tsx
<Link
  href="/dashboard/support"
  onClick={() => setOpenMobile(false)}
  className={`flex h-12 items-center gap-3 rounded-md px-3 text-base transition-colors ${
    pathname === "/dashboard/support" || pathname.startsWith("/dashboard/support/")
      ? "bg-accent text-accent-foreground font-medium"
      : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
  }`}
>
  <LifeBuoy className="size-5" />
  <span>Support</span>
</Link>
```

**Step 4: Commit**

```bash
git add apps/web/src/lib/nav.ts apps/web/src/components/app-sidebar.tsx apps/web/src/components/mobile-nav.tsx
git commit -m "feat(web): add Support to sidebar, mobile nav, and admin nav"
```

---

## Task 8: Web — Feature Settings Toggle

**Files:**
- Modify: `apps/web/src/app/(dashboard)/admin/settings/features/page.tsx`
- Modify: `apps/web/src/features/admin/components/feature-settings-form.tsx`

**Step 1: Add feedback_enabled to features page**

In `page.tsx`, add `"feedback_enabled"` to the `getAppSettings()` array and pass it to the form.

In `feature-settings-form.tsx`:
1. Add `feedback_enabled: boolean` to the `settings` interface
2. Add to `featureOptions` array:

```ts
{
  key: "feedback_enabled" as const,
  label: "Support & feedback",
  description: "Allow users to submit support tickets and feedback.",
},
```

**Step 2: Commit**

```bash
git add apps/web/src/app/(dashboard)/admin/settings/features/ apps/web/src/features/admin/components/
git commit -m "feat(web): add feedback_enabled toggle to admin feature settings"
```

---

## Task 9: Web — User Pages (Support Center)

**Files:**
- Create: `apps/web/src/app/(dashboard)/dashboard/support/page.tsx`
- Create: `apps/web/src/app/(dashboard)/dashboard/support/new/page.tsx`
- Create: `apps/web/src/app/(dashboard)/dashboard/support/[id]/page.tsx`
- Create: `apps/web/src/features/feedback/components/ticket-list.tsx`
- Create: `apps/web/src/features/feedback/components/ticket-form.tsx`
- Create: `apps/web/src/features/feedback/components/ticket-detail.tsx`
- Create: `apps/web/src/features/feedback/components/ticket-conversation.tsx`
- Create: `apps/web/src/features/feedback/components/attachment-upload.tsx`

**Step 1: Create support list page**

`/dashboard/support/page.tsx` — Server component. Calls `getMyTickets()`. Renders page header (hidden on mobile), "New Ticket" button, and `<TicketList>` component. Follow the dashboard page template from `apps/web/src/app/CLAUDE.md`.

**Step 2: Create ticket list component**

`ticket-list.tsx` — Client component. Table/card list showing: subject, category badge, priority badge, status badge, last updated (relative time). Click navigates to `/dashboard/support/[id]`. Empty state when no tickets.

Badge color mappings:
- Category: `bug_report`=destructive, `feature_request`=default, `question`=secondary, `account_issue`=warning
- Priority: `low`=secondary, `medium`=default, `high`=warning, `urgent`=destructive
- Status: `open`=default, `in_progress`=warning, `resolved`=success (use green), `closed`=secondary

**Step 3: Create new ticket page**

`/dashboard/support/new/page.tsx` — Server component rendering `<TicketForm>`.

`ticket-form.tsx` — Client component. Form with:
- Category: Select dropdown (Bug Report, Feature Request, Question, Account Issue)
- Priority: Select dropdown (Low, Medium, High, Urgent) — default Low
- Subject: Input
- Description: Textarea (plain text)
- Attachments: `<AttachmentUpload>` component
- Submit button with loading state ("Submitting...")

On success: redirect to `/dashboard/support` with toast.

**Step 4: Create attachment upload component**

`attachment-upload.tsx` — Client component. Drag-and-drop zone + file picker button. Shows selected files as removable chips with name + size. Validates: max 10MB per file, allowed types (images, PDF, text, zip). Does NOT upload on select — returns `File[]` to parent for upload on form submit.

**Step 5: Create ticket detail page**

`/dashboard/support/[id]/page.tsx` — Server component. Calls `getTicketDetail(id)`. Renders ticket header + `<TicketConversation>` + reply form.

`ticket-detail.tsx` — Ticket header showing subject, badges (category, priority, status), created date, assigned admin name if any. "Reopen" button shown when status is `resolved`.

`ticket-conversation.tsx` — Chronological message thread. Each message shows: avatar, author name, "You"/"Support" label, timestamp, message body. Attachments shown inline (images) or as download links (files). Reply form at bottom with textarea + attachment upload.

**Step 6: Commit**

```bash
git add apps/web/src/app/(dashboard)/dashboard/support/ apps/web/src/features/feedback/components/
git commit -m "feat(web): add user support pages (list, new ticket, detail)"
```

---

## Task 10: Web — Admin Pages

**Files:**
- Create: `apps/web/src/app/(dashboard)/admin/feedback/page.tsx`
- Create: `apps/web/src/features/feedback/components/admin-ticket-table.tsx`
- Create: `apps/web/src/features/feedback/components/admin-ticket-detail.tsx`

**Step 1: Create admin feedback page**

`/admin/feedback/page.tsx` — Server component. Calls `getAllTickets(searchParams)`. Renders page header + filter bar + `<AdminTicketTable>`.

**Step 2: Create admin ticket table**

`admin-ticket-table.tsx` — Client component. Features:
- Filter bar: status pills, category pills, priority pills, assigned-to select
- Search input for subject/description
- Data table: subject, submitter name, category badge, priority badge, status badge, assigned admin, created date
- Click opens detail panel (40/60 split on desktop like changelog admin, or navigate on mobile)
- Quick-assign dropdown in table rows

**Step 3: Create admin ticket detail panel**

`admin-ticket-detail.tsx` — Shows everything the user detail does PLUS:
- Internal notes with distinct styling (amber/yellow background, "Internal" label)
- Reply composer with toggle: "Public reply" (default) / "Internal note"
- Status change dropdown (Open / In Progress / Resolved / Closed)
- Priority change dropdown
- Assign-to dropdown (list of admin users, fetched from profiles where role = admin)
- Attachment upload for admin replies

**Step 4: Commit**

```bash
git add apps/web/src/app/(dashboard)/admin/feedback/ apps/web/src/features/feedback/components/
git commit -m "feat(web): add admin feedback management pages"
```

---

## Task 11: Web — Feature CLAUDE.md

**Files:**
- Create: `apps/web/src/features/feedback/CLAUDE.md`

**Step 1: Write contextual docs**

Document the feature architecture, file listing, database tables, notification flows, authorization rules, and key patterns. Follow the format of `apps/web/src/features/invites/CLAUDE.md` and `apps/web/src/features/notifications/CLAUDE.md`.

**Step 2: Commit**

```bash
git add apps/web/src/features/feedback/CLAUDE.md
git commit -m "docs: add feedback feature CLAUDE.md"
```

---

## Task 12: Mobile — Support Screens

**Files:**
- Create: `apps/mobile/app/(app)/(tabs)/you/feedback.tsx` (ticket list)
- Create: `apps/mobile/app/(app)/(tabs)/you/feedback-new.tsx` (new ticket form)
- Create: `apps/mobile/app/(app)/(tabs)/you/feedback-detail.tsx` (ticket detail + conversation)
- Modify: `apps/mobile/app/(app)/(tabs)/you/index.tsx` (add menu item)

**Step 1: Add "Support" to You tab**

In `apps/mobile/app/(app)/(tabs)/you/index.tsx`, add to the "App" `<SettingsGroup>` section (after "What's New"):

```tsx
<SettingsRow
  icon="life-buoy"
  label="Support"
  onPress={() => router.push("/(app)/(tabs)/you/feedback")}
/>
```

**Step 2: Create ticket list screen**

`feedback.tsx` — FlatList of user's tickets. Pull-to-refresh. Each item shows subject, category badge, priority badge, status badge, relative timestamp. Header button for "New Ticket" (navigates to `feedback-new`). Tap item navigates to `feedback-detail`. Empty state when no tickets.

Follow pattern from existing mobile screens:
- `ScreenLayout` wrapper with `PageHeader` or `ScreenHeader`
- Direct Supabase queries (not server actions — mobile doesn't use Next.js)
- `useAuth()` for user context
- `useThemeColor()` for native color props

**Step 3: Create new ticket screen**

`feedback-new.tsx` — Form with category picker (using a simple select/picker pattern), priority picker, subject input, body multiline input, image/file picker (Expo ImagePicker + DocumentPicker). Submit button in header or bottom. On success: navigate back to list with Alert.

**Step 4: Create ticket detail screen**

`feedback-detail.tsx` — Ticket header with badges. ScrollView/FlatList conversation thread. Each message: author indicator (You/Support), body text, timestamp. Attachments displayed inline (images) or as tappable links. Reply input at bottom with KeyboardAvoidingView. "Reopen" button if resolved.

**Step 5: Commit**

```bash
git add apps/mobile/app/(app)/(tabs)/you/
git commit -m "feat(mobile): add support screens (list, new ticket, detail)"
```

---

## Task 13: Root CLAUDE.md + Roadmap Update

**Files:**
- Modify: `CLAUDE.md` (root)
- Modify: `docs/2026-02-26-future-features-roadmap.md`

**Step 1: Add Feedback & Support section to root CLAUDE.md**

Add a section following the pattern of the existing "Notifications", "Invites", "Changelog" sections:

```markdown
## Feedback & Support

Full support ticket system with threaded conversations:

- **Database:** `feedback_tickets`, `feedback_messages`, `feedback_attachments` tables. File uploads in `feedback-attachments` storage bucket.
- **User UI (Web):** `/dashboard/support` — "Support" link in sidebar below Changelog. Submit tickets, view history, threaded conversation, file attachments.
- **User UI (Mobile):** You tab -> "Support" screen. Full ticket lifecycle (list, create, detail, reply).
- **Admin UI:** `/admin/feedback` — All tickets with filters, assignment, status/priority management, internal notes, split-panel detail view.
- **Categories:** `bug_report`, `feature_request`, `question`, `account_issue`
- **Priority:** `low`, `medium`, `high`, `urgent`
- **Status:** `open`, `in_progress`, `resolved`, `closed`
- **Notifications:** New tickets notify admins. Admin replies notify users (in-app + email). Urgent tickets trigger admin email.
- **Email:** Trigger.dev tasks `send-feedback-reply-email` and `send-feedback-urgent-email` via Resend + React Email
- **Feature flag:** `feedback_enabled` in `app_settings` (admin toggle in Settings > Features)
- **Shared types:** `FeedbackTicket`, `FeedbackMessage`, `FeedbackAttachment`, `FeedbackCategory`, `FeedbackPriority`, `FeedbackStatus` in `@procraft/shared`
- **Feature docs:** `apps/web/src/features/feedback/CLAUDE.md`
```

**Step 2: Update roadmap**

In `docs/2026-02-26-future-features-roadmap.md`, change:
```
### 3. Feedback / Support System
**Status:** Not started
```
to:
```
### 3. Feedback / Support System
**Status:** Complete ✅
```

**Step 3: Commit**

```bash
git add CLAUDE.md docs/2026-02-26-future-features-roadmap.md
git commit -m "docs: add feedback & support system to root CLAUDE.md and mark roadmap complete"
```

---

## Task 14: Run Advisors + Final Verification

**Step 1: Run security advisors**

Use Supabase MCP `get_advisors` with type `security` to check for missing RLS policies or other issues.

**Step 2: Run performance advisors**

Use Supabase MCP `get_advisors` with type `performance` to check for missing indexes.

**Step 3: Build check**

Run: `npm run build:web`
Expected: Clean build with no type errors.

**Step 4: Verify all pages load**

Start dev server and manually verify:
- `/dashboard/support` loads
- `/dashboard/support/new` loads
- `/admin/feedback` loads
- Feature toggle works in `/admin/settings/features`
- Sidebar shows "Support" below "Changelog"

**Step 5: Final commit if any fixes needed**

```bash
git add -A
git commit -m "fix: address advisor recommendations for feedback system"
```
