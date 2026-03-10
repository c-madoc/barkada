import Link from "next/link";
import { notFound } from "next/navigation";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { getTicketDetail } from "@/features/feedback/actions";
import { TicketDetail } from "@/features/feedback/components/ticket-detail";
import { TicketConversation } from "@/features/feedback/components/ticket-conversation";

export default async function TicketDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const result = await getTicketDetail(id);

  if ("error" in result) {
    notFound();
  }

  const { ticket, messages, attachments } = result;

  return (
    <div className="space-y-8">
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink asChild>
              <Link href="/dashboard/support">Support</Link>
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>Ticket</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <TicketDetail ticket={ticket} />
      <TicketConversation
        ticket={ticket}
        messages={messages}
        attachments={attachments}
      />
    </div>
  );
}
