# App Status

**Last reviewed:** 2026-02-23
**Status:** Template — no specific app direction yet

---

## Current State

### Authentication & Authorization

| Feature | Status | Notes |
|---------|--------|-------|
| Email/password signup | Done | Stores first_name/last_name in metadata, synced to profiles by DB trigger |
| Email/password login | Done | Server action with `useActionState`, redirects on success |
| Sign out | Done | Clears session, redirects to login |
| Proxy-based route protection | Done | Next.js 16 `proxy.ts` — protects `/dashboard/*`, redirects auth users from `/login` `/signup` |
| Role system (admin/user) | Done | First user auto-assigned admin, stored in `profiles.role` |
| Three-layer auth | Done | Proxy redirect + server action `requireAdmin()` + database RLS |
| Admin "View as User" toggle | Done | Cookie-based, UI-only — never used for real permission checks |
| OAuth callback handler | Done | `/callback` route exists for code exchange |

### User Settings

| Feature | Status | Notes |
|---------|--------|-------|
| Profile (name, avatar) | Done | Avatar uploaded to Supabase Storage `avatars` bucket, 2MB limit, PNG/JPEG/WebP |
| Password change | Done | 8-char minimum, confirm match |
| Theme preference | Done | Light/dark/system via `next-themes` |
| Notification preferences | Done | JSONB on profiles — product_updates, marketing, security_alerts |
| Account deletion | Done | Self-service delete via `/settings/account`, sole-admin guard, type-to-confirm dialog |
| Settings sub-nav | Done | Desktop: sidebar links, mobile: select dropdown |

### Admin Panel

| Feature | Status | Notes |
|---------|--------|-------|
| User management table | Done | View all users, change roles, prevents self-demotion |
| General settings | Done | App name, tagline, default user role, maintenance mode |
| Branding settings | Done | Logo URL, primary color, footer text |
| Feature flags | Done | Toggles for signups, notifications, avatars, email verification |
| Content page editor | Done | TipTap rich text for privacy-policy, terms-of-service, cookie-policy, acceptable-use |
| Admin settings sub-nav | Done | General, Branding, Features, Content tabs |

### Public Pages

| Feature | Status | Notes |
|---------|--------|-------|
| Landing page | Done | Hero with CTA buttons |
| Dynamic content pages | Done | `/[slug]` renders from `content_pages` table, sanitized HTML |
| Static generation | Done | `generateStaticParams()` + `generateMetadata()` for content pages |

### Infrastructure

| Feature | Status | Notes |
|---------|--------|-------|
| Email sending | Done | Trigger.dev task + Resend + React Email templates |
| Background tasks | Done | Trigger.dev v3 configured, `send-email` task with retry logic |
| Mobile navigation | Done | Full-screen drawer on mobile, sidebar on desktop |
| ShadCN components | Done | 21 components installed (button, input, card, table, dialog, sidebar, etc.) |
| Dark mode | Done | Class-based with `next-themes`, system default |
| Tailwind v4 theming | Done | CSS custom properties in `globals.css`, OKLch color tokens |

### Database Schema

| Table | Purpose |
|-------|---------|
| `profiles` | User data — name, avatar, role, notification_preferences. Auto-created on signup via trigger. |
| `app_settings` | Key-value store for admin-configurable settings. Admin-only RLS. |
| `content_pages` | Editable marketing content. Public read, admin write. Seeded with 4 pages. |
| `avatars` (storage bucket) | User avatar uploads, organized by user ID. |

---

## What's Not Built Yet

### User-Facing Gaps

| Area | Description | Priority |
|------|-------------|----------|
| Password reset flow | No forgot-password page or reset email UI. Supabase supports it, just needs the pages. | High |
| Email verification gate | Done | `require_email_verification` flag enforced in proxy — redirects unverified non-admin users to `/verify-email` |
| ~~Account deletion~~ | ~~No self-service "Delete my account" option. GDPR/privacy baseline.~~ | ~~Done~~ |
| OAuth providers | No Google/GitHub social login. Callback route exists but no provider buttons. | Medium |
| Onboarding flow | No post-signup wizard to complete profile or set preferences. | Medium |
| Session management | No way to view active sessions or sign out other devices. | Low |
| In-app notifications | Preferences exist but there's no bell icon, notification dropdown, or delivery beyond email. | Low |
| Command palette | No Cmd+K global search/navigation. ShadCN has `cmdk` support. | Low |
| Breadcrumbs | ShadCN breadcrumb component is installed but unused in dashboard. | Low |

### Admin Gaps

| Area | Description | Priority |
|------|-------------|----------|
| Dashboard analytics | Admin dashboard is a greeting with no data — no user counts, signup trends, etc. | High |
| Maintenance mode gate | `maintenance_mode` flag exists in DB but nothing reads or enforces it. | High |
| Invite system | No way for admins to invite users by email. | Medium |
| User suspension/ban | No way to disable accounts without deleting them. | Medium |
| Audit log | No record of user or admin actions for compliance/debugging. | Medium |
| Email template preview | React Email is set up but no admin UI to preview or test templates. | Low |
| Data export | No CSV export of users or other admin data. | Low |
| User impersonation | "View as" only changes UI visibility — no true "login as user" for support. | Low |

### Infrastructure Gaps

| Area | Description | Priority |
|------|-------------|----------|
| Error boundaries | No `error.tsx` or `not-found.tsx` in dashboard routes. Raw errors on failure. | High |
| Loading states | No `loading.tsx` skeletons. Skeleton component exists but isn't used. | High |
| Testing | No test framework, no tests at all. | Medium |
| CI/CD | No GitHub Actions pipeline for lint/build/test. | Medium |
| Rate limiting | No brute-force protection on auth actions. | Medium |
| API route pattern | No webhook receiver route — most apps eventually need one (Stripe, etc.). | Low |
| Type generation pipeline | `supabase gen types` not automated in build process. | Low |
| Dev seed data | Migration seeds exist but no comprehensive dev seed for test users/scenarios. | Low |

---

## Architecture Notes

### What's Working Well

- **Feature-based folders** — clean separation, scales as domains grow
- **Three-layer auth** — proxy redirect, server action check, RLS. Defense in depth.
- **`is_admin()` as SECURITY DEFINER** — avoids RLS infinite recursion
- **Server components for data, client components for forms** — correct Next.js 16 pattern
- **Mobile-first responsive** — drawer nav on mobile, sidebar on desktop, responsive settings nav
- **Cookie-based view-as** — safe admin preview without touching real permissions

### Things to Watch

- **Sidebar nav has only one item** — will need grouping/sections as features grow
- **4 hardcoded content slugs** — consider dynamic page creation from admin
- **No loading/error UI** — users see blank or raw errors during fetches and failures
- **Feature flags partially enforced** — `require_email_verification` is enforced in proxy; `maintenance_mode` is still inert

---

## Current Todo

Active work items for rounding out the template.

### 1. Password Reset Flow
- **Status:** Complete
- **What:** Add forgot-password page, reset email trigger, and password reset page
- **Why:** Critical missing auth path — the infrastructure (Supabase auth + email) is already there
- **Scope:** New pages at `/forgot-password` and `/reset-password`, server actions, email template

### 2. Error & Loading Boundaries
- **Status:** Complete
- **What:** Add `error.tsx`, `not-found.tsx`, and `loading.tsx` to dashboard route group
- **Why:** Users currently see nothing during data fetches and raw errors on failure
- **Scope:** Dashboard layout error/loading files, skeleton patterns using existing Skeleton component

### 3. Enforce Feature Flags
- **Status:** In progress — email verification done, maintenance mode remaining
- **What:** Wire up `maintenance_mode` (show maintenance page when enabled) and `require_email_verification` (gate dashboard access until verified)
- **Why:** The admin toggles exist but do nothing — this makes them functional
- **Scope:** Proxy-level or layout-level checks, maintenance page component

### 4. Admin Dashboard Stats
- **Status:** Not started
- **What:** Replace the greeting on `/admin/users` or the main admin dashboard with real metrics — user count, recent signups, role breakdown
- **Why:** Admin page should surface useful data, not just a welcome message
- **Scope:** Server component queries, simple stat cards

### 5. Command Palette (Cmd+K)
- **Status:** Not started
- **What:** Global search/navigation dialog triggered by Cmd+K
- **Why:** Low effort with ShadCN's `cmdk` integration, high usability impact for navigating settings/admin/pages
- **Scope:** New component, keyboard listener, route list

### 6. Testing Setup
- **Status:** Not started
- **What:** Install Vitest (or Playwright for e2e), configure, write at least one smoke test
- **Why:** No test infrastructure exists — establishing the pattern now makes it easy to add tests as features grow
- **Scope:** Config files, one example test, npm script
