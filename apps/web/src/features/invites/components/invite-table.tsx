"use client";

import { useTransition, useState } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { revokeInvite } from "@/features/invites/actions";
import { toast } from "sonner";

interface Invite {
  id: string;
  email: string;
  status: string;
  created_at: string;
  expires_at: string;
}

interface InviteTableProps {
  invites: Invite[];
  stats: {
    used: number;
    limit: number;
    remaining: number;
    period_days: number;
    accepted_total: number;
  } | null;
}

function relativeTime(date: string): string {
  const seconds = Math.floor(
    (Date.now() - new Date(date).getTime()) / 1000
  );
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(date).toLocaleDateString("en-US");
}

function StatusBadge({ status }: { status: string }) {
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

export function InviteTable({ invites, stats }: InviteTableProps) {
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  function handleRevoke(inviteId: string) {
    setRevokingId(inviteId);
    startTransition(async () => {
      const result = await revokeInvite(inviteId);
      setRevokingId(null);
      if (result.error) {
        toast.error(result.error);
      } else {
        toast.success("Invite revoked");
      }
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Sent invites</CardTitle>
        <CardDescription>
          {stats && stats.accepted_total > 0 ? (
            <span>
              {stats.accepted_total}{" "}
              {stats.accepted_total === 1 ? "person" : "people"} joined
              from your invites
            </span>
          ) : (
            <span>Invites you have sent will appear here.</span>
          )}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {invites.length === 0 ? (
          <p className="text-sm text-muted-foreground py-4 text-center">
            No invites sent yet.
          </p>
        ) : (
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Email</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="hidden sm:table-cell">
                    Sent
                  </TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {invites.map((invite) => (
                  <TableRow key={invite.id}>
                    <TableCell className="font-medium">
                      {invite.email}
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={invite.status} />
                    </TableCell>
                    <TableCell className="hidden sm:table-cell text-muted-foreground">
                      {relativeTime(invite.created_at)}
                    </TableCell>
                    <TableCell className="text-right">
                      {invite.status === "pending" ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleRevoke(invite.id)}
                          disabled={revokingId === invite.id}
                        >
                          Revoke
                        </Button>
                      ) : (
                        <span className="text-sm text-muted-foreground">
                          &mdash;
                        </span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
