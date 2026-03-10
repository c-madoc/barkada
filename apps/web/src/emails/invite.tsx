import { Heading, Text, Button, Section } from "@react-email/components";
import { EmailLayout } from "./components/layout";
import { APP_NAME } from "@procraft/shared";

type InviteEmailProps = {
  inviterName: string;
  inviteUrl: string;
  expiresAt: string;
  recipientFirstName?: string;
};

export function InviteEmail({ inviterName, inviteUrl, expiresAt, recipientFirstName }: InviteEmailProps) {
  const expiryDate = new Date(expiresAt).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });

  return (
    <EmailLayout preview={`${inviterName} invited you to join ${APP_NAME}`}>
      <Heading as="h1" style={heading}>
        You&apos;re invited!
      </Heading>
      <Text style={paragraph}>
        {recipientFirstName ? `Hi ${recipientFirstName}, ` : ""}
        <strong>{inviterName}</strong> has invited you to join{" "}
        <strong>{APP_NAME}</strong>.
      </Text>
      <Section style={buttonContainer}>
        <Button style={button} href={inviteUrl}>
          Accept Invite
        </Button>
      </Section>
      <Text style={footnote}>
        This invite expires on {expiryDate}. If you didn&apos;t expect this
        email, you can safely ignore it.
      </Text>
    </EmailLayout>
  );
}

const heading = {
  fontSize: "24px",
  fontWeight: "bold" as const,
  color: "#1a1a1a",
  margin: "0 0 16px",
};

const paragraph = {
  fontSize: "16px",
  lineHeight: "26px",
  color: "#484848",
  margin: "0 0 24px",
};

const buttonContainer = {
  textAlign: "center" as const,
  margin: "0 0 24px",
};

const button = {
  backgroundColor: "#18181b",
  borderRadius: "6px",
  color: "#ffffff",
  fontSize: "16px",
  fontWeight: "bold" as const,
  textDecoration: "none",
  textAlign: "center" as const,
  display: "inline-block",
  padding: "12px 24px",
};

const footnote = {
  fontSize: "13px",
  lineHeight: "20px",
  color: "#898989",
  margin: "0",
};
