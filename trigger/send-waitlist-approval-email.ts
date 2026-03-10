import { task, logger } from "@trigger.dev/sdk";
import { Resend } from "resend";
import { WaitlistApprovalEmail } from "../apps/web/src/emails/waitlist-approval";

type WaitlistApprovalEmailPayload = {
  recipientEmail: string;
  firstName: string;
  token: string;
};

export const sendWaitlistApprovalEmailTask = task({
  id: "send-waitlist-approval-email",
  retry: {
    maxAttempts: 3,
    factor: 2,
    minTimeoutInMs: 1000,
    maxTimeoutInMs: 10000,
  },
  run: async (payload: WaitlistApprovalEmailPayload) => {
    const resend = new Resend(process.env.RESEND_API_KEY);
    const from = process.env.EMAIL_FROM ?? "App Template <hello@your-domain.com>";
    const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

    const signupUrl = `${appUrl}/auth?mode=signup&waitlist_token=${payload.token}`;

    logger.info("Sending waitlist approval email", {
      to: payload.recipientEmail,
    });

    const { data, error } = await resend.emails.send({
      from,
      to: payload.recipientEmail,
      subject: `You're approved to join ${process.env.APP_NAME || "us"}!`,
      react: WaitlistApprovalEmail({
        firstName: payload.firstName,
        signupUrl,
      }),
    });

    if (error) {
      logger.error("Waitlist approval email send failed", { error });
      throw new Error(`Waitlist approval email send failed: ${error.message}`);
    }

    logger.info("Waitlist approval email sent", { emailId: data?.id });
    return { emailId: data?.id };
  },
});
