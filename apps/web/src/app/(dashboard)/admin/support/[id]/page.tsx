import { notFound } from "next/navigation";
import {
  getAdminTicketDetail,
  getAdminUsers,
} from "@/features/feedback/admin-actions";
import { AdminTicketDetail } from "@/features/feedback/components/admin-ticket-detail";

export default async function AdminSupportDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const [result, adminUsers] = await Promise.all([
    getAdminTicketDetail(id),
    getAdminUsers(),
  ]);

  if ("error" in result) {
    notFound();
  }

  return (
    <div className="space-y-8">
      <div className="hidden md:block">
        <h1 className="text-3xl font-bold tracking-tight">{result.ticket.subject}</h1>
        <p className="text-muted-foreground">
          Manage this support ticket.
        </p>
      </div>
      <AdminTicketDetail
        ticket={result.ticket}
        messages={result.messages}
        attachments={result.attachments}
        adminUsers={adminUsers}
      />
    </div>
  );
}
