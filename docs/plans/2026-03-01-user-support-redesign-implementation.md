# User Support Page Redesign — Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Redesign the user-facing `/dashboard/support` page to use a 40/60 split panel layout with filters (matching admin), inline new-ticket form in the panel, and use mobile drawers (not page navigation) for both user and admin support pages.

**Architecture:** Replace the current simple card list + separate pages with a single orchestrator component (`UserTicketTable`) that mirrors `AdminTicketTable`'s split-panel pattern. Add filter/pagination params to `getMyTickets()`. On mobile, use Drawer for ticket detail and new-ticket form on both admin and user pages. Reuse shared badge components from `feedback-badges.tsx` and the existing `AttachmentUpload`, `TicketConversation`, and `TicketDetail` components.

**Tech Stack:** Next.js 16 (App Router), React 19, ShadCN UI (Table, Select, Button, Badge, Drawer, Separator, Input, Textarea), Supabase, Sonner toasts

---

### Task 1: Update `getMyTickets()` to support filters and pagination

**Files:**
- Modify: `apps/web/src/features/feedback/actions.ts:283-325`

**Step 1: Update the `getMyTickets` function signature and body**

Replace the current `getMyTickets()` (lines 283-325) with a version that accepts optional filters:

```ts
// ---------------------------------------------------------------------------
// 3. getMyTickets
// ---------------------------------------------------------------------------

interface MyTicketFilters {
  status?: string;
  category?: string;
  priority?: string;
  search?: string;
  page?: number;
}

const MY_TICKETS_PAGE_SIZE = 20;

export async function getMyTickets(filters?: MyTicketFilters) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { tickets: [], totalCount: 0, page: 1 };

  const page = filters?.page ?? 1;
  const from = (page - 1) * MY_TICKETS_PAGE_SIZE;
  const to = from + MY_TICKETS_PAGE_SIZE - 1;

  let query = supabase
    .from("feedback_tickets")
    .select("*", { count: "exact" })
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .range(from, to);

  if (filters?.status) {
    query = query.eq("status", filters.status);
  }
  if (filters?.category) {
    query = query.eq("category", filters.category);
  }
  if (filters?.priority) {
    query = query.eq("priority", filters.priority);
  }
  if (filters?.search) {
    query = query.ilike("subject", `%${filters.search}%`);
  }

  const { data: tickets, count, error } = await query;

  if (error || !tickets) return { tickets: [], totalCount: 0, page };

  // Fetch latest non-internal message for each ticket for preview
  const ticketIds = tickets.map((t) => t.id);
  const latestMessageMap = new Map<string, string>();

  if (ticketIds.length > 0) {
    const { data: latestMessages } = await supabase
      .from("feedback_messages")
      .select("ticket_id, body, created_at")
      .in("ticket_id", ticketIds)
      .eq("is_internal", false)
      .order("created_at", { ascending: false });

    if (latestMessages) {
      for (const msg of latestMessages) {
        if (!latestMessageMap.has(msg.ticket_id)) {
          latestMessageMap.set(msg.ticket_id, msg.body);
        }
      }
    }
  }

  const enrichedTickets = tickets.map((ticket) => ({
    ...ticket,
    latest_message: latestMessageMap.get(ticket.id) ?? null,
  })) as (FeedbackTicket & { latest_message: string | null })[];

  return { tickets: enrichedTickets, totalCount: count ?? 0, page };
}
```

**Step 2: Verify the build compiles**

Run: `npm run build:web 2>&1 | head -30`
Expected: Build may fail because `TicketList` consumer expects an array. We'll fix that in the next task.

**Step 3: Commit**

```bash
git add apps/web/src/features/feedback/actions.ts
git commit -m "feat(feedback): add filter and pagination support to getMyTickets"
```

---

### Task 2: Create the `UserTicketTable` component

**Files:**
- Create: `apps/web/src/features/feedback/components/user-ticket-table.tsx`

**Step 1: Create the main split-panel orchestrator component**

This mirrors `admin-ticket-table.tsx` but adapted for user context (no submitter/assignee columns, no admin controls, inline new-ticket form, reopen button for resolved tickets).

```tsx
"use client";

import { useState, useTransition, useCallback } from "react";
import {
  Table,
  TableBody,
  TableHead,
  TableHeader,
  TableRow,
  TableCell,
} from "@/components/ui/table";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { useIsMobile } from "@/hooks/use-mobile";
import { Search, X, Plus, LifeBuoy } from "lucide-react";
import { getMyTickets, getTicketDetail } from "@/features/feedback/actions";
import { UserTicketDetailPanel } from "./user-ticket-detail-panel";
import { InlineTicketForm } from "./inline-ticket-form";
import {
  CategoryBadge,
  PriorityBadge,
  StatusBadge,
  formatRelativeTime,
} from "./feedback-badges";
import { TicketPagination } from "./admin-ticket-list-items";
import type { FeedbackTicket } from "@procraft/shared";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type TicketWithPreview = FeedbackTicket & { latest_message: string | null };

interface UserTicketTableProps {
  initialTickets: TicketWithPreview[];
  initialTotalCount: number;
  initialPage: number;
}

const PAGE_SIZE = 20;

const STATUS_OPTIONS = [
  { value: "all", label: "All" },
  { value: "open", label: "Open" },
  { value: "in_progress", label: "In Progress" },
  { value: "resolved", label: "Resolved" },
  { value: "closed", label: "Closed" },
] as const;

type PanelView =
  | { kind: "none" }
  | { kind: "detail"; ticketId: string }
  | { kind: "new" };

// ---------------------------------------------------------------------------
// Main Component
// ---------------------------------------------------------------------------

export function UserTicketTable({
  initialTickets,
  initialTotalCount,
  initialPage,
}: UserTicketTableProps) {
  const isMobile = useIsMobile();

  const [tickets, setTickets] = useState(initialTickets);
  const [totalCount, setTotalCount] = useState(initialTotalCount);
  const [page, setPage] = useState(initialPage);

  const [statusFilter, setStatusFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  const [panelView, setPanelView] = useState<PanelView>({ kind: "none" });
  const [detailData, setDetailData] = useState<{
    ticket: FeedbackTicket;
    messages: any[];
    attachments: any[];
  } | null>(null);

  const [isLoading, startTransition] = useTransition();
  const [isDetailLoading, startDetailTransition] = useTransition();

  const panelOpen = panelView.kind !== "none";
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  // ── Fetch tickets ──────────────────────────────────────────────────────
  const fetchTickets = useCallback(
    (overrides?: {
      page?: number;
      status?: string;
      category?: string;
      priority?: string;
      search?: string;
    }) => {
      const filters = {
        status:
          (overrides?.status ?? statusFilter) !== "all"
            ? (overrides?.status ?? statusFilter)
            : undefined,
        category:
          (overrides?.category ?? categoryFilter) !== "all"
            ? (overrides?.category ?? categoryFilter)
            : undefined,
        priority:
          (overrides?.priority ?? priorityFilter) !== "all"
            ? (overrides?.priority ?? priorityFilter)
            : undefined,
        search: (overrides?.search ?? searchQuery) || undefined,
        page: overrides?.page ?? page,
      };
      startTransition(async () => {
        const result = await getMyTickets(filters);
        setTickets(result.tickets);
        setTotalCount(result.totalCount);
        setPage(result.page);
      });
    },
    [statusFilter, categoryFilter, priorityFilter, searchQuery, page]
  );

  // ── Select ticket ──────────────────────────────────────────────────────
  function selectTicket(ticketId: string) {
    setPanelView({ kind: "detail", ticketId });
    startDetailTransition(async () => {
      const result = await getTicketDetail(ticketId);
      if ("error" in result) {
        setPanelView({ kind: "none" });
        setDetailData(null);
        return;
      }
      setDetailData(result);
    });
  }

  function handleClose() {
    setPanelView({ kind: "none" });
    setDetailData(null);
  }

  function handleDetailUpdate() {
    if (panelView.kind === "detail") {
      startDetailTransition(async () => {
        const result = await getTicketDetail(panelView.ticketId);
        if (!("error" in result)) setDetailData(result);
      });
    }
    fetchTickets();
  }

  function handleNewTicket() {
    setPanelView({ kind: "new" });
    setDetailData(null);
  }

  function handleTicketCreated() {
    setPanelView({ kind: "none" });
    fetchTickets({ page: 1 });
  }

  // ── Filters ────────────────────────────────────────────────────────────
  function handleStatusFilter(value: string) {
    setStatusFilter(value);
    setPage(1);
    fetchTickets({ status: value, page: 1 });
  }

  function handleCategoryFilter(value: string) {
    setCategoryFilter(value);
    setPage(1);
    fetchTickets({ category: value, page: 1 });
  }

  function handlePriorityFilter(value: string) {
    setPriorityFilter(value);
    setPage(1);
    fetchTickets({ priority: value, page: 1 });
  }

  function handleSearch(value: string) {
    setSearchQuery(value);
    setPage(1);
    fetchTickets({ search: value, page: 1 });
  }

  function handlePageChange(newPage: number) {
    setPage(newPage);
    fetchTickets({ page: newPage });
  }

  const hasActiveFilters =
    statusFilter !== "all" ||
    categoryFilter !== "all" ||
    priorityFilter !== "all" ||
    !!searchQuery;

  // ── Panel content (shared between desktop inline and mobile drawer) ────
  function renderPanelContent() {
    if (panelView.kind === "new") {
      return (
        <InlineTicketForm
          onCreated={handleTicketCreated}
          onCancel={handleClose}
        />
      );
    }

    if (panelView.kind === "detail") {
      if (isDetailLoading && !detailData) {
        return (
          <div className="flex items-center justify-center py-12 text-sm text-muted-foreground">
            Loading...
          </div>
        );
      }
      if (detailData) {
        return (
          <UserTicketDetailPanel
            key={panelView.ticketId}
            ticket={detailData.ticket}
            messages={detailData.messages}
            attachments={detailData.attachments}
            onUpdate={handleDetailUpdate}
          />
        );
      }
    }

    return null;
  }

  return (
    <>
      <div className="space-y-8">
        {/* Page header */}
        <div className="flex items-center justify-between">
          <div className="hidden md:block">
            <h1 className="text-3xl font-bold tracking-tight">Support</h1>
            <p className="text-muted-foreground">
              View and manage your support tickets.
            </p>
          </div>
          <Button onClick={handleNewTicket} className="ml-auto">
            <Plus className="size-4 mr-1.5" />
            New Ticket
          </Button>
        </div>

        {/* Filters */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {STATUS_OPTIONS.map((opt) => (
              <Button
                key={opt.value}
                variant={statusFilter === opt.value ? "default" : "outline"}
                size="sm"
                className="rounded-full px-4"
                onClick={() => handleStatusFilter(opt.value)}
              >
                {opt.label}
              </Button>
            ))}
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <Select value={categoryFilter} onValueChange={handleCategoryFilter}>
              <SelectTrigger className="w-full sm:w-[160px]">
                <SelectValue placeholder="Category" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Categories</SelectItem>
                <SelectItem value="bug_report">Bug Report</SelectItem>
                <SelectItem value="feature_request">Feature Request</SelectItem>
                <SelectItem value="question">Question</SelectItem>
                <SelectItem value="account_issue">Account Issue</SelectItem>
              </SelectContent>
            </Select>
            <Select value={priorityFilter} onValueChange={handlePriorityFilter}>
              <SelectTrigger className="w-full sm:w-[140px]">
                <SelectValue placeholder="Priority" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Priorities</SelectItem>
                <SelectItem value="low">Low</SelectItem>
                <SelectItem value="medium">Medium</SelectItem>
                <SelectItem value="high">High</SelectItem>
                <SelectItem value="urgent">Urgent</SelectItem>
              </SelectContent>
            </Select>
            <div className="relative flex-1 sm:max-w-xs">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
              <Input
                placeholder="Search subjects..."
                value={searchQuery}
                onChange={(e) => handleSearch(e.target.value)}
                className="pl-8"
              />
              {searchQuery && (
                <button
                  type="button"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  onClick={() => handleSearch("")}
                >
                  <X className="size-4" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Table + Detail Split */}
        <div className="flex gap-4">
          {/* Ticket list */}
          <div
            className={`rounded-md border transition-all duration-300 min-w-0 ${
              panelOpen && !isMobile ? "w-full md:w-2/5" : "w-full"
            }`}
          >
            {tickets.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-center px-4">
                <LifeBuoy className="size-12 text-muted-foreground/50 mb-4" />
                <p className="text-lg font-medium">
                  {hasActiveFilters ? "No tickets found" : "No tickets yet"}
                </p>
                <p className="text-sm text-muted-foreground mt-1">
                  {hasActiveFilters
                    ? "Try adjusting your filters."
                    : "Submit a ticket to get help from our support team."}
                </p>
                {!hasActiveFilters && (
                  <Button onClick={handleNewTicket} className="mt-4">
                    New Ticket
                  </Button>
                )}
              </div>
            ) : (
              <>
                {/* Desktop table */}
                <div className="hidden md:block">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Subject</TableHead>
                        <TableHead>Category</TableHead>
                        <TableHead className={panelOpen ? "hidden" : ""}>
                          Priority
                        </TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className={panelOpen ? "hidden" : ""}>
                          Created
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {tickets.map((ticket) => (
                        <TableRow
                          key={ticket.id}
                          className={`cursor-pointer hover:bg-muted/50 ${
                            panelView.kind === "detail" &&
                            panelView.ticketId === ticket.id
                              ? "bg-muted"
                              : ""
                          }`}
                          onClick={() => selectTicket(ticket.id)}
                        >
                          <TableCell className="font-medium max-w-[200px] truncate">
                            {ticket.subject}
                          </TableCell>
                          <TableCell>
                            <CategoryBadge category={ticket.category} />
                          </TableCell>
                          <TableCell className={panelOpen ? "hidden" : ""}>
                            <PriorityBadge priority={ticket.priority} />
                          </TableCell>
                          <TableCell>
                            <StatusBadge status={ticket.status} />
                          </TableCell>
                          <TableCell
                            className={`text-muted-foreground ${panelOpen ? "hidden" : ""}`}
                          >
                            {formatRelativeTime(ticket.created_at)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>

                {/* Mobile card list */}
                <div className="md:hidden divide-y">
                  {tickets.map((ticket) => (
                    <button
                      key={ticket.id}
                      type="button"
                      className="w-full text-left p-4 hover:bg-muted/50 transition-colors"
                      onClick={() => selectTicket(ticket.id)}
                    >
                      <div className="flex items-start justify-between gap-2 mb-1.5">
                        <p className="text-sm font-medium line-clamp-1">
                          {ticket.subject}
                        </p>
                        <StatusBadge status={ticket.status} />
                      </div>
                      {ticket.latest_message && (
                        <p className="text-xs text-muted-foreground line-clamp-1 mb-1.5">
                          {ticket.latest_message}
                        </p>
                      )}
                      <div className="flex items-center gap-1.5 mt-1">
                        <CategoryBadge category={ticket.category} />
                        <PriorityBadge priority={ticket.priority} />
                        <span className="text-xs text-muted-foreground ml-auto">
                          {formatRelativeTime(ticket.created_at)}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </>
            )}

            {totalPages > 1 && (
              <>
                <Separator />
                <TicketPagination
                  page={page}
                  totalPages={totalPages}
                  totalCount={totalCount}
                  isLoading={isLoading}
                  onPageChange={handlePageChange}
                />
              </>
            )}
          </div>

          {/* Desktop inline detail panel */}
          {panelOpen && !isMobile && (
            <div className="hidden md:flex md:flex-col md:w-3/5 border rounded-md max-h-[calc(100vh-12rem)] sticky top-24 overflow-hidden">
              <div className="flex items-center justify-between px-4 py-3 border-b shrink-0">
                <h3 className="text-sm font-medium truncate">
                  {panelView.kind === "new"
                    ? "New Ticket"
                    : detailData?.ticket?.subject ?? "Loading..."}
                </h3>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-8 shrink-0"
                  onClick={handleClose}
                >
                  <X className="size-4" />
                </Button>
              </div>
              <div className="flex-1 overflow-y-auto p-4">
                {renderPanelContent()}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Mobile drawer */}
      {isMobile && panelOpen && (
        <Drawer
          open={panelOpen}
          onOpenChange={(open) => {
            if (!open) handleClose();
          }}
        >
          <DrawerContent className="h-[90vh]">
            <DrawerHeader className="sr-only">
              <DrawerTitle>
                {panelView.kind === "new" ? "New Ticket" : "Ticket Detail"}
              </DrawerTitle>
            </DrawerHeader>
            <div className="flex-1 min-h-0 overflow-y-auto p-4">
              {renderPanelContent()}
            </div>
          </DrawerContent>
        </Drawer>
      )}
    </>
  );
}
```

**Step 2: Commit**

```bash
git add apps/web/src/features/feedback/components/user-ticket-table.tsx
git commit -m "feat(feedback): create UserTicketTable split-panel component"
```

---

### Task 3: Create `UserTicketDetailPanel` component

**Files:**
- Create: `apps/web/src/features/feedback/components/user-ticket-detail-panel.tsx`

**Step 1: Create the detail panel component**

This renders ticket header (subject, date, badges), reopen button, conversation thread, and reply form — all inline in the panel. It reuses the existing conversation pattern from `ticket-conversation.tsx` but adapted for inline use.

```tsx
"use client";

import { useState, useTransition, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { toast } from "sonner";
import { Download } from "lucide-react";
import { AttachmentUpload } from "./attachment-upload";
import {
  CategoryBadge,
  PriorityBadge,
  StatusBadge,
  formatRelativeTime,
  formatTimestamp,
} from "./feedback-badges";
import { addMessage, reopenTicket } from "@/features/feedback/actions";
import { createClient } from "@/lib/supabase/client";
import type {
  FeedbackTicket,
  FeedbackMessage,
  FeedbackAttachment,
} from "@procraft/shared";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function getPublicUrl(filePath: string): string {
  const supabase = createClient();
  const { data } = supabase.storage
    .from("feedback-attachments")
    .getPublicUrl(filePath);
  return data.publicUrl;
}

// ---------------------------------------------------------------------------
// Message Bubble
// ---------------------------------------------------------------------------

function MessageBubble({
  isUser,
  body,
  timestamp,
  attachments,
}: {
  isUser: boolean;
  body: string;
  timestamp: string;
  attachments: FeedbackAttachment[];
}) {
  return (
    <div className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
      <div className={`max-w-[85%] space-y-1`}>
        <div
          className={`flex items-center gap-2 mb-1 ${isUser ? "justify-end" : ""}`}
        >
          <span className="text-xs font-medium">
            {isUser ? "You" : "Support"}
          </span>
          <span className="text-[10px] text-muted-foreground">
            {formatRelativeTime(timestamp)}
          </span>
        </div>
        <div
          className={`rounded-2xl px-3.5 py-2.5 text-sm whitespace-pre-wrap ${
            isUser
              ? "rounded-tr-sm bg-primary text-primary-foreground"
              : "rounded-tl-sm bg-muted"
          }`}
        >
          {body}
        </div>
        {attachments.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mt-1">
            {attachments.map((att) => {
              const url = getPublicUrl(att.file_path);
              const isImage = att.content_type.startsWith("image/");
              if (isImage) {
                return (
                  <a
                    key={att.id}
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block rounded-md border overflow-hidden hover:opacity-90 transition-opacity"
                  >
                    <img
                      src={url}
                      alt={att.file_name}
                      className="max-h-32 max-w-[200px] object-cover"
                    />
                  </a>
                );
              }
              return (
                <a
                  key={att.id}
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 rounded border bg-background/50 px-2 py-1 text-xs hover:bg-muted transition-colors"
                >
                  <Download className="size-3 shrink-0" />
                  <span className="max-w-[140px] truncate">{att.file_name}</span>
                </a>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main Component
// ---------------------------------------------------------------------------

interface UserTicketDetailPanelProps {
  ticket: FeedbackTicket;
  messages: FeedbackMessage[];
  attachments: FeedbackAttachment[];
  onUpdate: () => void;
}

export function UserTicketDetailPanel({
  ticket,
  messages,
  attachments,
  onUpdate,
}: UserTicketDetailPanelProps) {
  const [reopening, setReopening] = useState(false);
  const [body, setBody] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [isSending, startSendTransition] = useTransition();

  // Group attachments by message_id (null = initial ticket)
  const attachmentsByMessage = new Map<string | null, FeedbackAttachment[]>();
  for (const att of attachments) {
    const key = att.message_id;
    if (!attachmentsByMessage.has(key)) {
      attachmentsByMessage.set(key, []);
    }
    attachmentsByMessage.get(key)!.push(att);
  }

  const isClosed = ticket.status === "closed";

  async function handleReopen() {
    setReopening(true);
    const result = await reopenTicket(ticket.id);
    if (result.error) {
      toast.error(result.error);
    } else {
      toast.success("Ticket reopened.");
      onUpdate();
    }
    setReopening(false);
  }

  function handleSendReply(e: React.FormEvent) {
    e.preventDefault();
    if (!body.trim()) return;

    startSendTransition(async () => {
      const formData = new FormData();
      formData.set("ticketId", ticket.id);
      formData.set("body", body.trim());
      for (const file of files) {
        formData.append("files", file);
      }
      const result = await addMessage(formData);
      if (result?.error) {
        toast.error(result.error);
      } else {
        toast.success("Reply sent.");
        setBody("");
        setFiles([]);
        onUpdate();
      }
    });
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <h2 className="text-xl font-semibold">{ticket.subject}</h2>
            <p className="text-sm text-muted-foreground">
              Opened{" "}
              {new Date(ticket.created_at).toLocaleDateString("en-US", {
                month: "long",
                day: "numeric",
                year: "numeric",
              })}
            </p>
          </div>
          {ticket.status === "resolved" && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleReopen}
              disabled={reopening}
            >
              {reopening ? "Reopening..." : "Reopen"}
            </Button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5 mt-3">
          <CategoryBadge category={ticket.category} />
          <PriorityBadge priority={ticket.priority} />
          <StatusBadge status={ticket.status} />
        </div>
      </div>

      <Separator />

      {/* Conversation thread */}
      <div className="space-y-4">
        {/* Initial ticket body */}
        <MessageBubble
          isUser
          body={ticket.body}
          timestamp={ticket.created_at}
          attachments={attachmentsByMessage.get(null) ?? []}
        />

        {messages.map((msg) => (
          <MessageBubble
            key={msg.id}
            isUser={msg.user_id === ticket.user_id}
            body={msg.body}
            timestamp={msg.created_at}
            attachments={attachmentsByMessage.get(msg.id) ?? []}
          />
        ))}
      </div>

      {/* Reply form */}
      {!isClosed && (
        <>
          <Separator />
          <form onSubmit={handleSendReply} className="space-y-3">
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Write a reply..."
              rows={3}
              className="w-full rounded-md border bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-y"
              disabled={isSending}
            />
            <div className="flex items-center justify-between">
              <AttachmentUpload files={files} onChange={setFiles} />
              <Button type="submit" disabled={isSending || !body.trim()} size="sm">
                {isSending ? "Sending..." : "Send"}
              </Button>
            </div>
          </form>
        </>
      )}

      {isClosed && (
        <p className="text-sm text-muted-foreground text-center py-4">
          This ticket is closed. No further replies can be added.
        </p>
      )}
    </div>
  );
}
```

**Step 2: Commit**

```bash
git add apps/web/src/features/feedback/components/user-ticket-detail-panel.tsx
git commit -m "feat(feedback): create UserTicketDetailPanel for inline detail view"
```

---

### Task 4: Create `InlineTicketForm` component

**Files:**
- Create: `apps/web/src/features/feedback/components/inline-ticket-form.tsx`

**Step 1: Create the inline form component**

Adapted from `ticket-form.tsx` but without the Card wrapper and with `onCreated`/`onCancel` callbacks instead of page navigation.

```tsx
"use client";

import { useState, useTransition } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { AttachmentUpload } from "./attachment-upload";
import { createTicket } from "@/features/feedback/actions";
import { toast } from "sonner";

interface InlineTicketFormProps {
  onCreated: () => void;
  onCancel: () => void;
}

export function InlineTicketForm({ onCreated, onCancel }: InlineTicketFormProps) {
  const [files, setFiles] = useState<File[]>([]);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    for (const file of files) {
      formData.append("files", file);
    }

    startTransition(async () => {
      const result = await createTicket(formData);
      if (result?.success) {
        toast.success("Ticket submitted successfully!");
        onCreated();
      } else if (result?.error) {
        toast.error(result.error);
      }
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold">Submit a Ticket</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Describe your issue and we&apos;ll get back to you as soon as possible.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="inline-category">Category</Label>
            <Select name="category" required>
              <SelectTrigger id="inline-category">
                <SelectValue placeholder="Select category" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="bug_report">Bug Report</SelectItem>
                <SelectItem value="feature_request">Feature Request</SelectItem>
                <SelectItem value="question">Question</SelectItem>
                <SelectItem value="account_issue">Account Issue</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="inline-priority">Priority</Label>
            <Select name="priority" defaultValue="low">
              <SelectTrigger id="inline-priority">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="low">Low</SelectItem>
                <SelectItem value="medium">Medium</SelectItem>
                <SelectItem value="high">High</SelectItem>
                <SelectItem value="urgent">Urgent</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="inline-subject">Subject</Label>
          <Input
            id="inline-subject"
            name="subject"
            placeholder="Brief summary of your issue"
            required
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="inline-body">Description</Label>
          <textarea
            id="inline-body"
            name="body"
            placeholder="Provide as much detail as possible..."
            rows={6}
            required
            className="w-full rounded-md border bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-y"
          />
        </div>

        <div className="space-y-2">
          <Label>Attachments (optional)</Label>
          <AttachmentUpload files={files} onChange={setFiles} />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="submit" disabled={isPending}>
            {isPending ? "Submitting..." : "Submit Ticket"}
          </Button>
        </div>
      </form>
    </div>
  );
}
```

**Step 2: Commit**

```bash
git add apps/web/src/features/feedback/components/inline-ticket-form.tsx
git commit -m "feat(feedback): create InlineTicketForm for panel-based ticket creation"
```

---

### Task 5: Update the user support page to use `UserTicketTable`

**Files:**
- Modify: `apps/web/src/app/(dashboard)/dashboard/support/page.tsx`

**Step 1: Replace the page content**

Replace the entire file with:

```tsx
import { getMyTickets } from "@/features/feedback/actions";
import { UserTicketTable } from "@/features/feedback/components/user-ticket-table";

export default async function SupportPage() {
  const result = await getMyTickets();

  return (
    <UserTicketTable
      initialTickets={result.tickets}
      initialTotalCount={result.totalCount}
      initialPage={result.page}
    />
  );
}
```

**Step 2: Commit**

```bash
git add apps/web/src/app/(dashboard)/dashboard/support/page.tsx
git commit -m "feat(feedback): wire up UserTicketTable on support page"
```

---

### Task 6: Update admin support page to use Drawer on mobile (instead of page navigation)

**Files:**
- Modify: `apps/web/src/features/feedback/components/admin-ticket-table.tsx`

The admin page currently does `router.push(\`/admin/support/${ticketId}\`)` on mobile. Change the `selectTicket` function to always use the drawer (remove the mobile router.push), and ensure the Drawer renders properly.

**Step 1: Update the `selectTicket` function**

In `admin-ticket-table.tsx`, replace the `selectTicket` function (around lines 134-142):

Old:
```ts
  function selectTicket(ticketId: string) {
    if (isMobile) {
      router.push(`/admin/support/${ticketId}`);
      return;
    }
    setSelectedTicketId(ticketId);
    startDetailTransition(async () => {
      const result = await getAdminTicketDetail(ticketId);
      if ("error" in result) {
        setSelectedTicketId(null);
        setDetailData(null);
        return;
      }
      setDetailData(result);
    });
  }
```

New:
```ts
  function selectTicket(ticketId: string) {
    setSelectedTicketId(ticketId);
    startDetailTransition(async () => {
      const result = await getAdminTicketDetail(ticketId);
      if ("error" in result) {
        setSelectedTicketId(null);
        setDetailData(null);
        return;
      }
      setDetailData(result);
    });
  }
```

**Step 2: Update the Drawer height to match user page**

In the same file, change the Drawer's `DrawerContent` class from `h-[85vh]` to `h-[90vh]` for consistency.

**Step 3: Remove the `router` import and usage if no longer needed**

Actually `router` is still needed if used elsewhere. Check — it's imported but only used in `selectTicket`. Remove the import of `useRouter` and the `router` variable if no longer referenced anywhere in the component.

Actually — keep `useRouter` because the admin detail page at `/admin/support/[id]` still exists as a standalone route for direct navigation. We're just changing the mobile behavior within the table to use the drawer.

**Step 4: Commit**

```bash
git add apps/web/src/features/feedback/components/admin-ticket-table.tsx
git commit -m "fix(feedback): use drawer on mobile for admin support instead of page navigation"
```

---

### Task 7: Verify build and clean up

**Files:**
- Keep: `apps/web/src/app/(dashboard)/dashboard/support/[id]/page.tsx` — still needed as standalone route for direct links and mobile deep links
- Keep: `apps/web/src/app/(dashboard)/dashboard/support/new/page.tsx` — still needed as mobile fallback route
- Keep: `apps/web/src/features/feedback/components/ticket-list.tsx` — can be deleted if no longer imported
- Keep: `apps/web/src/features/feedback/components/ticket-detail.tsx` — can be deleted if no longer imported
- Keep: `apps/web/src/features/feedback/components/ticket-conversation.tsx` — can be deleted if no longer imported

**Step 1: Check for unused imports of old components**

Search for imports of `TicketList`, `TicketDetail`, `TicketConversation` across the codebase. If only used by the pages we've updated, the old components can be removed later but should be kept for now since the `[id]` and `new` pages still exist as standalone routes.

**Step 2: Build the web app**

Run: `npm run build:web`
Expected: Build succeeds with no errors.

**Step 3: Fix any build errors**

Address any type errors or missing imports.

**Step 4: Final commit**

```bash
git add -A
git commit -m "chore(feedback): clean up user support page redesign"
```

---

### Task 8: Update feedback CLAUDE.md

**Files:**
- Modify: `apps/web/src/features/feedback/CLAUDE.md`

**Step 1: Update the documentation to reflect the new architecture**

Add notes about:
- `UserTicketTable` — main orchestrator for user support, 40/60 split panel
- `UserTicketDetailPanel` — inline detail view for user tickets
- `InlineTicketForm` — panel-based ticket creation
- `getMyTickets()` now accepts filters and returns `{ tickets, totalCount, page }`
- Both admin and user support pages use Drawer on mobile
- The `[id]` and `new` sub-routes still exist for direct navigation/deep links

**Step 2: Commit**

```bash
git add apps/web/src/features/feedback/CLAUDE.md
git commit -m "docs(feedback): update CLAUDE.md with user support redesign"
```
