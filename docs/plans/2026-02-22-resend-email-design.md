# Resend Email Integration Design

## Decision

- **Supabase** keeps responsibility for auth emails (confirmation, password reset, magic link)
- **Resend** handles all app-originated emails (welcome, notifications, alerts, etc.)
- **Trigger.dev** sends emails in background tasks (no blocking on email delivery)
- **React Email** provides type-safe JSX templates
- **Marketing/broadcast** deferred — will use a dedicated platform when needed

## Domain

Verified Resend domain: `newsletter.procraft.ai`
Default from address: configurable via `EMAIL_FROM` env var.

## Architecture

```
App code (server action / API route)
  → tasks.trigger("send-email", { to, subject, template, props })
    → Trigger.dev task renders React Email template
      → Calls Resend API
        → Email delivered
```

## File Structure

```
src/
  features/
    email/
      resend.ts          # Resend client singleton (server-only)
      types.ts           # Shared email types (template names, props)
  emails/
    components/
      layout.tsx         # Base email layout (header, footer, branding)
    welcome.tsx          # Example welcome email template
trigger/
  send-email.ts          # Generic Trigger.dev email send task
```

## Packages

- `resend` — Resend SDK
- `@react-email/components` — Pre-built email components

## Environment Variables

- `RESEND_API_KEY` — already exists in `.env.local`
- `EMAIL_FROM` — new, e.g. `Procraft <hello@newsletter.procraft.ai>`

## Implementation Details

### Resend Client (`src/features/email/resend.ts`)
- Singleton `new Resend(process.env.RESEND_API_KEY)`
- Server-side only

### Base Layout (`src/emails/components/layout.tsx`)
- Consistent wrapper: brand header, content area, footer
- Uses React Email components (Container, Section, Text)
- Accepts children

### Welcome Template (`src/emails/welcome.tsx`)
- Example template using base layout
- Accepts `firstName` prop
- Demonstrates the pattern for future templates

### Trigger.dev Task (`trigger/send-email.ts`)
- Generic send task accepting: `to`, `subject`, `templateName`, `props`
- Renders React Email template, calls `resend.emails.send()`
- Uses existing retry config (3 attempts, exponential backoff)

### .env.example
- Create `.env.example` documenting all env vars (currently missing)
