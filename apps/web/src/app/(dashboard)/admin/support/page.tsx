import { getAllTickets, getAdminUsers } from "@/features/feedback/admin-actions";
import { AdminTicketTable } from "@/features/feedback/components/admin-ticket-table";

export default async function AdminSupportPage() {
  const [ticketsResult, adminUsers] = await Promise.all([
    getAllTickets(),
    getAdminUsers(),
  ]);

  return (
    <AdminTicketTable
      initialTickets={ticketsResult.tickets}
      initialTotalCount={ticketsResult.totalCount}
      initialPage={ticketsResult.page}
      adminUsers={adminUsers}
    />
  );
}
