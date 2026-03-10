# Web App (Next.js 16)

## Overview

Scalable web app foundation. No specific app direction yet — designed to be built into.

## Tech Stack

- **Frontend:** Next.js 16 (App Router, `src/` directory)
- **Styling:** Tailwind CSS v4 + ShadCN UI (New York style)
- **Auth:** Supabase Auth (email/password) via `proxy.ts`
- **Database:** Local Supabase (Postgres via Docker)
- **Backend tasks:** Trigger.dev v3
- **Package manager:** npm

## App Name

Import from the shared package (re-exported via `@/lib/config`):

```ts
import { APP_NAME } from "@/lib/config";
```

## Key Architecture

- **Route groups:** `(marketing)` for public, `(auth)` for login/signup, `(dashboard)` for protected
- **Feature-based:** Business logic in `src/features/<domain>/`
- **Shared UI:** ShadCN components in `src/components/ui/`
- **Infrastructure:** Supabase clients in `src/lib/supabase/`
- **Background tasks:** Trigger.dev tasks in `trigger/` (repo root)

## Auth Pattern (Next.js 16)

- Uses `proxy.ts` (NOT middleware.ts) — Next.js 16 renamed middleware to proxy
- Export is `export function proxy()` not `export function middleware()`
- Defaults to Node.js runtime (not Edge)
- Use `supabase.auth.getUser()` for auth checks (not `getSession()`)
- Use only `getAll()`/`setAll()` for cookies (not individual get/set/remove)

## Commands

From repo root:
- `npm run dev:web` — Start Next.js dev server
- `npm run build:web` — Build web app
- `npm run dev:trigger` — Start Trigger.dev dev server
- `npm run dev:all` — Start all apps + Trigger.dev

## File Conventions

- Max ~500 lines per file
- Server actions in `src/features/<domain>/actions.ts`
- Supabase clients: browser (`client.ts`), server (`server.ts`), proxy (`proxy.ts`)
- Trigger.dev tasks: `trigger/<task-name>.ts` with type-only imports when triggering from Next.js

## Email

- **Auth emails:** Handled by Supabase (confirmation, password reset, magic link)
- **App emails:** Sent via Resend + Trigger.dev background tasks
- **Templates:** React Email JSX components in `src/emails/`
- **Layout:** Base layout in `src/emails/components/layout.tsx`
- **Client:** Resend singleton in `src/features/email/resend.ts`
- **Send task:** `trigger/send-email.ts` — trigger with `tasks.trigger("send-email", { to, subject, react })`
- **Domain:** Configure in `.env.local` via `EMAIL_FROM`

## Tailwind v4

This project uses Tailwind CSS v4. There is no `tailwind.config.ts` — all theme configuration is in `src/app/globals.css` using CSS custom properties and `@theme`.

## UI/UX Standards

This is the web-specific design system. For the mobile app, see `apps/mobile/CLAUDE.md` and `apps/mobile/UI_STANDARDS.md`. Both platforms share design language and semantic colors but have platform-specific components and layout patterns.

When brainstorming and discussing UI options, always show examples of how this might look

### Typography — Heading Scale

| Level | Classes | Notes |
|-------|---------|-------|
| h1 | `text-3xl font-bold tracking-tight` | One per page |
| h2 | `text-2xl font-semibold tracking-tight` | |
| h3 | `text-xl font-semibold` | |
| h4 | `text-lg font-semibold` | |

All headings use `text-foreground`.

### Typography — Body Text

| Context | Class |
|---------|-------|
| Default body (dashboard) | `text-sm` (14px, ShadCN convention) |
| Large body (marketing) | `text-base` or `text-lg` |
| Secondary/helper text | `text-sm text-muted-foreground` |
| Max readable width | `max-w-prose` (65ch) |

### Color Usage

| Token | Use for |
|-------|---------|
| `primary` | CTAs, active nav items, key interactive elements |
| `secondary` | Less prominent actions, secondary buttons |
| `muted` | Subtle backgrounds, helper text |
| `accent` | Hover states, highlighted items |
| `destructive` | Delete actions, error states, critical warnings |

### Text Color Hierarchy

| Level | Token |
|-------|-------|
| Primary text | `foreground` (default) |
| Secondary text | `muted-foreground` |
| Disabled/placeholder | `muted-foreground/50` |

Semantic colors: green = success, amber = warning, blue = info

### Contextual UI/UX Standards

- `src/components/CLAUDE.md` — Component patterns, form conventions, loading/empty/error states
- `src/app/CLAUDE.md` — Page layouts, spacing scale, page structure templates

## Mobile (Responsive Web)

- **Target:** Phone-first (< 640px)
- **Approach:** Mobile-first Tailwind — default styles are mobile, enhance with `sm:`/`md:`/`lg:`
- **Breakpoints:** `sm` (640px) / `md` (768px — sidebar switches to drawer) / `lg` (1024px) / `xl` (1280px)
- **Dashboard mobile header:** Sticky bar with `SidebarTrigger` + app name, `md:hidden`
- **Touch targets:** Minimum 40px (`size-10`) on interactive elements
- **Testing:** Browser DevTools responsive mode. Key widths: 320px, 375px, 390px, 768px

## Contextual Documentation

This project uses local CLAUDE.md files to capture architectural context that isn't obvious from code alone.

**Before working in any directory, check for a CLAUDE.md there first.** Read it before making changes. After significant work that changes how an area works (new patterns, changed decisions, new relationships), update the local CLAUDE.md in the same commit.

Do NOT document: file listings, TODOs, type signatures, or anything obvious from reading the code. Only capture: purpose, relationships, decisions (and why), patterns, and gotchas.

### Context files

- `src/app/CLAUDE.md` — Page layouts, spacing, page structure templates, UI/UX standards
- `src/app/(auth)/CLAUDE.md` — Auth pages, redirect logic, form patterns
- `src/app/(dashboard)/CLAUDE.md` — Protected layout, sidebar, data loading
- `src/components/CLAUDE.md` — Component patterns, form conventions, state patterns, UI/UX standards
- `src/features/auth/CLAUDE.md` — Server actions, Supabase auth conventions
- `src/features/notifications/CLAUDE.md` — Notification system, delivery, creating notifications
- `src/features/feedback/CLAUDE.md` — Support ticket system, routes, authorization

## Supabase Realtime (IMPORTANT)

`createBrowserClient` from `@supabase/ssr` loads its auth session from cookies **asynchronously**. But server-rendered props (like `userId`) are available immediately on hydration. If you subscribe to a Realtime channel before auth finishes loading, the WebSocket connects without a JWT, `auth.uid()` is NULL, and RLS silently filters out every event. This is a [known SDK limitation](https://github.com/supabase/supabase-js/issues/1304) — developers must handle it.

**Required pattern — always await auth before subscribing:**

```ts
async function subscribe() {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return; // no auth = no point subscribing

  const channel = supabase
    .channel("my-channel")
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "my_table" }, callback)
    .subscribe((status, err) => {
      if (err) console.error("[my-channel] Realtime error:", err);
    });
}
```

Key rules:
1. **`await supabase.auth.getSession()` before `.subscribe()`** — ensures the JWT is loaded
2. **Always add a status callback to `.subscribe()`** — otherwise errors are silently swallowed
3. **If multiple components subscribe to the same data, use a shared singleton store** with ref-counting (see `use-notifications.ts` as the reference implementation)

This does NOT affect the mobile app — there, `userId` comes from `AuthProvider` context which only provides it after auth is loaded.

### `postgres_changes` vs `broadcast`

Supabase recommends `broadcast` via database triggers over `postgres_changes` for new high-volume features. `postgres_changes` performs one RLS check per subscriber per change (N subscribers = N DB reads). For low-volume per-user data like notifications, `postgres_changes` is fine. For high-throughput shared data (chat rooms, live feeds), use `broadcast` with `realtime.broadcast_changes()` triggers and `{ config: { private: true } }`.

## Notifications

- **Bell icon:** `NotificationBell` component in `src/components/notification-bell.tsx` — rendered in both `MobileHeader` and `AppSidebar` header
- **Hook:** `useNotifications(userId)` in `src/features/notifications/use-notifications.ts` — subscribes to Supabase Realtime, returns notifications, unreadCount, markAsRead, markAllAsRead
- **Server actions:** `src/features/notifications/actions.ts` — `createNotification()` (calls `notify_user` RPC) and `getUnreadNotificationCount()`
- **UI:** ShadCN Popover with notification list, type-specific icons, relative timestamps, unread indicators

To create a notification from a server action:
```ts
import { createNotification } from "@/features/notifications/actions";
await createNotification({
  userId: "...",
  type: "admin", // admin | security | social | system
  title: "Something happened",
  body: "Details here",
  actionUrl: "/settings/account", // optional: where to navigate on click
});
```

## Invites

- **User page:** `/settings/invites` -- invite form, sent invites table, rate limit display
- **Admin page:** `/admin/invites` -- all invites, search/filter, invite settings controls
- **Landing page:** `/invite/[token]` under `(auth)` route group -- validates token, redirects to sign-up
- **Sign-up integration:** `?invite=TOKEN&email=EMAIL` params pre-fill and lock the email field
- **Feature docs:** `src/features/invites/CLAUDE.md` for detailed architecture
