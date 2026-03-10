import { task, logger } from "@trigger.dev/sdk";
import { Resend } from "resend";
import { FeedbackReplyEmail } from "../apps/web/src/emails/feedback-reply";

type FeedbackReplyEmailPayload = {
  recipientEmail: string;
  ticketId: string;
  ticketSubject: string;
  replyBody: string;
};

export const sendFeedbackReplyEmailTask = task({
  id: "send-feedback-reply-email",
  retry: {
    maxAttempts: 3,
    factor: 2,
    minTimeoutInMs: 1000,
    maxTimeoutInMs: 10000,
  },
  run: async (payload: FeedbackReplyEmailPayload) => {
    const resend = new Resend(process.env.RESEND_API_KEY);
    const from = process.env.EMAIL_FROM ?? "App Template <hello@your-domain.com>";
    const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
    const ticketUrl = `${appUrl}/dashboard/support/${payload.ticketId}`;

    logger.info("Sending feedback reply email", {
      to: payload.recipientEmail,
      ticketId: payload.ticketId,
    });

    const { data, error } = await resend.emails.send({
      from,
      to: payload.recipientEmail,
      subject: `New reply on your ticket: ${payload.ticketSubject}`,
      react: FeedbackReplyEmail({
        ticketSubject: payload.ticketSubject,
        replyBody: payload.replyBody,
        ticketUrl,
      }),
    });

    if (error) {
      logger.error("Feedback reply email send failed", { error });
      throw new Error(`Feedback reply email send failed: ${error.message}`);
    }

    logger.info("Feedback reply email sent", { emailId: data?.id });
    return { emailId: data?.id };
  },
});
