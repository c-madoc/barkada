"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { toast } from "sonner";
import { Mail, X, XIcon } from "lucide-react";
import { revokeInvite } from "@/features/invites/actions";

// ---------------------------------------------------------------------------
// Types (matches AdminInvite from admin-invite-table.tsx)
// ---------------------------------------------------------------------------

export interface AdminInvite {
  id: string;
  invited_by: string;
  inviter_first_name: string | null;
  inviter_last_name: string | null;
  email: string;
  first_name: string | null;
  last_name: string | null;
  role: string;
  status: string;
  accepted_by: string | null;
  accepted_by_first_name: string | null;
  accepted_by_last_name: string | null;
  expires_at: string;
  accepted_at: string | null;
  created_at: string;
  total_count: number;
}

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

interface AdminInviteDetailProps {
  invite: AdminInvite;
  onUpdate?: () => void;
  onClose?: () => void;
}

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

function formatTimestamp(dateString: string): string {
  return new Date(dateString).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function formatName(first: string | null, last: string | null): string {
  return [first, last].filter(Boolean).join(" ") || "Unknown";
}

// ---------------------------------------------------------------------------
// Main Detail Component
// ---------------------------------------------------------------------------

export function AdminInviteDetail({
  invite,
  onUpdate,
  onClose,
}: AdminInviteDetailProps) {
  const router = useRouter();
  const [isRevokePending, startRevokeTransition] = useTransition();

  const recipientName =
    invite.first_name || invite.last_name
      ? formatName(invite.first_name, invite.last_name)
      : null;

  const initials = [invite.first_name, invite.last_name]
    .filter(Boolean)
    .map((n) => n![0])
    .join("")
    .toUpperCase();

  function handleRevoke() {
    startRevokeTransition(async () => {
      const result = await revokeInvite(invite.id);
      if (result.error) {
        toast.error(result.error);
      } else {
        toast.success("Invite revoked");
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
            {initials ? (
              <span className="text-sm font-medium text-muted-foreground">{initials}</span>
            ) : (
              <Mail className="size-5 text-muted-foreground" />
            )}
          </div>
          <div className="flex-1 min-w-0">
            {recipientName ? (
              <>
                <h2 className="text-xl font-semibold truncate">{recipientName}</h2>
                <p className="text-sm text-muted-foreground truncate">{invite.email}</p>
              </>
            ) : (
              <h2 className="text-xl font-semibold truncate">{invite.email}</h2>
            )}
            <div className="flex items-center gap-2 mt-2">
              <InviteStatusBadge status={invite.status} />
              <Badge variant="outline" className="capitalize">
                {invite.role}
              </Badge>
            </div>
          </div>
          {onClose && (
            <Button variant="ghost" size="icon" className="size-8 shrink-0" onClick={onClose}>
              <X className="size-4" />
              <span className="sr-only">Close</span>
            </Button>
          )}
        </div>
      </div>

      {/* Scrollable content */}
      <div className="flex-1 overflow-y-auto p-4 md:p-6 pt-4">
        <div className="space-y-6">
          {/* Details */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold">Details</h3>
            <div className="grid grid-cols-2 gap-y-2 text-sm">
              <span className="text-muted-foreground">Invited by</span>
              <button
                type="button"
                className="text-left hover:text-foreground hover:underline transition-colors"
                onClick={() => router.push(`/admin/users?selected=${invite.invited_by}`)}
              >
                {formatName(invite.inviter_first_name, invite.inviter_last_name)}
              </button>
              <span className="text-muted-foreground">Sent</span>
              <span>{formatTimestamp(invite.created_at)}</span>
              <span className="text-muted-foreground">Expires</span>
              <span>{formatTimestamp(invite.expires_at)}</span>
              {invite.accepted_at && (
                <>
                  <span className="text-muted-foreground">Accepted</span>
                  <span>{formatTimestamp(invite.accepted_at)}</span>
                </>
              )}
              {invite.accepted_by && (
                <>
                  <span className="text-muted-foreground">Accepted by</span>
                  <span>
                    {formatName(invite.accepted_by_first_name, invite.accepted_by_last_name)}
                  </span>
                </>
              )}
            </div>
          </div>

          <Separator />

          {/* Actions / Status info */}
          {invite.status === "pending" && (
            <Button
              variant="destructive"
              onClick={handleRevoke}
              disabled={isRevokePending}
              className="w-full"
            >
              <XIcon className="size-4 mr-2" />
              {isRevokePending ? "Revoking..." : "Revoke Invite"}
            </Button>
          )}

          {invite.status === "accepted" && (
            <div className="rounded-md bg-green-50 dark:bg-green-950/30 border border-green-200 dark:border-green-900 p-4">
              <p className="text-sm text-green-800 dark:text-green-200">
                This invite has been accepted by{" "}
                {formatName(
                  invite.accepted_by_first_name,
                  invite.accepted_by_last_name
                )}
                .
              </p>
            </div>
          )}

          {invite.status === "expired" && (
            <div className="rounded-md bg-muted border p-4">
              <p className="text-sm text-muted-foreground">
                This invite has expired.
              </p>
            </div>
          )}

          {invite.status === "revoked" && (
            <div className="rounded-md bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 p-4">
              <p className="text-sm text-red-800 dark:text-red-200">
                This invite has been revoked.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
