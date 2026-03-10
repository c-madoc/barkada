import { Heading, Text } from "@react-email/components";
import { EmailLayout } from "./components/layout";
import { APP_NAME } from "@procraft/shared";

type WelcomeEmailProps = {
  firstName: string;
};

export function WelcomeEmail({ firstName }: WelcomeEmailProps) {
  return (
    <EmailLayout preview={`Welcome to ${APP_NAME}, ${firstName}!`}>
      <Heading as="h1" style={heading}>
        Welcome, {firstName}!
      </Heading>
      <Text style={paragraph}>
        Thanks for signing up for {APP_NAME}. We&apos;re excited to have you on
        board.
      </Text>
      <Text style={paragraph}>
        If you have any questions, just reply to this email.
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
  margin: "0 0 12px",
};
