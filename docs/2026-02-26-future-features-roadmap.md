# Future Features Roadmap

> Potential features for the Procraft app template. Each feature should be a fully integrated system with documentation at every level: database schema docs, CLAUDE.md updates for relevant directories, inline code comments for non-obvious logic, and a design + implementation plan in `docs/plans/`.

## Documentation Standard

Every feature implemented from this roadmap must include:

1. **Design doc** (`docs/plans/YYYY-MM-DD-<feature>-design.md`) — Architecture, data model, API surface, trade-offs
2. **Implementation plan** (`docs/plans/YYYY-MM-DD-<feature>-implementation.md`) — Step-by-step build order with verification at each step
3. **CLAUDE.md updates** — Update contextual docs in every directory the feature touches (e.g., `apps/web/CLAUDE.md`, `apps/web/src/features/<feature>/CLAUDE.md`, `apps/mobile/CLAUDE.md`)
4. **Root CLAUDE.md update** — Add a summary section to the monorepo root `CLAUDE.md` describing the system and how to use it (like the Notifications section)
5. **Shared types** — Any types used by both apps go in `@procraft/shared` with exports documented in `packages/shared/CLAUDE.md`
6. **Database migrations** — Named clearly, with comments on non-obvious constraints or triggers

---

## Tier 1: High-Value (universally needed, tedious to build)

### 1. Invite System / Referral Links
**Status:** Semi-Complete ✅ - Need to set up email trigger
**Priority:** High
**Builds on:** Email infrastructure (Trigger.dev + Resend), notification system, activity logging

Admin-initiated and user-initiated invitations via email with token-based acceptance flow. Invite tracking, expiration, and revocation. Referral attribution for analytics.

### 2. Onboarding Flow
**Status:** Complete ✅
**Priority:** High
**Builds on:** Profiles, app settings, activity logging

First-run experience after sign-up. Welcome screen, profile completion prompts, optional feature tour. Tracks onboarding completion state per user. Admin-configurable steps via app settings.

### 3. Feedback / Support System
**Status:** Complete ✅
**Priority:** High
**Builds on:** Notification system, email infrastructure, activity logging

Full support ticket system with threaded conversations, file attachments, admin assignment, priority/status management, and email notifications. User pages at `/dashboard/support`, admin at `/admin/feedback`. Feature flag via `feedback_enabled` in `app_settings`. Design doc: `docs/plans/2026-02-28-feedback-support-design.md`.

---

## Tier 2: Strong Additions (most apps benefit, harder to add later)

### 4. Billing / Stripe Integration
**Status:** Not started
**Priority:** Medium
**Builds on:** Profiles, app settings, Trigger.dev

Stripe Checkout + Customer Portal integration. Plan management with feature gates. Usage tracking and limits. Webhook handling via Trigger.dev. Subscription status on profile. Admin billing overview.

### 5. File Upload Infrastructure
**Status:** Not started
**Priority:** Medium
**Builds on:** Supabase Storage (already used for avatars)

Generalized file upload components for web and mobile. Drag-and-drop, progress indicators, image previews, multiple file support. Reusable storage helpers beyond avatar-only use case. File management in admin panel.

### 6. Changelog / What's New
**Status:** Complete ✅
**Priority:** Medium
**Builds on:** Content management system, notification system

Admin-managed release notes / changelog feed. "What's new" badge/modal shown to users after updates. Leverages existing content system for storage. Notification integration for major announcements.

---

## Tier 3: Nice-to-Have (useful but more niche)

### 7. Audit Log Search & Export
**Status:** Not started
**Priority:** Low
**Builds on:** Activity log (already exists)

Admin UI for searching, filtering, and exporting activity logs as CSV. Date range filters, action type filters, user filters. Paginated results with export button.

### 8. Maintenance Mode
**Status:** Not started
**Priority:** Low
**Builds on:** App settings

Admin toggle that puts the app into maintenance state. Friendly maintenance page for users. Admins can still access the app. Configurable message and estimated return time.

### 9. Analytics Dashboard
**Status:** Not started
**Priority:** Low
**Builds on:** Activity log, profiles

Basic usage stats for admins. Signups over time, active users (from `last_seen`), notification engagement, content page views. Built from existing data, no external analytics service needed.
