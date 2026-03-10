"use client";

import { useState, useTransition, useCallback } from "react";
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
import { getWaitlistEntries } from "@/features/waitlist/admin-actions";
import { AdminWaitlistDetail } from "./admin-waitlist-detail";
import type { WaitlistEntry } from "@procraft/shared";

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

function WaitlistStatusBadge({ status }: { status: string }) {
  if (status === "pending") {
    return (
      <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200">
        Pending
      </Badge>
    );
  }
  if (status === "approved") {
    return (
      <Badge className="bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200">
        Approved
      </Badge>
    );
  }
  if (status === "rejected") {
    return <Badge variant="destructive">Rejected</Badge>;
  }
  return <Badge variant="secondary">{status}</Badge>;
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

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

interface AdminWaitlistTableProps {
  initialEntries: WaitlistEntry[];
  initialTotalCount: number;
  initialPage: number;
}

// ---------------------------------------------------------------------------
// Main Component
// ---------------------------------------------------------------------------

export function AdminWaitlistTable({
  initialEntries,
  initialTotalCount,
  initialPage,
}: AdminWaitlistTableProps) {
  const isMobile = useIsMobile();

  const [entries, setEntries] = useState(initialEntries);
  const [totalCount, setTotalCount] = useState(initialTotalCount);
  const [page, setPage] = useState(initialPage);
  const [perPage, setPerPage] = useState(DEFAULT_PER_PAGE);

  const [statusFilter, setStatusFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isLoading, startTransition] = useTransition();

  const selectedEntry = entries.find((e) => e.id === selectedId) ?? null;
  const panelOpen = !!selectedEntry;
  const totalPages = Math.max(1, Math.ceil(totalCount / perPage));

  const tableHeight = HEADER_HEIGHT + ROW_HEIGHT * perPage + PAGINATION_HEIGHT;

  const fetchEntries = useCallback(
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
        const result = await getWaitlistEntries(filters);
        setEntries(result.entries);
        setTotalCount(result.totalCount);
        setPage(result.page);
      });
    },
    [statusFilter, searchQuery, page, perPage]
  );

  function handleStatusFilter(value: string) {
    setStatusFilter(value);
    setPage(1);
    fetchEntries({ status: value, page: 1 });
  }

  function handleSearch(value: string) {
    setSearchQuery(value);
    setPage(1);
    fetchEntries({ search: value, page: 1 });
  }

  function handlePageChange(newPage: number) {
    setPage(newPage);
    fetchEntries({ page: newPage });
  }

  function handlePerPageChange(value: string) {
    const newPerPage = parseInt(value, 10);
    setPerPage(newPerPage);
    setPage(1);
    fetchEntries({ per_page: newPerPage, page: 1 });
  }

  function selectEntry(id: string) {
    setSelectedId(id);
  }

  function handleClose() {
    setSelectedId(null);
  }

  function handleDetailUpdate() {
    fetchEntries();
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
              placeholder="Search name or email..."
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
              <SelectItem value="approved">Approved</SelectItem>
              <SelectItem value="rejected">Rejected</SelectItem>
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
              {entries.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-center px-4">
                  <p className="text-lg font-medium">No entries found</p>
                  <p className="text-sm text-muted-foreground mt-1">
                    {hasActiveFilters
                      ? "Try adjusting your filters."
                      : "Waitlist entries will appear here when users sign up."}
                  </p>
                </div>
              ) : (
                <>
                  {/* Desktop table */}
                  <div className="hidden md:block">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Name</TableHead>
                          <TableHead className={panelOpen ? "hidden" : ""}>
                            Email
                          </TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead className={panelOpen ? "hidden" : ""}>
                            Date Joined
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {entries.map((entry) => (
                          <TableRow
                            key={entry.id}
                            className={`cursor-pointer hover:bg-muted/50 ${
                              selectedId === entry.id ? "bg-muted" : ""
                            }`}
                            onClick={() => selectEntry(entry.id)}
                          >
                            <TableCell className="font-medium max-w-[200px] truncate">
                              {entry.first_name} {entry.last_name}
                            </TableCell>
                            <TableCell
                              className={`text-muted-foreground ${panelOpen ? "hidden" : ""}`}
                            >
                              {entry.email}
                            </TableCell>
                            <TableCell>
                              <WaitlistStatusBadge status={entry.status} />
                            </TableCell>
                            <TableCell
                              className={`text-muted-foreground ${panelOpen ? "hidden" : ""}`}
                            >
                              {formatRelativeTime(entry.created_at)}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>

                  {/* Mobile cards */}
                  <div className="md:hidden divide-y">
                    {entries.map((entry) => (
                      <button
                        key={entry.id}
                        type="button"
                        className="w-full text-left p-4 hover:bg-muted/50 transition-colors"
                        onClick={() => selectEntry(entry.id)}
                      >
                        <div className="flex items-start justify-between gap-2 mb-1.5">
                          <p className="text-sm font-medium line-clamp-1">
                            {entry.first_name} {entry.last_name}
                          </p>
                          <WaitlistStatusBadge status={entry.status} />
                        </div>
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                          <span>{entry.email}</span>
                          <span>-</span>
                          <span>{formatRelativeTime(entry.created_at)}</span>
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
                    ? `Showing ${start}-${end} of ${totalCount} entries`
                    : "No entries"}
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
              <AdminWaitlistDetail
                key={selectedId}
                entry={selectedEntry!}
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
              <DrawerTitle>Waitlist Entry Detail</DrawerTitle>
            </DrawerHeader>
            <div className="flex-1 min-h-0 overflow-y-auto">
              {selectedEntry ? (
                <AdminWaitlistDetail
                  key={selectedId}
                  entry={selectedEntry}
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
