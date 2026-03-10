# App Monorepo

## Overview

Monorepo containing a web app, mobile app, and shared packages. Built on Turborepo + npm workspaces.

## Template Development

This is an app template. Everything built here ships as part of the template that new projects are created from. When adding new functionality, always consider template portability:

- **Database:** New tables, functions, triggers, and RLS policies must be added via Supabase migrations in `supabase/migrations/`. Never rely on manual DB setup — everything must be reproducible via `npx supabase db push --local`.
- **Vault secrets:** If a feature requires Supabase Vault secrets, document them in the setup-template skill so they get configured during project setup.
- **Environment variables:** New env vars must be added to the relevant `.env.example` files (root, `apps/web/.env.example`, `apps/mobile/.env.example`) with placeholder values and documented in the setup-template skill.
- **Feature flags:** New feature flags in `app_settings` should have sensible defaults set in seed data or migrations so the template works out of the box.
- **Shared types:** Types used by both apps go in `@procraft/shared` and must be exported properly.
- **Trigger.dev tasks:** New background tasks must be registered in the Trigger.dev config and documented in this file.
- **Storage buckets:** New Supabase Storage buckets must be created via migrations.
- **Setup skill:** If a new feature requires any manual setup steps (API keys, external accounts, config), update the `setup-template` skill (`.claude/skills/setup-template/SKILL.md`) so new projects get proper onboarding guidance.

When in doubt, ask: "If someone clones this repo fresh and runs the setup skill, will this feature work?" If not, something is missing.

## Structure

- `apps/web/` — Next.js 16 web application
- `apps/mobile/` — Expo 55/React Native mobile application
- `packages/shared/` — Shared types, constants, and utilities (`@procraft/shared`)
- `supabase/` — Database migrations and config (shared)
- `trigger/` — Background tasks via Trigger.dev (shared)
- `docs/` — Design docs and implementation plans
- `.claude/worktrees/` — Git worktrees (when using worktree-based development)

## Git Worktrees

When working with git worktrees, always create them under `.claude/worktrees/` (not `.worktrees/` or any other location). This keeps worktree directories consolidated and gitignored in one place.

**Cleanup:** After a worktree's work is complete (merged, pushed, or abandoned), always clean up:
1. Remove the worktree: `git worktree remove .claude/worktrees/<name>` (use `--force` if needed)
2. Delete the associated branch: `git branch -D <branch-name>`
3. Prune stale references: `git worktree prune`

Never leave stale worktrees or orphaned branches behind.

## App Name

The app name is controlled by environment variables. Import from the shared package:

```ts
import { APP_NAME } from "@procraft/shared";
```

## Commands

Run from the repo root:

| Command | Description |
|---------|-------------|
| `npm run dev` | Start all apps |
| `npm run dev:web` | Start web app only |
| `npm run dev:mobile` | Start mobile app only |
| `npm run dev:trigger` | Start Trigger.dev dev server |
| `npm run dev:all` | Start all apps + Trigger.dev |
| `npm run build` | Build all apps |
| `npm run build:web` | Build web app only |
| `npx supabase start` | Start local Supabase |
| `npx supabase stop` | Stop local Supabase |
| `npx supabase db push --local` | Apply migrations locally |

Install deps for a specific workspace:
```bash
npm install <pkg> -w apps/web
npm install <pkg> -w apps/mobile
npm install <pkg> -w packages/shared
```

## Environment Variables

| File | Scope |
|------|-------|
| `.env` (root) | Shared: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `APP_NAME`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` |
| `apps/web/.env.local` | Web-only: `NEXT_PUBLIC_*`, Trigger keys, Resend keys |
| `apps/mobile/.env.local` | Mobile-only: `EXPO_PUBLIC_*`, `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` |

## Database

- Local Supabase: `postgresql://postgres:postgres@127.0.0.1:54322/postgres`
- Studio: http://127.0.0.1:54323

## Shared Package (`@procraft/shared`)

Both apps import shared code:
```ts
import { APP_NAME } from "@procraft/shared";
```

Only add things here when BOTH apps need them. Start lean.

## UI Standards

Each platform has its own UI design system. Both share the same design language (minimal, airy, clean) and semantic color tokens, but define their own component libraries and layout conventions.

- **Web:** `apps/web/CLAUDE.md` → "UI/UX Standards" section. Full reference: `apps/web/src/app/CLAUDE.md` and `apps/web/src/components/CLAUDE.md`
- **Mobile:** `apps/mobile/CLAUDE.md` → "UI/UX Standards" section. Full reference: `apps/mobile/UI_STANDARDS.md`

**Before building or modifying UI in either app, read the platform-specific standards first.**

## Contextual Documentation

Each area has its own CLAUDE.md with architectural context:
- `apps/web/CLAUDE.md` — Web app patterns, Next.js 16 conventions
- `apps/mobile/CLAUDE.md` — Mobile app patterns, Expo/RN conventions
- `packages/shared/CLAUDE.md` — Shared package conventions
- `apps/web/src/app/CLAUDE.md` — Page layouts, spacing
- `apps/web/src/components/CLAUDE.md` — Component patterns
- `apps/web/src/features/auth/CLAUDE.md` — Auth conventions

**Read the local CLAUDE.md before working in any directory.**

**NOTE:** Any additional documentation should be added to the local CLAUDE.md file that it relates to. If it doesn't exist, create it.

## Notifications

Cross-platform notification system shared between web and mobile. Every notification flows through one pipeline:

```
notify_user() RPC or DB trigger
  → INSERT into notifications table
  → Two things happen simultaneously:
     1. Supabase Realtime broadcasts to web/mobile clients (in-app delivery)
     2. Postgres trigger fires pg_net POST to /api/webhooks/push-notification
        → Trigger.dev send-push-notification task
        → checks user preferences → fetches Expo push tokens → Expo Push API (mobile push delivery)
```

All notifications send push by default. Pass `sendPush: false` (or `p_send_push := false` in SQL) to skip push for a specific notification. Users can also opt out of push per notification type via their notification preferences.

- **Database:** `notifications` table is the single source of truth. `push_tokens` table stores Expo push tokens.
- **Helper function:** `notify_user()` Postgres function — call via RPC to create notifications
- **DB triggers:** Auto-notify on role changes, account suspension/reactivation, and welcome on signup
- **Web delivery:** Supabase Realtime → `useNotifications` hook → bell icon with popover dropdown
- **Mobile delivery:** Supabase Realtime → `useNotifications` hook → notifications tab with badge
- **Push delivery:** Postgres trigger (`trigger_push_notification`) → `pg_net` → webhook API route → Trigger.dev → Expo Push API
- **Webhook config:** URL and secret stored in Supabase Vault (`push_webhook_url`, `push_webhook_secret`). Next.js reads `PUSH_WEBHOOK_SECRET` env var.
- **Server actions:** `createNotification()` in `apps/web/src/features/notifications/actions.ts`
- **Shared types:** `Notification`, `NotificationType`, `PushToken` in `@procraft/shared`

To create a notification from server-side code:
```ts
import { createNotification } from "@/features/notifications/actions";
await createNotification({ userId, type: "system", title: "...", body: "..." });
// Push is automatic. Pass sendPush: false to skip.
```

## Invites

Cross-platform invite system with referral tracking:

- **Database:** `invites` table with `create_invite()` RPC (handles validation, rate limiting, token generation)
- **Acceptance:** DB trigger on `profiles` INSERT auto-matches pending invites by email
- **Email:** Trigger.dev `send-invite-email` task -> Resend -> React Email
- **Expiry:** Trigger.dev `expire-stale-invites` daily cron
- **Web UI:** `/settings/invites` (user), `/admin/invites` (admin with settings)
- **Mobile UI:** You tab -> Invites screen
- **Landing page:** `/invite/[token]` -> validates token -> redirects to sign-up with email pre-filled
- **Rate limiting:** Admin-configurable via `app_settings` (invites_enabled, invite_limit_count, invite_limit_period_days, invite_expiry_days)
- **Shared types:** `Invite`, `InviteStatus` in `@procraft/shared`

To create an invite from server-side code:
```ts
import { sendInvite } from "@/features/invites/actions";
const formData = new FormData();
formData.set("email", "user@example.com");
await sendInvite(formData);
```

## Onboarding

Dismissible checklist modal/sheet shown on first login:

- **Database:** `profiles.onboarding_completed_at` — NULL = show onboarding, non-NULL = dismissed
- **Admin toggle:** `enable_onboarding` in `app_settings`
- **Checklist items:** Computed (email verified + avatar uploaded), not stored
- **Web:** ShadCN Dialog on dashboard page (`apps/web/src/features/onboarding/`)
- **Mobile:** Bottom sheet on Home tab (`apps/mobile/components/onboarding-sheet.tsx`)
- **Welcome notification:** DB trigger `on_profile_created_welcome_notification` sends system notification on signup
- **Activity logging:** Dismiss logged to `activity_log` with category `onboarding`

## Updates / Changelog

Unified "What's New" feed combining versioned changelog entries and rich announcements:

- **User UI (Web):** `/dashboard/updates` — mixed timeline with changelog versions and announcements interleaved, filter pills, subscription toggle. "What's New" link in sidebar with unread dot badge
- **User UI (Mobile):** You tab -> "What's New" screen with badge indicator
- **Admin UI:** `/admin/updates` — tabbed interface (Changelog | Announcements). Both tabs use 40/60 split table + panel layout
- **Unread tracking:** `profiles.updates_last_seen_at` covers both changelog versions and announcements
- **Notifications:** User-controlled via `notification_preferences.product_updates`. Publishing either content type auto-notifies subscribed users

### Changelog

- **Database:** `changelog_versions` + `changelog_items` tables. Draft/publish workflow
- **Item types:** `new_feature`, `improvement`, `bug_fix`, `deprecated` (displayed as colored badges)
- **Server actions:** `apps/web/src/features/changelog/actions.ts`
- **Feature docs:** `apps/web/src/features/changelog/CLAUDE.md`

### Announcements

- **Database:** `announcements` table with categories (general, maintenance, community, event). Draft/publish workflow
- **Content:** Rich text body (HTML via Tiptap), optional image via `announcements` storage bucket
- **Server actions:** `apps/web/src/features/announcements/actions.ts`
- **Feature docs:** `apps/web/src/features/announcements/CLAUDE.md`

## Feedback & Support

Full support ticket system with threaded conversations, file attachments, and admin management:

- **Database:** `feedback_tickets` + `feedback_messages` + `feedback_attachments` tables. Categories (bug_report, feature_request, question, account_issue), priority (low/medium/high/urgent), status (open/in_progress/resolved/closed)
- **Storage:** `feedback-attachments` Supabase Storage bucket (10MB limit, images/PDF/text/zip)
- **Admin UI:** `/admin/support` — ticket table with filters, 40/60 split panel detail view. Status/priority/assignment controls, public replies and internal notes
- **User UI (Web):** `/dashboard/support` — ticket list, new ticket form, threaded conversation view. "Support" link in sidebar below Changelog
- **User UI (Mobile):** You tab -> Support screen with ticket list, detail, and reply
- **Email:** Trigger.dev `send-feedback-reply-email` (notifies user of admin reply) + `send-feedback-urgent-email` (notifies admins of urgent tickets)
- **Feature flag:** `feedback_enabled` in `app_settings` — toggleable from admin feature settings
- **Server actions:** `apps/web/src/features/feedback/actions.ts` (user), `apps/web/src/features/feedback/admin-actions.ts` (admin)
- **Feature docs:** `apps/web/src/features/feedback/CLAUDE.md`
- **Shared types:** `FeedbackTicket`, `FeedbackMessage`, `FeedbackAttachment`, `FeedbackCategory`, `FeedbackPriority`, `FeedbackStatus` in `@procraft/shared`

To create a ticket from server-side code:
```ts
import { createTicket } from "@/features/feedback/actions";
const formData = new FormData();
formData.set("category", "bug_report");
formData.set("priority", "medium");
formData.set("subject", "Something is broken");
formData.set("body", "Detailed description...");
await createTicket(formData);
```

## Two-Factor Authentication (2FA)

Opt-in TOTP-based two-factor authentication using Supabase's native MFA API:

- **Method:** TOTP only (authenticator apps — Google Authenticator, Authy, 1Password)
- **Enrollment:** Users enable 2FA in Settings > Security. QR code + manual secret displayed for authenticator setup.
- **Sign-in flow:** Password auth → check AAL (Authenticator Assurance Level) → if MFA enrolled, redirect to TOTP challenge page → verify code → dashboard
- **Recovery codes:** 10 one-time backup codes generated on enrollment, stored as bcrypt hashes in `mfa_recovery_codes` table
- **Feature flag:** `mfa_enabled` in `app_settings` — controls visibility of Security settings page
- **Database:** `mfa_recovery_codes` table with RLS policies (users manage own codes)
- **Web UI:** `/settings/security` (enrollment/disable), `/auth/verify-mfa` (sign-in challenge)
- **Mobile UI:** You tab > Security screen (enrollment/disable), `(auth)/verify-mfa` screen (sign-in challenge)
- **Activity logging:** All MFA events logged to `activity_log` with category "security"
- **Server actions:** `apps/web/src/features/mfa/actions.ts` — enroll, verify, disable, recovery codes
- **Feature docs:** `apps/web/src/features/mfa/CLAUDE.md`
- **Shared types:** `MfaFactorStatus`, `MfaRecoveryCode` in `@procraft/shared`

## Waitlist

When `allow_signups` is disabled in admin settings, the signup page converts to a waitlist form:

- **Database:** `waitlist` table with email, first_name, last_name, status (pending/approved/rejected), token
- **Signup flow:** Web and mobile check `allow_signups` setting. If disabled, show waitlist form instead of signup form
- **Approval flow:** Admin approves entry → generates token → Trigger.dev sends email with pre-filled signup link
- **Signup link:** `/auth?mode=signup&waitlist_token=TOKEN` — pre-fills name and email, bypasses signup restriction
- **Admin UI:** `/admin/waitlist` — 40/60 split table + panel layout with approve/reject actions
- **Email:** Trigger.dev `send-waitlist-approval-email` task → Resend → React Email
- **Server actions:** `apps/web/src/features/waitlist/actions.ts` (public), `apps/web/src/features/waitlist/admin-actions.ts` (admin)
- **Shared types:** `WaitlistEntry`, `WaitlistStatus` in `@procraft/shared`

## Blog

Admin-authored blog with rich text content, inline images, SEO support, and public-facing reading experience:

- **Database:** `blog_posts` table with RLS (anyone reads published, admins CRUD). Columns: title, slug (unique), body (HTML via Tiptap), excerpt, cover_image_url, category, status (draft/published), meta_title, meta_description, author_id, published_at
- **Storage:** `blog-images` Supabase Storage bucket for cover images and inline images
- **Admin UI:** `/admin/updates?view=blog` — Blog tab within unified Updates page. 40/60 split table + panel layout with RichTextEditor, inline image upload, cover image upload, SEO fields
- **Public UI (Web):** `/blog` — grid of published posts with category filter pills (under `(marketing)` route group). `/blog/[slug]` — full post page with SEO meta tags, OG image, clean reading layout
- **Mobile UI:** You tab → Blog — list of published posts with category filters. Blog detail screen — cover image, title, body
- **Server actions:** `apps/web/src/features/blog/admin-actions.ts` — createBlogPost, updateBlogPost, publishBlogPost, unpublishBlogPost, deleteBlogPost
- **Queries:** `apps/web/src/features/blog/queries.ts` — getAllBlogPosts (admin), getPublishedBlogPosts (public, optional category filter), getPublishedBlogPostBySlug
- **Notifications:** Publishing triggers notification fan-out to users subscribed to `product_updates` preference
- **Feature flag:** `blog_enabled` in `app_settings` — controls sidebar link visibility, admin page access, mobile You tab row
- **Feature docs:** `apps/web/src/features/blog/CLAUDE.md`
- **Author display:** Per-post setting (profile/custom/hidden). Profile shows admin's name+avatar, custom shows a text-only name, hidden removes author entirely from public views. Admin panel radio group beside category.
- **Shared types:** `BlogPost`, `BlogCategory`, `BlogStatus`, `BlogAuthorDisplay` in `@procraft/shared`

## AI / LLM Integration

Centralized, provider-agnostic AI layer consumed by both web and mobile through Trigger.dev tasks:

- **Shared types:** `packages/shared/src/ai/` — `AIMessage`, `AIStreamChunk`, `AIProvider`, `AITaskPayload`, model definitions
- **Provider implementations:** `trigger/ai/providers/` — Anthropic (append streaming), Inception Labs (diffusion replace streaming)
- **Registry:** `trigger/ai/registry.ts` — `initProviders()`, `getProviderForModel()`
- **Trigger tasks:** `trigger/ai/complete.ts` (non-streaming), `trigger/ai/stream.ts` (streaming via Realtime Streams)
- **Usage logging:** `ai_usage_log` table — tracks provider, model, tokens, estimated cost per request
- **Web hooks:** `apps/web/src/features/ai/` — `useAIStream()`, `useAIComplete()` + server actions
- **Mobile hooks:** `apps/mobile/hooks/use-ai-stream.ts`, `use-ai-complete.ts` — via `/api/ai/trigger` endpoint
- **Streaming modes:** `append` (transformer LLMs — concatenate deltas) vs `replace` (diffusion models — overwrite full text)

To call an AI model from the web app:
```tsx
import { useAIStream } from "@/features/ai/use-ai-stream";

const { content, isStreaming, send } = useAIStream({ model: "claude-sonnet-4-6" });
await send([{ role: "user", content: "Hello" }]);
```

To add a new model: add an entry to `AI_MODELS` in `packages/shared/src/ai/config.ts`.
To add a new provider: create `trigger/ai/providers/<name>.ts` implementing `AIProvider`, register in `trigger/ai/registry.ts`.

### Agent System

Agentic AI with database tools, durable execution, and human-in-the-loop confirmation:

- **Agent task:** `trigger/ai/agent.ts` — main loop (think-act-observe) with max 20 iterations
- **Agent tools:** `trigger/ai/agent-tools/` — list_tables, describe_table, query_database, mutate_database, scratch_pad_read/write
- **Agent streams:** `trigger/ai/agent-streams.ts` — Realtime event stream for UI
- **SQL execution:** `agent_execute_readonly_sql` and `agent_execute_mutate_sql` Postgres RPC functions (admin-only)
- **Server actions:** `apps/web/src/features/ai/agent-actions.ts` — startAgentTurn, confirmToolCall
- **Client hook:** `apps/web/src/features/ai/use-agent-stream.ts` — subscribes to agent events
- **UI:** `/admin/playground` — agent chat with expandable steps, confirmation prompts, conversation sidebar
- **Database:** `agent_conversations` + `agent_messages` tables with RLS

To add a new tool: create a file in `trigger/ai/agent-tools/`, implement the `AgentTool` interface, register it in `trigger/ai/agent-tools/index.ts`.
