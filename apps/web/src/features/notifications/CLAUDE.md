# Notifications Feature

## Purpose

In-app notification delivery for the web app. Bell icon with popover dropdown, powered by Supabase Realtime.

## Architecture

- `notify_user()` RPC inserts into `notifications` table → Supabase Realtime broadcasts to subscribed clients
- `useNotifications` hook uses a **shared singleton store** — multiple `NotificationBell` instances (MobileHeader + AppSidebar) share one Realtime subscription via ref-counting and `useSyncExternalStore`
- `NotificationBell` component renders the UI (lives in `src/components/` since it's used in the layout)
- Realtime subscription awaits `supabase.auth.getSession()` before connecting (see web CLAUDE.md "Supabase Realtime" section for why)

## Files

- `use-notifications.ts` — Supabase Realtime hook (fetch + subscribe + mark as read)
- `actions.ts` — Server actions: `createNotification()`, `getUnreadNotificationCount()`

## Notification Types

| Type | Trigger | Example |
|------|---------|---------|
| `admin` | DB trigger on role/status change | "Your role was changed to admin" |
| `security` | Auth events (future) | "New sign-in from a new device" |
| `social` | Server action (future) | "John mentioned you" |
| `system` | Admin broadcast / Trigger.dev | "New feature available" |

## Creating Notifications

From server-side code (server actions, API routes):
```ts
import { createNotification } from "@/features/notifications/actions";
await createNotification({
  userId: "uuid",
  type: "system",
  title: "Welcome!",
  body: "Your account is ready.",
  actionUrl: "/dashboard",
  sendPush: true, // default true — set false to skip push
});
```

From database triggers: notifications are auto-created for role changes and account suspension.

## Push Notification Delivery

Push notifications are triggered automatically for ALL notifications via a Postgres trigger:

1. Any INSERT into `notifications` fires `trigger_push_notification()`
2. The trigger uses `pg_net` to POST to `/api/webhooks/push-notification`
3. The webhook API route triggers the `send-push-notification` Trigger.dev task
4. The task checks user preferences, fetches push tokens, and sends via Expo Push API

To skip push for a specific notification, set `send_push = false` (or `sendPush: false` in `createNotification()`).

Webhook config is stored in Supabase Vault (secrets: `push_webhook_url`, `push_webhook_secret`).

## Preferences

User notification preferences live in `profiles.notification_preferences` (JSONB). Managed via the existing settings page at `/settings/notifications`.
