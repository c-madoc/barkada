import { createClient } from "@/lib/supabase/server";
import { getMyTickets } from "@/features/feedback/actions";
import { UserTicketTable } from "@/features/feedback/components/user-ticket-table";

export default async function SupportPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const result = await getMyTickets();

  return (
    <UserTicketTable
      userId={user!.id}
      initialTickets={result.tickets}
      initialTotalCount={result.totalCount}
      initialPage={result.page}
    />
  );
}
