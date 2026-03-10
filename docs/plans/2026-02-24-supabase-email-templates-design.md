# Supabase Email Templates Design

## Summary

Redesign all Supabase auth email templates and update the React Email layout to create a unified, clean, minimal email design system across the app.

## Decisions

- **Approach:** Standalone HTML templates for Supabase auth + updated React Email layout to match
- **Scope:** All 5 Supabase auth templates (confirmation, recovery, invite, magic link, email change)
- **Visual tone:** Clean & minimal — white card on light gray, grayscale palette, black CTA buttons
- **Branding:** Generic "App Template" throughout
- **Design unity:** Both Supabase HTML and React Email share the same visual language

## Layout Structure

All emails follow this structure:
- Light gray background (#f4f4f5)
- White card container, max-width 560px, centered, 8px border-radius
- Header: App name "App Template", left-aligned, bold 24px
- Content: Heading (24px bold), body text (16px, #484848), CTA button
- Button: Black background (#18181b), white text, rounded, full-width
- Fallback link: Small muted text below button for broken email clients
- Divider: Subtle #e4e4e7 line
- Footer: App name + "This is an automated email" disclaimer, 12px muted gray

## Templates

### 1. Email Confirmation (`confirmation.html`)
- Heading: "Confirm your email"
- Body: "Thanks for signing up. Please confirm your email address to get started."
- Button: "Confirm Email" → `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=signup`

### 2. Password Recovery (`recovery.html`)
- Heading: "Reset your password"
- Body: "We received a request to reset your password. Click the button below to choose a new one."
- Button: "Reset Password" → `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/reset-password`
- Note: "If you didn't request this, you can safely ignore this email."

### 3. Invite (`invite.html`)
- Heading: "You've been invited"
- Body: "You've been invited to join App Template. Click below to accept and create your account."
- Button: "Accept Invite" → `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=invite`

### 4. Magic Link (`magic_link.html`)
- Heading: "Your login link"
- Body: "Click the button below to log in. This link expires in 1 hour."
- Button: "Log In" → `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=magiclink`

### 5. Email Change (`email_change.html`)
- Heading: "Confirm email change"
- Body: "You requested to change your email address. Please confirm this change by clicking the button below."
- Button: "Confirm Change" → `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email_change`

## React Email Updates

- Update `EmailLayout` background to #f4f4f5
- Add border-radius to container
- Update footer copy
- Align all styles with the Supabase HTML template design

## Config Changes

- Register all 5 templates in `supabase/config.toml` under `[auth.email.template.*]`
