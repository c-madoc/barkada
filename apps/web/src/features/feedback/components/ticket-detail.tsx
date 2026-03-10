"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { reopenTicket } from "@/features/feedback/actions";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import type { FeedbackTicket } from "@procraft/shared";

// ---------------------------------------------------------------------------
// Badge helpers
// ---------------------------------------------------------------------------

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

interface TicketDetailProps {
  ticket: FeedbackTicket;
}

export function TicketDetail({ ticket }: TicketDetailProps) {
  const router = useRouter();
  const [reopening, setReopening] = useState(false);

  async function handleReopen() {
    setReopening(true);
    const result = await reopenTicket(ticket.id);
    if (result.error) {
      toast.error(result.error);
    } else {
      toast.success("Ticket reopened.");
      router.refresh();
    }
    setReopening(false);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <h2 className="text-2xl font-semibold tracking-tight">
            {ticket.subject}
          </h2>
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

      <div className="flex flex-wrap items-center gap-1.5">
        <CategoryBadge category={ticket.category} />
        <PriorityBadge priority={ticket.priority} />
        <StatusBadge status={ticket.status} />
      </div>
    </div>
  );
}
