"use client";

import Link from "next/link";
import { LifeBuoy } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { FeedbackTicket } from "@procraft/shared";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function relativeTime(date: string): string {
  const seconds = Math.floor((Date.now() - new Date(date).getTime()) / 1000);
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(date).toLocaleDateString("en-US");
}

const categoryLabels: Record<string, string> = {
  bug_report: "Bug Report",
  feature_request: "Feature Request",
  question: "Question",
  account_issue: "Account Issue",
};

function CategoryBadge({ category }: { category: string }) {
  const variantMap: Record<string, "destructive" | "default" | "secondary" | "outline"> = {
    bug_report: "destructive",
    feature_request: "default",
    question: "secondary",
    account_issue: "outline",
  };

  return (
    <Badge variant={variantMap[category] ?? "default"}>
      {categoryLabels[category] ?? category}
    </Badge>
  );
}

function PriorityBadge({ priority }: { priority: string }) {
  if (priority === "low") return <Badge variant="secondary">Low</Badge>;
  if (priority === "medium") return <Badge variant="default">Medium</Badge>;
  if (priority === "high")
    return (
      <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200">
        High
      </Badge>
    );
  if (priority === "urgent")
    return <Badge variant="destructive">Urgent</Badge>;
  return <Badge variant="secondary">{priority}</Badge>;
}

function StatusBadge({ status }: { status: string }) {
  if (status === "open") return <Badge variant="default">Open</Badge>;
  if (status === "in_progress")
    return (
      <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200">
        In Progress
      </Badge>
    );
  if (status === "resolved")
    return (
      <Badge className="bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200">
        Resolved
      </Badge>
    );
  if (status === "closed") return <Badge variant="secondary">Closed</Badge>;
  return <Badge variant="secondary">{status}</Badge>;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

interface TicketListProps {
  tickets: (FeedbackTicket & { latest_message: string | null })[];
}

export function TicketList({ tickets }: TicketListProps) {
  if (tickets.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <LifeBuoy className="size-12 text-muted-foreground/50 mb-4" />
        <h2 className="text-lg font-semibold mb-1">No tickets yet</h2>
        <p className="text-sm text-muted-foreground mb-4">
          Submit a ticket to get help from our support team.
        </p>
        <Button asChild>
          <Link href="/dashboard/support/new">New Ticket</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {tickets.map((ticket) => (
        <Link
          key={ticket.id}
          href={`/dashboard/support/${ticket.id}`}
          className="block"
        >
          <div className="rounded-xl border bg-card p-4 transition-all hover:bg-accent/50 hover:translate-x-0.5">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <h3 className="text-sm font-medium leading-tight">
                {ticket.subject}
              </h3>
              <span className="text-xs text-muted-foreground shrink-0">
                {relativeTime(ticket.updated_at)}
              </span>
            </div>

            {ticket.latest_message && (
              <p className="mt-1.5 text-sm font-light text-muted-foreground line-clamp-1">
                {ticket.latest_message}
              </p>
            )}

            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <CategoryBadge category={ticket.category} />
              <PriorityBadge priority={ticket.priority} />
              <StatusBadge status={ticket.status} />
            </div>
          </div>
        </Link>
      ))}
    </div>
  );
}
