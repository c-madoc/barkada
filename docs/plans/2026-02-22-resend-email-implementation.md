# Resend Email Integration Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Set up Resend as the app's email sending layer with React Email templates and Trigger.dev background delivery.

**Architecture:** App code triggers a Trigger.dev task with template name + props. The task renders a React Email JSX template and sends it via Resend's API. Supabase continues to handle its own auth emails independently.

**Tech Stack:** Resend SDK, React Email components, Trigger.dev v4 tasks, Next.js 16

**References:**
- Design doc: `docs/plans/2026-02-22-resend-email-design.md`
- Trigger.dev skill: `trigger-tasks`
- Existing trigger task pattern: `trigger/example.ts`
- Existing feature pattern: `src/features/auth/actions.ts`

---

### Task 1: Install dependencies

**Files:**
- Modify: `package.json`

**Step 1: Install Resend and React Email**

Run:
```bash
npm install resend @react-email/components
```

**Step 2: Verify installation**

Run:
```bash
npm ls resend @react-email/components
```

Expected: Both packages listed with versions, no errors.

**Step 3: Commit**

```bash
git add package.json package-lock.json
git commit -m "feat(email): add resend and react-email dependencies"
```

---

### Task 2: Add EMAIL_FROM env var and create .env.example

**Files:**
- Modify: `.env.local` (add `EMAIL_FROM`)
- Create: `.env.example`

**Step 1: Add EMAIL_FROM to .env.local**

Add this line to the end of `.env.local`:

```
EMAIL_FROM=Procraft <hello@newsletter.procraft.ai>
```

**Step 2: Create .env.example**

Create `.env.example` with placeholder values documenting every env var:

```env
# Supabase (local dev defaults — get from `npx supabase status`)
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key

# Trigger.dev
TRIGGER_SECRET_KEY=your-trigger-secret-key

# Resend (https://resend.com/api-keys)
RESEND_API_KEY=your-resend-api-key
EMAIL_FROM=Procraft <hello@newsletter.procraft.ai>
```

**Step 3: Verify .env.example is NOT gitignored**

Run:
```bash
git check-ignore .env.example
```

Expected: No output (file is NOT ignored). If it IS ignored, check `.gitignore` and remove the pattern matching it.

**Step 4: Commit**

```bash
git add .env.example
git commit -m "feat(email): add .env.example and EMAIL_FROM config"
```

> Note: Do NOT commit `.env.local` — it contains secrets.

---

### Task 3: Create Resend client and email types

**Files:**
- Create: `src/features/email/resend.ts`
- Create: `src/features/email/types.ts`

**Step 1: Create the Resend client**

Create `src/features/email/resend.ts`:

```ts
import { Resend } from "resend";

export const resend = new Resend(process.env.RESEND_API_KEY);
```

**Step 2: Create email types**

Create `src/features/email/types.ts`:

```ts
import type { ReactElement } from "react";

export type EmailPayload = {
  to: string | string[];
  subject: string;
  react: ReactElement;
};
```

**Step 3: Verify the project still builds**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors.

**Step 4: Commit**

```bash
git add src/features/email/resend.ts src/features/email/types.ts
git commit -m "feat(email): add Resend client and email types"
```

---

### Task 4: Create base email layout component

**Files:**
- Create: `src/emails/components/layout.tsx`

**Step 1: Create the layout**

Create `src/emails/components/layout.tsx`:

```tsx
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
            <Text style={logo}>Procraft</Text>
          </Section>
          <Section style={content}>{children}</Section>
          <Hr style={hr} />
          <Section style={footer}>
            <Text style={footerText}>
              Procraft &mdash; Built with care.
            </Text>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}

const body = {
  backgroundColor: "#f6f9fc",
  fontFamily:
    '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
};

const container = {
  backgroundColor: "#ffffff",
  margin: "0 auto",
  padding: "20px 0 48px",
  marginBottom: "64px",
  maxWidth: "560px",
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
  borderColor: "#e6ebf1",
  margin: "20px 48px",
};

const footer = {
  padding: "0 48px",
};

const footerText = {
  fontSize: "12px",
  color: "#8898aa",
  margin: "0",
};
```

**Step 2: Verify types**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors.

**Step 3: Commit**

```bash
git add src/emails/components/layout.tsx
git commit -m "feat(email): add base email layout component"
```

---

### Task 5: Create example welcome email template

**Files:**
- Create: `src/emails/welcome.tsx`

**Step 1: Create the welcome template**

Create `src/emails/welcome.tsx`:

```tsx
import { Heading, Text } from "@react-email/components";
import { EmailLayout } from "./components/layout";

type WelcomeEmailProps = {
  firstName: string;
};

export function WelcomeEmail({ firstName }: WelcomeEmailProps) {
  return (
    <EmailLayout preview={`Welcome to Procraft, ${firstName}!`}>
      <Heading as="h1" style={heading}>
        Welcome, {firstName}!
      </Heading>
      <Text style={paragraph}>
        Thanks for signing up for Procraft. We&apos;re excited to have you on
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
```

**Step 2: Verify types**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors.

**Step 3: Commit**

```bash
git add src/emails/welcome.tsx
git commit -m "feat(email): add welcome email template"
```

---

### Task 6: Create Trigger.dev send-email task

**Files:**
- Create: `trigger/send-email.ts`

**Step 1: Create the task**

Create `trigger/send-email.ts`:

```ts
import { task, logger } from "@trigger.dev/sdk";
import { resend } from "@/features/email/resend";
import type { EmailPayload } from "@/features/email/types";

export const sendEmailTask = task({
  id: "send-email",
  retry: {
    maxAttempts: 3,
    factor: 2,
    minTimeoutInMs: 1000,
    maxTimeoutInMs: 10000,
  },
  run: async (payload: EmailPayload) => {
    const from = process.env.EMAIL_FROM ?? "Procraft <hello@newsletter.procraft.ai>";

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
```

**Step 2: Verify types**

Run:
```bash
npx tsc --noEmit
```

Expected: No type errors. Note: The `@/` path alias works in trigger tasks because `tsconfig.json` defines it and Trigger.dev resolves it.

**Step 3: Commit**

```bash
git add trigger/send-email.ts
git commit -m "feat(email): add Trigger.dev send-email task"
```

---

### Task 7: Verify full integration

**Step 1: Verify the project builds**

Run:
```bash
npm run build
```

Expected: Build succeeds with no errors.

**Step 2: Verify Trigger.dev picks up the new task**

Run:
```bash
npx trigger.dev@latest dev
```

Expected: Dev server starts and lists `send-email` task alongside `hello-world`. Stop the server after confirming (Ctrl+C).

**Step 3: Commit any fixes if needed**

If anything required adjustment, commit the fixes.

---

### Task 8: Update CLAUDE.md

**Files:**
- Modify: `CLAUDE.md`

**Step 1: Add email section to CLAUDE.md**

Add the following section after the existing "File Conventions" section in `CLAUDE.md`:

```markdown
## Email

- **Auth emails:** Handled by Supabase (confirmation, password reset, magic link)
- **App emails:** Sent via Resend + Trigger.dev background tasks
- **Templates:** React Email JSX components in `src/emails/`
- **Layout:** Base layout in `src/emails/components/layout.tsx`
- **Client:** Resend singleton in `src/features/email/resend.ts`
- **Send task:** `trigger/send-email.ts` — trigger with `tasks.trigger("send-email", { to, subject, react })`
- **Domain:** `newsletter.procraft.ai` (verified in Resend)
```

**Step 2: Commit**

```bash
git add CLAUDE.md
git commit -m "docs: add email architecture to CLAUDE.md"
```
