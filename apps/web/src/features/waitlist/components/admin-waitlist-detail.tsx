"use client";

import { useTransition } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { toast } from "sonner";
import { Check, X, XIcon } from "lucide-react";
import {
  approveWaitlistEntry,
  rejectWaitlistEntry,
} from "@/features/waitlist/admin-actions";
import type { WaitlistEntry } from "@procraft/shared";

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

interface AdminWaitlistDetailProps {
  entry: WaitlistEntry;
  onUpdate?: () => void;
  onClose?: () => void;
}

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

function formatTimestamp(dateString: string): string {
  return new Date(dateString).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

// ---------------------------------------------------------------------------
// Main Detail Component
// ---------------------------------------------------------------------------

export function AdminWaitlistDetail({
  entry,
  onUpdate,
  onClose,
}: AdminWaitlistDetailProps) {
  const [isApprovePending, startApproveTransition] = useTransition();
  const [isRejectPending, startRejectTransition] = useTransition();

  const fullName = [entry.first_name, entry.last_name]
    .filter(Boolean)
    .join(" ");

  const initials = [entry.first_name, entry.last_name]
    .filter(Boolean)
    .map((n) => n![0])
    .join("")
    .toUpperCase();

  function handleApprove() {
    startApproveTransition(async () => {
      const result = await approveWaitlistEntry(entry.id);
      if (result && "error" in result) {
        toast.error(result.error as string);
      } else {
        toast.success(`Approved ${fullName}.`);
        onUpdate?.();
      }
    });
  }

  function handleReject() {
    startRejectTransition(async () => {
      const result = await rejectWaitlistEntry(entry.id);
      if (result && "error" in result) {
        toast.error(result.error as string);
      } else {
        toast.success(`Rejected ${fullName}.`);
        onUpdate?.();
      }
    });
  }

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="shrink-0 p-4 md:p-6 pb-4 space-y-4 border-b bg-background">
        <div className="flex items-start gap-4">
          <div className="size-12 rounded-full bg-muted flex items-center justify-center shrink-0">
            <span className="text-sm font-medium text-muted-foreground">
              {initials || "?"}
            </span>
          </div>
          <div className="flex-1 min-w-0">
            <h2 className="text-xl font-semibold truncate">{fullName || "Unknown"}</h2>
            <p className="text-sm text-muted-foreground truncate">{entry.email}</p>
            <div className="flex items-center gap-2 mt-2">
              <WaitlistStatusBadge status={entry.status} />
            </div>
          </div>
          {onClose && (
            <Button variant="ghost" size="icon" className="size-8 shrink-0" onClick={onClose}>
              <X className="size-4" />
              <span className="sr-only">Close</span>
            </Button>
          )}
        </div>

        {/* Action buttons for pending entries */}
        {entry.status === "pending" && (
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              onClick={handleApprove}
              disabled={isApprovePending || isRejectPending}
              className="flex-1"
            >
              <Check className="size-3 mr-1" />
              {isApprovePending ? "Approving..." : "Approve"}
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={handleReject}
              disabled={isApprovePending || isRejectPending}
              className="flex-1"
            >
              <XIcon className="size-3 mr-1" />
              {isRejectPending ? "Rejecting..." : "Reject"}
            </Button>
          </div>
        )}
      </div>

      {/* Scrollable content */}
      <div className="flex-1 overflow-y-auto p-4 md:p-6 pt-4">
        <div className="space-y-6">
          {/* Details */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold">Details</h3>
            <div className="grid grid-cols-2 gap-y-2 text-sm">
              <span className="text-muted-foreground">Date joined</span>
              <span>{formatTimestamp(entry.created_at)}</span>
              {entry.approved_at && (
                <>
                  <span className="text-muted-foreground">Approved at</span>
                  <span>{formatTimestamp(entry.approved_at)}</span>
                </>
              )}
            </div>
          </div>

          <Separator />

          {/* Status info */}
          {entry.status === "approved" && (
            <div className="rounded-md bg-green-50 dark:bg-green-950/30 border border-green-200 dark:border-green-900 p-4">
              <p className="text-sm text-green-800 dark:text-green-200">
                This entry has been approved. An invitation email has been sent to{" "}
                {entry.email}.
              </p>
            </div>
          )}

          {entry.status === "rejected" && (
            <div className="rounded-md bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 p-4">
              <p className="text-sm text-red-800 dark:text-red-200">
                This entry has been rejected.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
