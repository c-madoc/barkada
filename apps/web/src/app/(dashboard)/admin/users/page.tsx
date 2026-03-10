import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { getUsers, getUserActivity, getUserCount } from "@/features/admin/queries";
import { getAdminInvites, getInviteCount } from "@/features/invites/queries";
import { getWaitlistEntries, getWaitlistCount } from "@/features/waitlist/admin-actions";
import { UserSearch } from "./user-search";
import { UserFilters } from "./user-filters";
import { UserTable } from "./user-table";
import { ViewSwitcher } from "./view-switcher";
import { AdminInviteTable } from "@/features/invites/components/admin-invite-table";
import { AdminWaitlistTable } from "@/features/waitlist/components/admin-waitlist-table";
import type { UserSearchParams } from "@/features/admin/types";

type View = "users" | "invites" | "waitlist";

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<UserSearchParams & { view?: string }>;
}) {
  const params = await searchParams;
  const view = (params.view as View) || "users";
  const supabase = await createClient();

  const {
    data: { user: currentUser },
  } = await supabase.auth.getUser();

  // Always fetch all three counts for the switcher badges
  const [userCount, inviteCount, waitlistCount] = await Promise.all([
    getUserCount(),
    getInviteCount(),
    getWaitlistCount(),
  ]);

  const counts = { users: userCount, invites: inviteCount, waitlist: waitlistCount };

  return (
    <div className="space-y-8">
      <div className="hidden md:flex md:items-center md:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Users & Access</h1>
          <p className="text-muted-foreground">
            Manage users, invitations, and waitlist.
          </p>
        </div>
      </div>

      <Suspense>
        <ViewSwitcher counts={counts} />
      </Suspense>

      {view === "users" && (
        <UsersView params={params} currentUserId={currentUser?.id ?? ""} />
      )}

      {view === "invites" && <InvitesView />}

      {view === "waitlist" && <WaitlistView />}
    </div>
  );
}

async function UsersView({
  params,
  currentUserId,
}: {
  params: UserSearchParams;
  currentUserId: string;
}) {
  const { users, pagination } = await getUsers(params);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-4">
        <Suspense>
          <UserSearch />
        </Suspense>
        <Suspense>
          <UserFilters />
        </Suspense>
      </div>

      <UserTable
        users={users}
        currentUserId={currentUserId}
        pagination={pagination}
        fetchUserActivity={async (userId: string, offset?: number) => {
          "use server";
          return getUserActivity(userId, offset);
        }}
      />
    </div>
  );
}

async function InvitesView() {
  const { invites, totalCount, page } = await getAdminInvites({});

  return (
    <AdminInviteTable
      initialInvites={invites}
      initialTotalCount={totalCount}
      initialPage={page}
    />
  );
}

async function WaitlistView() {
  const { entries, totalCount, page } = await getWaitlistEntries();

  return (
    <AdminWaitlistTable
      initialEntries={entries}
      initialTotalCount={totalCount}
      initialPage={page}
    />
  );
}
