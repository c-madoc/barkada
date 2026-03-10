import { task, logger } from "@trigger.dev/sdk";
import { Resend } from "resend";
import { createClient } from "@supabase/supabase-js";
import { FeedbackUrgentEmail } from "../apps/web/src/emails/feedback-urgent";

type FeedbackUrgentEmailPayload = {
  ticketId: string;
  subject: string;
  category: string;
  userId: string;
};

export const sendFeedbackUrgentEmailTask = task({
  id: "send-feedback-urgent-email",
  retry: {
    maxAttempts: 3,
    factor: 2,
    minTimeoutInMs: 1000,
    maxTimeoutInMs: 10000,
  },
  run: async (payload: FeedbackUrgentEmailPayload) => {
    const resend = new Resend(process.env.RESEND_API_KEY);
    const from = process.env.EMAIL_FROM ?? "App Template <hello@your-domain.com>";
    const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
    const adminUrl = `${appUrl}/admin/support`;

    const supabase = createClient(
      process.env.SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    );

    // Fetch the ticket body for the preview
    const { data: ticket, error: ticketError } = await supabase
      .from("feedback_tickets")
      .select("body")
      .eq("id", payload.ticketId)
      .single();

    if (ticketError || !ticket) {
      logger.error("Failed to fetch ticket", { ticketId: payload.ticketId, error: ticketError });
      throw new Error(`Failed to fetch ticket: ${ticketError?.message ?? "not found"}`);
    }

    const bodyPreview =
      ticket.body.length > 200
        ? ticket.body.slice(0, 200) + "..."
        : ticket.body;

    // Fetch all admin emails
    const { data: admins, error: adminsError } = await supabase
      .from("profiles")
      .select("email")
      .eq("role", "admin");

    if (adminsError) {
      logger.error("Failed to fetch admin emails", { error: adminsError });
      throw new Error(`Failed to fetch admin emails: ${adminsError.message}`);
    }

    if (!admins || admins.length === 0) {
      logger.warn("No admin users found to notify");
      return { sent: 0 };
    }

    logger.info("Sending urgent feedback emails to admins", {
      ticketId: payload.ticketId,
      adminCount: admins.length,
    });

    let sent = 0;

    for (const admin of admins) {
      if (!admin.email) continue;

      const { data, error } = await resend.emails.send({
        from,
        to: admin.email,
        subject: `Urgent support ticket: ${payload.subject}`,
        react: FeedbackUrgentEmail({
          subject: payload.subject,
          category: payload.category,
          bodyPreview,
          adminUrl,
        }),
      });

      if (error) {
        logger.error("Failed to send urgent email to admin", {
          email: admin.email,
          error,
        });
      } else {
        logger.info("Urgent feedback email sent", {
          email: admin.email,
          emailId: data?.id,
        });
        sent++;
      }
    }

    logger.info("Urgent feedback email batch complete", {
      sent,
      total: admins.length,
    });
    return { sent, total: admins.length };
  },
});
