import {
  Body,
  Container,
  Head,
  Hr,
  Html,
  Preview,
  Section,
  Text,
} from "@react-email/components";
import type { ReactNode } from "react";
import { APP_NAME } from "@procraft/shared";

type EmailLayoutProps = {
  preview: string;
  children: ReactNode;
};

export function EmailLayout({ preview, children }: EmailLayoutProps) {
  return (
    <Html>
      <Head />
      <Preview>{preview}</Preview>
      <Body style={body}>
        <Container style={container}>
          <Section style={header}>
            <Text style={logo}>{APP_NAME}</Text>
          </Section>
          <Section style={content}>{children}</Section>
          <Hr style={hr} />
          <Section style={footer}>
            <Text style={footerText}>{APP_NAME}</Text>
            <Text style={footerText}>
              This is an automated email. Please do not reply.
            </Text>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}

const body = {
  backgroundColor: "#f4f4f5",
  fontFamily:
    '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
};

const container = {
  backgroundColor: "#ffffff",
  margin: "0 auto",
  padding: "20px 0 32px",
  marginBottom: "64px",
  maxWidth: "560px",
  borderRadius: "8px",
};

const header = {
  padding: "32px 48px 0",
};

const logo = {
  fontSize: "24px",
  fontWeight: "bold" as const,
  color: "#1a1a1a",
  margin: "0",
};

const content = {
  padding: "24px 48px",
};

const hr = {
  borderColor: "#e4e4e7",
  margin: "20px 48px",
};

const footer = {
  padding: "0 48px 12px",
};

const footerText = {
  fontSize: "12px",
  color: "#a1a1aa",
  margin: "0 0 4px",
};
