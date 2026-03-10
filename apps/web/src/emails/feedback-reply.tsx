import { Heading, Text, Button, Section } from "@react-email/components";
import { EmailLayout } from "./components/layout";
import { APP_NAME } from "@procraft/shared";

type FeedbackReplyEmailProps = {
  ticketSubject: string;
  replyBody: string;
  ticketUrl: string;
};

export function FeedbackReplyEmail({
  ticketSubject,
  replyBody,
  ticketUrl,
}: FeedbackReplyEmailProps) {
  return (
    <EmailLayout preview={`New reply on your ticket: ${ticketSubject}`}>
      <Heading as="h1" style={heading}>
        New Reply on Your Ticket
      </Heading>
      <Text style={paragraph}>
        A support team member has replied to your ticket:{" "}
        <strong>{ticketSubject}</strong>
      </Text>
      <Section style={replyBox}>
        <Text style={replyText}>{replyBody}</Text>
      </Section>
      <Section style={buttonContainer}>
        <Button style={button} href={ticketUrl}>
          View Ticket
        </Button>
      </Section>
      <Text style={footnote}>
        If you have further questions, you can reply directly in the app.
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

const replyBox = {
  backgroundColor: "#f4f4f5",
  borderLeft: "4px solid #18181b",
  borderRadius: "4px",
  padding: "16px 20px",
  margin: "0 0 24px",
};

const replyText = {
  fontSize: "15px",
  lineHeight: "24px",
  color: "#484848",
  margin: "0",
  whiteSpace: "pre-wrap" as const,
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
