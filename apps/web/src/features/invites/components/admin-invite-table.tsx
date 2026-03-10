"use client";

import { useState, useTransition, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { useIsMobile } from "@/hooks/use-mobile";
import { Search, X, ChevronLeft, ChevronRight } from "lucide-react";
import { getAdminInvites } from "@/features/invites/queries";
import { AdminInviteDetail } from "./admin-invite-detail";
import type { AdminInvite } from "./admin-invite-detail";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const DEFAULT_PER_PAGE = 10;
const ROW_HEIGHT = 49; // px per table row
const HEADER_HEIGHT = 41; // px for table header row
const PAGINATION_HEIGHT = 53; // px for pagination bar

// ---------------------------------------------------------------------------
// Status Badge
// ---------------------------------------------------------------------------

function InviteStatusBadge({ status }: { status: string }) {
  switch (status) {
    case "pending":
      return (
        <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200">
          Pending
        </Badge>
      );
    case "accepted":
      return (
        <Badge className="bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200">
          Accepted
        </Badge>
      );
    case "expired":
      return <Badge variant="secondary">Expired</Badge>;
    case "revoked":
      return <Badge variant="destructive">Revoked</Badge>;
    default:
      return <Badge variant="secondary">{status}</Badge>;
  }
}

// ---------------------------------------------------------------------------
// Date Formatting
// ---------------------------------------------------------------------------

function formatRelativeTime(dateString: string): string {
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return "just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d ago`;
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatName(first: string | null, last: string | null): string {
  return [first, last].filter(Boolean).join(" ") || "Unknown";
}

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

interface AdminInviteTableProps {
  initialInvites: AdminInvite[];
  initialTotalCount: number;
  initialPage: number;
}

// ---------------------------------------------------------------------------
// Main Component
// ---------------------------------------------------------------------------

export function AdminInviteTable({
  initialInvites,
  initialTotalCount,
  initialPage,
}: AdminInviteTableProps) {
  const isMobile = useIsMobile();
  const router = useRouter();

  const [invites, setInvites] = useState(initialInvites);
  const [totalCount, setTotalCount] = useState(initialTotalCount);
  const [page, setPage] = useState(initialPage);
  const [perPage, setPerPage] = useState(DEFAULT_PER_PAGE);

  const [statusFilter, setStatusFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isLoading, startTransition] = useTransition();

  const selectedInvite = invites.find((i) => i.id === selectedId) ?? null;
  const panelOpen = !!selectedInvite;
  const totalPages = Math.max(1, Math.ceil(totalCount / perPage));

  const tableHeight = HEADER_HEIGHT + ROW_HEIGHT * perPage + PAGINATION_HEIGHT;

  const fetchInvites = useCallback(
    (overrides?: {
      page?: number;
      status?: string;
      search?: string;
      per_page?: number;
    }) => {
      const filters = {
        status:
          (overrides?.status ?? statusFilter) !== "all"
            ? (overrides?.status ?? statusFilter)
            : undefined,
        q: (overrides?.search ?? searchQuery) || undefined,
        page: String(overrides?.page ?? page),
        per_page: String(overrides?.per_page ?? perPage),
      };
      startTransition(async () => {
        const result = await getAdminInvites(filters);
        setInvites(result.invites as AdminInvite[]);
        setTotalCount(result.totalCount);
        setPage(result.page);
      });
    },
    [statusFilter, searchQuery, page, perPage]
  );

  function handleStatusFilter(value: string) {
    setStatusFilter(value);
    setPage(1);
    fetchInvites({ status: value, page: 1 });
  }

  function handleSearch(value: string) {
    setSearchQuery(value);
    setPage(1);
    fetchInvites({ search: value, page: 1 });
  }

  function handlePageChange(newPage: number) {
    setPage(newPage);
    fetchInvites({ page: newPage });
  }

  function handlePerPageChange(value: string) {
    const newPerPage = parseInt(value, 10);
    setPerPage(newPerPage);
    setPage(1);
    fetchInvites({ per_page: newPerPage, page: 1 });
  }

  function selectInvite(id: string) {
    setSelectedId(id);
  }

  function handleClose() {
    setSelectedId(null);
  }

  function handleDetailUpdate() {
    fetchInvites();
  }

  function navigateToUser(userId: string, e: React.MouseEvent | React.KeyboardEvent) {
    e.stopPropagation();
    router.push(`/admin/users?selected=${userId}`);
  }

  const hasActiveFilters = statusFilter !== "all" || !!searchQuery;

  const start = totalCount > 0 ? (page - 1) * perPage + 1 : 0;
  const end = Math.min(page * perPage, totalCount);

  return (
    <>
      <div className="flex flex-col gap-4">
        {/* Filters — search + status dropdown */}
        <div className="shrink-0 flex flex-col sm:flex-row gap-4">
          <div className="relative flex-1 sm:max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
            <Input
              placeholder="Search by email..."
              value={searchQuery}
              onChange={(e) => handleSearch(e.target.value)}
              className="pl-9 pr-9"
            />
            {searchQuery && (
              <Button
                variant="ghost"
                size="icon"
                className="absolute right-1 top-1/2 -translate-y-1/2 size-7"
                onClick={() => handleSearch("")}
              >
                <X className="size-3" />
              </Button>
            )}
          </div>
          <Select
            value={statusFilter}
            onValueChange={handleStatusFilter}
          >
            <SelectTrigger className="w-full sm:w-36 h-9">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent position="popper">
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="pending">Pending</SelectItem>
              <SelectItem value="accepted">Accepted</SelectItem>
              <SelectItem value="expired">Expired</SelectItem>
              <SelectItem value="revoked">Revoked</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Table + Detail Split */}
        <div className="flex gap-4 flex-1 min-h-0">
          <div
            className={`rounded-md border transition-all duration-300 min-w-0 flex flex-col ${
              panelOpen ? "w-full md:w-2/5" : "w-full"
            }`}
            style={{ height: tableHeight }}
          >
            <div className="flex-1 overflow-y-auto">
              {invites.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-center px-4">
                  <p className="text-lg font-medium">No invites found</p>
                  <p className="text-sm text-muted-foreground mt-1">
                    {hasActiveFilters
                      ? "Try adjusting your filters."
                      : "Invites will appear here when users send them."}
                  </p>
                </div>
              ) : (
                <>
                  {/* Desktop table */}
                  <div className="hidden md:block">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Email</TableHead>
                          <TableHead className={panelOpen ? "hidden" : ""}>
                            Invited by
                          </TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead className={panelOpen ? "hidden" : ""}>
                            Sent
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {invites.map((invite) => (
                          <TableRow
                            key={invite.id}
                            className={`cursor-pointer hover:bg-muted/50 ${
                              selectedId === invite.id ? "bg-muted" : ""
                            }`}
                            onClick={() => selectInvite(invite.id)}
                          >
                            <TableCell className="font-medium max-w-[200px] truncate">
                              {invite.email}
                            </TableCell>
                            <TableCell
                              className={`text-muted-foreground ${panelOpen ? "hidden" : ""}`}
                            >
                              <button
                                type="button"
                                className="hover:text-foreground hover:underline transition-colors"
                                onClick={(e) => navigateToUser(invite.invited_by, e)}
                              >
                                {formatName(
                                  invite.inviter_first_name,
                                  invite.inviter_last_name
                                )}
                              </button>
                            </TableCell>
                            <TableCell>
                              <InviteStatusBadge status={invite.status} />
                            </TableCell>
                            <TableCell
                              className={`text-muted-foreground ${panelOpen ? "hidden" : ""}`}
                            >
                              {formatRelativeTime(invite.created_at)}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>

                  {/* Mobile cards */}
                  <div className="md:hidden divide-y">
                    {invites.map((invite) => (
                      <button
                        key={invite.id}
                        type="button"
                        className="w-full text-left p-4 hover:bg-muted/50 transition-colors"
                        onClick={() => selectInvite(invite.id)}
                      >
                        <div className="flex items-start justify-between gap-2 mb-1.5">
                          <p className="text-sm font-medium line-clamp-1">
                            {invite.email}
                          </p>
                          <InviteStatusBadge status={invite.status} />
                        </div>
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                          <span>
                            by{" "}
                            <span
                              role="link"
                              tabIndex={0}
                              className="hover:text-foreground hover:underline transition-colors cursor-pointer"
                              onClick={(e) => navigateToUser(invite.invited_by, e)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" || e.key === " ") {
                                  navigateToUser(invite.invited_by, e);
                                }
                              }}
                            >
                              {formatName(
                                invite.inviter_first_name,
                                invite.inviter_last_name
                              )}
                            </span>
                          </span>
                          <span>-</span>
                          <span>{formatRelativeTime(invite.created_at)}</span>
                        </div>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>

            {/* Pagination — always visible */}
            <div className="shrink-0">
              <Separator />
              <div className="flex flex-col sm:flex-row items-center justify-between gap-4 px-4 py-3">
                <p className="text-sm text-muted-foreground">
                  {totalCount > 0
                    ? `Showing ${start}-${end} of ${totalCount} invites`
                    : "No invites"}
                </p>
                <div className="flex items-center gap-4">
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-muted-foreground">
                      Per page
                    </span>
                    <Select
                      value={String(perPage)}
                      onValueChange={handlePerPageChange}
                    >
                      <SelectTrigger className="w-16 h-8">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="10">10</SelectItem>
                        <SelectItem value="25">25</SelectItem>
                        <SelectItem value="50">50</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      variant="outline"
                      size="icon"
                      className="size-8"
                      disabled={page <= 1 || isLoading}
                      onClick={() => handlePageChange(page - 1)}
                    >
                      <ChevronLeft className="size-4" />
                    </Button>
                    <span className="text-sm text-muted-foreground px-2">
                      {page} / {totalPages}
                    </span>
                    <Button
                      variant="outline"
                      size="icon"
                      className="size-8"
                      disabled={page >= totalPages || isLoading}
                      onClick={() => handlePageChange(page + 1)}
                    >
                      <ChevronRight className="size-4" />
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Desktop inline detail panel */}
          {panelOpen && !isMobile && (
            <div
              className="hidden md:flex md:flex-col md:w-3/5 border rounded-md overflow-hidden"
              style={{ height: tableHeight }}
            >
              <AdminInviteDetail
                key={selectedId}
                invite={selectedInvite!}
                onUpdate={handleDetailUpdate}
                onClose={handleClose}
              />
            </div>
          )}
        </div>
      </div>

      {/* Mobile drawer fallback */}
      {isMobile && selectedId && (
        <Drawer
          open={!!selectedId}
          onOpenChange={(open) => {
            if (!open) handleClose();
          }}
        >
          <DrawerContent className="h-[90vh]">
            <DrawerHeader className="sr-only">
              <DrawerTitle>Invite Detail</DrawerTitle>
            </DrawerHeader>
            <div className="flex-1 min-h-0 overflow-y-auto">
              {selectedInvite ? (
                <AdminInviteDetail
                  key={selectedId}
                  invite={selectedInvite}
                  onUpdate={handleDetailUpdate}
                />
              ) : (
                <div className="flex items-center justify-center h-full text-sm text-muted-foreground">
                  Loading...
                </div>
              )}
            </div>
          </DrawerContent>
        </Drawer>
      )}
    </>
  );
}
