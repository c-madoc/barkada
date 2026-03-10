"use client";

import { useState, useTransition, useCallback } from "react";
import {
  Table,
  TableBody,
  TableHead,
  TableHeader,
  TableRow,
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
import { useUserSupportRealtime } from "@/features/feedback/use-user-support-realtime";
import { UserTicketDetailPanel } from "./user-ticket-detail-panel";
import { InlineTicketForm } from "./inline-ticket-form";
import {
  CategoryBadge,
  PriorityBadge,
  StatusBadge,
} from "./feedback-badges";
import { UserTicketRow, UserMobileTicketCard } from "./user-ticket-list-items";
import { TicketPagination } from "./admin-ticket-list-items";
import type { FeedbackTicket } from "@procraft/shared";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type TicketWithPreview = FeedbackTicket & { latest_message: string | null };

interface UserTicketTableProps {
  userId: string;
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

// ---------------------------------------------------------------------------
// Main Component
// ---------------------------------------------------------------------------

export function UserTicketTable({
  userId,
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

  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [showNewForm, setShowNewForm] = useState(false);
  const [detailData, setDetailData] = useState<{
    ticket: FeedbackTicket;
    messages: any[];
    attachments: any[];
  } | null>(null);

  const [isLoading, startTransition] = useTransition();
  const [isDetailLoading, startDetailTransition] = useTransition();

  const panelOpen = showNewForm || (!!selectedTicketId && !!detailData);
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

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

  function selectTicket(ticketId: string) {
    setSelectedTicketId(ticketId);
    setShowNewForm(false);
    startDetailTransition(async () => {
      const result = await getTicketDetail(ticketId);
      if ("error" in result) {
        setSelectedTicketId(null);
        setDetailData(null);
        return;
      }
      setDetailData(result);
    });
  }

  function handleClose() {
    setSelectedTicketId(null);
    setShowNewForm(false);
    setDetailData(null);
  }

  function handleDetailUpdate() {
    if (selectedTicketId) {
      startDetailTransition(async () => {
        const result = await getTicketDetail(selectedTicketId);
        if (!("error" in result)) setDetailData(result);
      });
    }
    fetchTickets();
  }

  // Real-time updates — refetch list and detail on any ticket/message change
  useUserSupportRealtime({
    userId,
    selectedTicketId,
    onTicketsChange: fetchTickets,
    onDetailChange: () => {
      if (selectedTicketId) {
        startDetailTransition(async () => {
          const result = await getTicketDetail(selectedTicketId);
          if (!("error" in result)) setDetailData(result);
        });
      }
    },
  });

  function handleNewTicket() {
    setShowNewForm(true);
    setSelectedTicketId(null);
    setDetailData(null);
  }

  function handleTicketCreated() {
    setShowNewForm(false);
    fetchTickets({ page: 1 });
  }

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

  return (
    <>
      <div className="flex flex-col h-[calc(100vh-3rem)] gap-6">
        {/* Page header */}
        <div className="shrink-0 flex items-center justify-between">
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
        <div className="shrink-0 space-y-4">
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

        {/* Table + Detail Split — fills remaining height */}
        <div className="flex gap-4 flex-1 min-h-0">
          <div
            className={`rounded-md border transition-all duration-300 min-w-0 overflow-y-auto ${
              panelOpen ? "w-full md:w-2/5" : "w-full"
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
                        <UserTicketRow
                          key={ticket.id}
                          ticket={ticket}
                          isSelected={selectedTicketId === ticket.id}
                          panelOpen={panelOpen}
                          onClick={() => selectTicket(ticket.id)}
                        />
                      ))}
                    </TableBody>
                  </Table>
                </div>
                <div className="md:hidden divide-y">
                  {tickets.map((ticket) => (
                    <UserMobileTicketCard
                      key={ticket.id}
                      ticket={ticket}
                      onClick={() => selectTicket(ticket.id)}
                    />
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
            <div className="hidden md:flex md:flex-col md:w-3/5 border rounded-md h-full overflow-hidden">
              <div className="flex items-center gap-2 px-4 py-3 border-b shrink-0">
                <h3 className="text-sm font-medium truncate shrink-1 min-w-0">
                  {showNewForm
                    ? "New Ticket"
                    : detailData?.ticket?.subject ?? "Loading..."}
                </h3>
                {!showNewForm && detailData?.ticket && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <CategoryBadge category={detailData.ticket.category} />
                    <PriorityBadge priority={detailData.ticket.priority} />
                    <StatusBadge status={detailData.ticket.status} />
                  </div>
                )}
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-8 shrink-0 ml-auto"
                  onClick={handleClose}
                >
                  <X className="size-4" />
                </Button>
              </div>
              <div className="flex-1 overflow-hidden flex flex-col">
                {showNewForm ? (
                  <div className="flex-1 overflow-y-auto p-4">
                    <InlineTicketForm
                      onCreated={handleTicketCreated}
                      onCancel={handleClose}
                    />
                  </div>
                ) : isDetailLoading && !detailData ? (
                  <div className="flex items-center justify-center h-full text-sm text-muted-foreground">
                    Loading...
                  </div>
                ) : detailData ? (
                  <UserTicketDetailPanel
                    key={selectedTicketId}
                    ticket={detailData.ticket}
                    messages={detailData.messages}
                    attachments={detailData.attachments}
                    onUpdate={handleDetailUpdate}
                  />
                ) : null}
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
                {showNewForm ? "New Ticket" : "Ticket Detail"}
              </DrawerTitle>
            </DrawerHeader>
            <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
              {showNewForm ? (
                <div className="flex-1 overflow-y-auto p-4">
                  <InlineTicketForm
                    onCreated={handleTicketCreated}
                    onCancel={handleClose}
                  />
                </div>
              ) : isDetailLoading && !detailData ? (
                <div className="flex items-center justify-center h-full text-sm text-muted-foreground">
                  Loading...
                </div>
              ) : detailData ? (
                <UserTicketDetailPanel
                  key={selectedTicketId}
                  ticket={detailData.ticket}
                  messages={detailData.messages}
                  attachments={detailData.attachments}
                  onUpdate={handleDetailUpdate}
                />
              ) : null}
            </div>
          </DrawerContent>
        </Drawer>
      )}
    </>
  );
}
