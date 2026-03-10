"use client";

import {
  TableCell,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  CategoryBadge,
  PriorityBadge,
  StatusBadge,
  formatRelativeTime,
} from "./feedback-badges";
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

// ---------------------------------------------------------------------------
// Desktop Table Row
// ---------------------------------------------------------------------------

export function TicketRow({
  ticket,
  isSelected,
  panelOpen,
  onClick,
}: {
  ticket: TicketWithProfiles;
  isSelected: boolean;
  panelOpen: boolean;
  onClick: () => void;
}) {
  const submitter =
    [ticket.submitter_first_name, ticket.submitter_last_name]
      .filter(Boolean)
      .join(" ") || "Unknown";
  const assignee = ticket.assigned_to
    ? [ticket.assignee_first_name, ticket.assignee_last_name]
        .filter(Boolean)
        .join(" ") || "Assigned"
    : "Unassigned";

  return (
    <TableRow
      className={`cursor-pointer hover:bg-muted/50 ${isSelected ? "bg-muted" : ""}`}
      onClick={onClick}
    >
      <TableCell className="font-medium max-w-[200px] truncate">
        {ticket.subject}
      </TableCell>
      <TableCell
        className={`text-muted-foreground ${panelOpen ? "hidden" : ""}`}
      >
        {submitter}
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
        {assignee}
      </TableCell>
      <TableCell
        className={`text-muted-foreground ${panelOpen ? "hidden" : ""}`}
      >
        {formatRelativeTime(ticket.created_at)}
      </TableCell>
    </TableRow>
  );
}

// ---------------------------------------------------------------------------
// Mobile Card
// ---------------------------------------------------------------------------

export function MobileTicketCard({
  ticket,
  onClick,
}: {
  ticket: TicketWithProfiles;
  onClick: () => void;
}) {
  const submitter =
    [ticket.submitter_first_name, ticket.submitter_last_name]
      .filter(Boolean)
      .join(" ") || "Unknown";

  return (
    <button
      type="button"
      className="w-full text-left p-4 hover:bg-muted/50 transition-colors"
      onClick={onClick}
    >
      <div className="flex items-start justify-between gap-2 mb-1.5">
        <p className="text-sm font-medium line-clamp-1">{ticket.subject}</p>
        <StatusBadge status={ticket.status} />
      </div>
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <span>{submitter}</span>
        <span>-</span>
        <span>{formatRelativeTime(ticket.created_at)}</span>
      </div>
      <div className="flex items-center gap-1.5 mt-2">
        <CategoryBadge category={ticket.category} />
        <PriorityBadge priority={ticket.priority} />
      </div>
    </button>
  );
}

// ---------------------------------------------------------------------------
// Pagination
// ---------------------------------------------------------------------------

export function TicketPagination({
  page,
  totalPages,
  totalCount,
  isLoading,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  totalCount: number;
  isLoading: boolean;
  onPageChange: (page: number) => void;
}) {
  return (
    <div className="flex items-center justify-between px-4 py-3">
      <p className="text-sm text-muted-foreground">
        Page {page} of {totalPages} ({totalCount} tickets)
      </p>
      <div className="flex items-center gap-1">
        <Button
          variant="outline"
          size="icon"
          className="size-8"
          disabled={page <= 1 || isLoading}
          onClick={() => onPageChange(page - 1)}
        >
          <ChevronLeft className="size-4" />
        </Button>
        {Array.from({ length: Math.min(totalPages, 5) }, (_, i) => {
          let pageNum: number;
          if (totalPages <= 5) {
            pageNum = i + 1;
          } else if (page <= 3) {
            pageNum = i + 1;
          } else if (page >= totalPages - 2) {
            pageNum = totalPages - 4 + i;
          } else {
            pageNum = page - 2 + i;
          }
          return (
            <Button
              key={pageNum}
              variant={pageNum === page ? "default" : "outline"}
              size="icon"
              className="size-8"
              disabled={isLoading}
              onClick={() => onPageChange(pageNum)}
            >
              {pageNum}
            </Button>
          );
        })}
        <Button
          variant="outline"
          size="icon"
          className="size-8"
          disabled={page >= totalPages || isLoading}
          onClick={() => onPageChange(page + 1)}
        >
          <ChevronRight className="size-4" />
        </Button>
      </div>
    </div>
  );
}
