# Supabase Email Templates Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Redesign all Supabase auth email templates and update the React Email layout to create a unified, clean, minimal email design across the app.

**Architecture:** Standalone HTML templates in `supabase/templates/` for Supabase auth emails, plus updated React Email `EmailLayout` in `src/emails/components/layout.tsx` to match. Both systems share the same visual language: white card on light gray, grayscale palette, black CTA buttons.

**Tech Stack:** HTML with inline styles (Supabase templates), React Email components (app transactional emails), Supabase config.toml

---

### Task 1: Create the base HTML template structure

Build a reusable HTML structure that all 5 Supabase auth templates will follow. Start with recovery since it already exists.

**Files:**
- Modify: `supabase/templates/recovery.html`

**Step 1: Rewrite recovery.html with the full designed layout**

Replace the entire contents of `supabase/templates/recovery.html` with:

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Reset your password</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f4f4f5; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color: #f4f4f5;">
    <tr>
      <td align="center" style="padding: 40px 16px;">
        <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="background-color: #ffffff; border-radius: 8px; max-width: 560px; width: 100%;">
          <!-- Header -->
          <tr>
            <td style="padding: 32px 48px 0;">
              <p style="font-size: 24px; font-weight: bold; color: #1a1a1a; margin: 0;">App Template</p>
            </td>
          </tr>
          <!-- Content -->
          <tr>
            <td style="padding: 24px 48px;">
              <h1 style="font-size: 24px; font-weight: bold; color: #1a1a1a; margin: 0 0 16px;">Reset your password</h1>
              <p style="font-size: 16px; line-height: 26px; color: #484848; margin: 0 0 12px;">We received a request to reset your password. Click the button below to choose a new one.</p>
              <!-- Button -->
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin: 24px 0;">
                <tr>
                  <td align="center">
                    <a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/reset-password" style="display: inline-block; background-color: #18181b; color: #ffffff; font-size: 16px; font-weight: 600; text-decoration: none; padding: 12px 32px; border-radius: 6px;">Reset Password</a>
                  </td>
                </tr>
              </table>
              <p style="font-size: 13px; line-height: 20px; color: #71717a; margin: 0 0 12px;">If the button doesn't work, copy and paste this link into your browser:</p>
              <p style="font-size: 13px; line-height: 20px; color: #71717a; margin: 0; word-break: break-all;">{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/reset-password</p>
              <p style="font-size: 14px; line-height: 22px; color: #71717a; margin: 24px 0 0;">If you didn't request this, you can safely ignore this email.</p>
            </td>
          </tr>
          <!-- Divider -->
          <tr>
            <td style="padding: 0 48px;">
              <hr style="border: none; border-top: 1px solid #e4e4e7; margin: 0;" />
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="padding: 20px 48px 32px;">
              <p style="font-size: 12px; color: #a1a1aa; margin: 0 0 4px;">App Template</p>
              <p style="font-size: 12px; color: #a1a1aa; margin: 0;">This is an automated email. Please do not reply.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
```

**Step 2: Verify the template renders**

Open `supabase/templates/recovery.html` in a browser to visually verify the layout looks correct (white card, black button, footer, etc.).

**Step 3: Commit**

```bash
git add supabase/templates/recovery.html
git commit -m "feat(email): redesign recovery email template with clean minimal layout"
```

---

### Task 2: Create confirmation email template

**Files:**
- Create: `supabase/templates/confirmation.html`

**Step 1: Create confirmation.html**

Create `supabase/templates/confirmation.html` with the same structure as recovery but with confirmation-specific content:

- Title: "Confirm your email"
- Heading: "Confirm your email"
- Body: "Thanks for signing up. Please confirm your email address to get started."
- Button text: "Confirm Email"
- Button URL: `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=signup`
- No "if you didn't request" note (they signed up intentionally)

Use the exact same HTML structure from Task 1 — same header, button, fallback link, divider, and footer. Only change the title, heading, body text, button text, and URL.

**Step 2: Commit**

```bash
git add supabase/templates/confirmation.html
git commit -m "feat(email): add confirmation email template"
```

---

### Task 3: Create invite email template

**Files:**
- Create: `supabase/templates/invite.html`

**Step 1: Create invite.html**

Same HTML structure. Content:

- Title: "You've been invited"
- Heading: "You've been invited"
- Body: "You've been invited to join App Template. Click below to accept and create your account."
- Button text: "Accept Invite"
- Button URL: `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=invite`
- No safety note

**Step 2: Commit**

```bash
git add supabase/templates/invite.html
git commit -m "feat(email): add invite email template"
```

---

### Task 4: Create magic link email template

**Files:**
- Create: `supabase/templates/magic_link.html`

**Step 1: Create magic_link.html**

Same HTML structure. Content:

- Title: "Your login link"
- Heading: "Your login link"
- Body: "Click the button below to log in. This link expires in 1 hour."
- Button text: "Log In"
- Button URL: `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=magiclink`
- Safety note: "If you didn't request this, you can safely ignore this email."

**Step 2: Commit**

```bash
git add supabase/templates/magic_link.html
git commit -m "feat(email): add magic link email template"
```

---

### Task 5: Create email change template

**Files:**
- Create: `supabase/templates/email_change.html`

**Step 1: Create email_change.html**

Same HTML structure. Content:

- Title: "Confirm email change"
- Heading: "Confirm email change"
- Body: "You requested to change your email address. Please confirm this change by clicking the button below."
- Button text: "Confirm Change"
- Button URL: `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email_change`
- Safety note: "If you didn't request this, you can safely ignore this email."

**Step 2: Commit**

```bash
git add supabase/templates/email_change.html
git commit -m "feat(email): add email change template"
```

---

### Task 6: Register all templates in supabase/config.toml

**Files:**
- Modify: `supabase/config.toml` (lines 229-242)

**Step 1: Update config.toml email template section**

Replace lines 229-242 (the `[auth.email.template.recovery]` section through the commented-out invite/notification sections) with:

```toml
[auth.email.template.confirmation]
subject = "Confirm Your Email"
content_path = "./supabase/templates/confirmation.html"

[auth.email.template.recovery]
subject = "Reset Your Password"
content_path = "./supabase/templates/recovery.html"

[auth.email.template.invite]
subject = "You've Been Invited"
content_path = "./supabase/templates/invite.html"

[auth.email.template.magic_link]
subject = "Your Login Link"
content_path = "./supabase/templates/magic_link.html"

[auth.email.template.email_change]
subject = "Confirm Email Change"
content_path = "./supabase/templates/email_change.html"
```

Remove the commented-out `[auth.email.notification.password_changed]` section — not needed right now.

**Step 2: Commit**

```bash
git add supabase/config.toml
git commit -m "feat(email): register all auth email templates in config.toml"
```

---

### Task 7: Update React Email layout to match

**Files:**
- Modify: `src/emails/components/layout.tsx`

**Step 1: Update the EmailLayout styles to match the Supabase template design**

Update these style objects in `src/emails/components/layout.tsx`:

- `body.backgroundColor`: `"#f6f9fc"` → `"#f4f4f5"`
- `container`: add `borderRadius: "8px"`, change `padding` to `"20px 0 32px"`
- `hr.borderColor`: `"#e6ebf1"` → `"#e4e4e7"`
- `footerText.color`: `"#8898aa"` → `"#a1a1aa"`
- Update footer content to include automated email disclaimer

The updated component:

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
            <Text style={logo}>App Template</Text>
          </Section>
          <Section style={content}>{children}</Section>
          <Hr style={hr} />
          <Section style={footer}>
            <Text style={footerText}>App Template</Text>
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
```

**Step 2: Commit**

```bash
git add src/emails/components/layout.tsx
git commit -m "feat(email): update React Email layout to match Supabase template design"
```

---

### Task 8: Update WelcomeEmail to use consistent styles

**Files:**
- Modify: `src/emails/welcome.tsx`

**Step 1: Verify WelcomeEmail styles match**

The existing `WelcomeEmail` already uses matching heading/paragraph styles (`#1a1a1a` heading, `#484848` body text). No content changes needed — the layout update from Task 7 handles the visual alignment.

Verify the file still renders correctly. No code changes required unless something looks off.

**Step 2: Commit (only if changes were made)**

If any adjustments were needed:

```bash
git add src/emails/welcome.tsx
git commit -m "fix(email): align WelcomeEmail styles with updated layout"
```
