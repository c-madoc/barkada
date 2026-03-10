import { task, logger } from "@trigger.dev/sdk";
import { Resend } from "resend";
import type { ReactElement } from "react";

type EmailPayload = {
  to: string | string[];
  subject: string;
  react: ReactElement;
};

export const sendEmailTask = task({
  id: "send-email",
  retry: {
    maxAttempts: 3,
    factor: 2,
    minTimeoutInMs: 1000,
    maxTimeoutInMs: 10000,
  },
  run: async (payload: EmailPayload) => {
    const resend = new Resend(process.env.RESEND_API_KEY);
    const from = process.env.EMAIL_FROM ?? "App Template <hello@your-domain.com>";

    logger.info("Sending email", {
      to: payload.to,
      subject: payload.subject,
    });

    const { data, error } = await resend.emails.send({
      from,
      to: payload.to,
      subject: payload.subject,
      react: payload.react,
    });

    if (error) {
      logger.error("Email send failed", { error });
      throw new Error(`Email send failed: ${error.message}`);
    }

    logger.info("Email sent", { emailId: data?.id });
    return { emailId: data?.id };
  },
});
