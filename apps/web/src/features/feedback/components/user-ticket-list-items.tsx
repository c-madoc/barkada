"use client";

import { TableCell, TableRow } from "@/components/ui/table";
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

type TicketWithPreview = FeedbackTicket & { latest_message: string | null };

// ---------------------------------------------------------------------------
// Desktop Table Row
// ---------------------------------------------------------------------------

export function UserTicketRow({
  ticket,
  isSelected,
  panelOpen,
  onClick,
}: {
  ticket: TicketWithPreview;
  isSelected: boolean;
  panelOpen: boolean;
  onClick: () => void;
}) {
  return (
    <TableRow
      className={`cursor-pointer hover:bg-muted/50 ${isSelected ? "bg-muted" : ""}`}
      onClick={onClick}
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
  );
}

// ---------------------------------------------------------------------------
// Mobile Card
// ---------------------------------------------------------------------------

export function UserMobileTicketCard({
  ticket,
  onClick,
}: {
  ticket: TicketWithPreview;
  onClick: () => void;
}) {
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
  );
}
