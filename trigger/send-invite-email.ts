import { task, logger } from "@trigger.dev/sdk";
import { Resend } from "resend";
import { InviteEmail } from "../apps/web/src/emails/invite";

type InviteEmailPayload = {
  inviterName: string;
  recipientEmail: string;
  recipientFirstName?: string;
  token: string;
  expiresAt: string;
};

export const sendInviteEmailTask = task({
  id: "send-invite-email",
  retry: {
    maxAttempts: 3,
    factor: 2,
    minTimeoutInMs: 1000,
    maxTimeoutInMs: 10000,
  },
  run: async (payload: InviteEmailPayload) => {
    const resend = new Resend(process.env.RESEND_API_KEY);
    const from = process.env.EMAIL_FROM ?? "App Template <hello@your-domain.com>";
    const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
    const inviteUrl = `${appUrl}/invite/${payload.token}`;

    logger.info("Sending invite email", {
      to: payload.recipientEmail,
      inviter: payload.inviterName,
    });

    const { data, error } = await resend.emails.send({
      from,
      to: payload.recipientEmail,
      subject: `${payload.inviterName} invited you to join ${process.env.APP_NAME || "us"}`,
      react: InviteEmail({
        inviterName: payload.inviterName,
        inviteUrl,
        expiresAt: payload.expiresAt,
        recipientFirstName: payload.recipientFirstName,
      }),
    });

    if (error) {
      logger.error("Invite email send failed", { error });
      throw new Error(`Invite email send failed: ${error.message}`);
    }

    logger.info("Invite email sent", { emailId: data?.id });
    return { emailId: data?.id };
  },
});
