import { Heading, Text, Button, Section } from "@react-email/components";
import { EmailLayout } from "./components/layout";
import { APP_NAME } from "@procraft/shared";

type WaitlistApprovalEmailProps = {
  firstName: string;
  signupUrl: string;
};

export function WaitlistApprovalEmail({
  firstName,
  signupUrl,
}: WaitlistApprovalEmailProps) {
  return (
    <EmailLayout preview={`You've been approved to join ${APP_NAME}!`}>
      <Heading as="h1" style={heading}>
        You&apos;re in!
      </Heading>
      <Text style={paragraph}>
        Great news, <strong>{firstName}</strong>! You&apos;ve been approved to
        join <strong>{APP_NAME}</strong>. Click below to create your account.
      </Text>
      <Section style={buttonContainer}>
        <Button style={button} href={signupUrl}>
          Create Your Account
        </Button>
      </Section>
      <Text style={footnote}>
        Your details have been pre-filled to make signup quick and easy. If you
        didn&apos;t request this, you can safely ignore this email.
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
