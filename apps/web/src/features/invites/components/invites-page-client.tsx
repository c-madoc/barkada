"use client";

import { useInvites } from "@/features/invites/use-invites";
import { InviteForm } from "./invite-form";
import { InviteTable } from "./invite-table";
import { Skeleton } from "@/components/ui/skeleton";

interface InvitesPageClientProps {
  userId: string;
}

export function InvitesPageClient({ userId }: InvitesPageClientProps) {
  const { invites, stats, loading } = useInvites(userId);

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-[140px] w-full rounded-xl" />
        <Skeleton className="h-[300px] w-full rounded-xl" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <InviteForm stats={stats} />
      <InviteTable invites={invites} stats={stats} />
    </div>
  );
}
