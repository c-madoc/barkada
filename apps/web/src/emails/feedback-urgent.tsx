import { Heading, Text, Button, Section } from "@react-email/components";
import { EmailLayout } from "./components/layout";
import { APP_NAME } from "@procraft/shared";

type FeedbackUrgentEmailProps = {
  subject: string;
  category: string;
  bodyPreview: string;
  adminUrl: string;
};

const categoryLabels: Record<string, string> = {
  bug: "Bug Report",
  feature_request: "Feature Request",
  general: "General",
  account: "Account",
};

export function FeedbackUrgentEmail({
  subject,
  category,
  bodyPreview,
  adminUrl,
}: FeedbackUrgentEmailProps) {
  const formattedCategory = categoryLabels[category] ?? category;

  return (
    <EmailLayout preview={`Urgent support ticket: ${subject}`}>
      <Heading as="h1" style={heading}>
        Urgent Support Ticket
      </Heading>
      <Text style={paragraph}>
        A user has submitted an urgent support ticket.
      </Text>
      <Section style={detailsBox}>
        <Text style={detailLabel}>Subject</Text>
        <Text style={detailValue}>{subject}</Text>
        <Text style={detailLabel}>Category</Text>
        <Text style={detailValue}>{formattedCategory}</Text>
        <Text style={detailLabel}>Message</Text>
        <Text style={detailValue}>{bodyPreview}</Text>
      </Section>
      <Section style={buttonContainer}>
        <Button style={button} href={adminUrl}>
          View in Admin
        </Button>
      </Section>
      <Text style={footnote}>
        This notification was sent because the ticket was marked as urgent.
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

const detailsBox = {
  backgroundColor: "#f4f4f5",
  borderRadius: "6px",
  padding: "20px 24px",
  margin: "0 0 24px",
};

const detailLabel = {
  fontSize: "12px",
  fontWeight: "600" as const,
  color: "#898989",
  textTransform: "uppercase" as const,
  letterSpacing: "0.5px",
  margin: "0 0 4px",
};

const detailValue = {
  fontSize: "15px",
  lineHeight: "22px",
  color: "#1a1a1a",
  margin: "0 0 16px",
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
