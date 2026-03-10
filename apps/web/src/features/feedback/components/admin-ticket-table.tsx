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
import { Search, X } from "lucide-react";
import {
  getAllTickets,
  getAdminTicketDetail,
} from "@/features/feedback/admin-actions";
import { useAdminSupportRealtime } from "@/features/feedback/use-admin-support-realtime";
import { AdminTicketDetail } from "./admin-ticket-detail";
import {
  TicketRow,
  MobileTicketCard,
  TicketPagination,
} from "./admin-ticket-list-items";
import type { FeedbackTicket } from "@procraft/shared";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface TicketWithProfiles extends FeedbackTicket {
  submitter_first_name: string | null;
  submitter_last_name: string | null;
  assignee_first_name: string | null;
  assignee_last_name: string | null;
}

interface AdminUser {
  id: string;
  first_name: string;
  last_name: string;
}

interface AdminTicketTableProps {
  initialTickets: TicketWithProfiles[];
  initialTotalCount: number;
  initialPage: number;
  adminUsers: AdminUser[];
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

export function AdminTicketTable({
  initialTickets,
  initialTotalCount,
  initialPage,
  adminUsers,
}: AdminTicketTableProps) {
  const isMobile = useIsMobile();

  const [tickets, setTickets] = useState(initialTickets);
  const [totalCount, setTotalCount] = useState(initialTotalCount);
  const [page, setPage] = useState(initialPage);

  const [statusFilter, setStatusFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [detailData, setDetailData] = useState<{
    ticket: any;
    messages: any[];
    attachments: any[];
  } | null>(null);

  const [isLoading, startTransition] = useTransition();
  const [isDetailLoading, startDetailTransition] = useTransition();

  const panelOpen = !!selectedTicketId && !!detailData;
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
        const result = await getAllTickets(filters);
        setTickets(result.tickets as TicketWithProfiles[]);
        setTotalCount(result.totalCount);
        setPage(result.page);
      });
    },
    [statusFilter, categoryFilter, priorityFilter, searchQuery, page]
  );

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

  function handleClose() {
    setSelectedTicketId(null);
    setDetailData(null);
  }

  function handleDetailUpdate() {
    if (selectedTicketId) {
      startDetailTransition(async () => {
        const result = await getAdminTicketDetail(selectedTicketId);
        if (!("error" in result)) setDetailData(result);
      });
    }
    fetchTickets();
  }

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
            <h1 className="text-3xl font-bold tracking-tight">Support Centre</h1>
            <p className="text-muted-foreground">
              Manage support tickets and feedback.
            </p>
          </div>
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
                <p className="text-lg font-medium">No tickets found</p>
                <p className="text-sm text-muted-foreground mt-1">
                  {hasActiveFilters
                    ? "Try adjusting your filters."
                    : "Tickets will appear here when users submit feedback."}
                </p>
              </div>
            ) : (
              <>
                <div className="hidden md:block">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Subject</TableHead>
                        <TableHead className={panelOpen ? "hidden" : ""}>Submitter</TableHead>
                        <TableHead>Category</TableHead>
                        <TableHead className={panelOpen ? "hidden" : ""}>Priority</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className={panelOpen ? "hidden" : ""}>Assigned</TableHead>
                        <TableHead className={panelOpen ? "hidden" : ""}>Created</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {tickets.map((ticket) => (
                        <TicketRow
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
                    <MobileTicketCard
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
              <div className="flex items-center justify-between px-4 py-3 border-b shrink-0">
                <h3 className="text-sm font-medium truncate">
                  {detailData?.ticket?.subject}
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
              <div className="flex-1 overflow-hidden flex flex-col">
                {isDetailLoading && !detailData ? (
                  <div className="flex items-center justify-center h-full text-sm text-muted-foreground">
                    Loading...
                  </div>
                ) : detailData ? (
                  <AdminTicketDetail
                    key={selectedTicketId}
                    ticket={detailData.ticket}
                    messages={detailData.messages}
                    attachments={detailData.attachments}
                    adminUsers={adminUsers}
                    onUpdate={handleDetailUpdate}
                  />
                ) : null}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Mobile drawer fallback */}
      {isMobile && selectedTicketId && (
        <Drawer
          open={!!selectedTicketId}
          onOpenChange={(open) => {
            if (!open) handleClose();
          }}
        >
          <DrawerContent className="h-[90vh]">
            <DrawerHeader className="sr-only">
              <DrawerTitle>Ticket Detail</DrawerTitle>
            </DrawerHeader>
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
              {isDetailLoading && !detailData ? (
                <div className="flex items-center justify-center h-full text-sm text-muted-foreground">
                  Loading...
                </div>
              ) : detailData ? (
                <AdminTicketDetail
                  key={selectedTicketId}
                  ticket={detailData.ticket}
                  messages={detailData.messages}
                  attachments={detailData.attachments}
                  adminUsers={adminUsers}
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
