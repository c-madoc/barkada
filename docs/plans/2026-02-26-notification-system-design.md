# Notification System Design

**Date:** 2026-02-26
**Status:** Approved

## Overview

A cross-platform notification system for the Procraft monorepo. Notifications are stored in a Supabase `notifications` table (single source of truth), delivered in real-time via Supabase Realtime to both web and mobile, and pushed to mobile devices via Expo Push Notifications through a Trigger.dev background task.

## Decisions

- **Architecture:** Database-centric — insert a row, everything else follows
- **Event types:** Admin actions, system/security events, social interactions
- **Web UI:** Bell icon with badge + popover dropdown (ShadCN Popover)
- **Mobile UI:** Rename Activity tab to Notifications, FlatList display
- **Real-time:** Supabase Realtime subscriptions on both platforms
- **Push:** Expo Push Notifications via Trigger.dev task
- **Actions:** Click/tap navigates to `action_url`, auto-marks as read

## Database Schema

### `notifications` table

| Column | Type | Description |
|--------|------|-------------|
| `id` | uuid (PK, default gen_random_uuid()) | Unique notification ID |
| `user_id` | uuid (FK → auth.users, ON DELETE CASCADE) | Recipient |
| `type` | text (NOT NULL) | Category: `admin`, `security`, `social`, `system` |
| `title` | text (NOT NULL) | Short headline |
| `body` | text (NOT NULL) | Description text |
| `action_url` | text (nullable) | Navigation target on click |
| `is_read` | boolean (default false) | Read status |
| `metadata` | jsonb (default '{}') | Extensible data (actor info, entity IDs) |
| `created_at` | timestamptz (default now()) | Creation timestamp |

**Indexes:**
- `(user_id, created_at DESC)` — primary query pattern
- `(user_id, is_read)` — unread count queries

**RLS policies:**
- SELECT: `user_id = auth.uid()`
- UPDATE: `user_id = auth.uid()` (mark as read only)
- INSERT: service role only (no client inserts)
- DELETE: none (notifications are permanent, or add soft delete later)

**Realtime:** Enable Realtime on this table for INSERT events.

### `push_tokens` table

| Column | Type | Description |
|--------|------|-------------|
| `id` | uuid (PK, default gen_random_uuid()) | Token record ID |
| `user_id` | uuid (FK → auth.users, ON DELETE CASCADE) | Token owner |
| `expo_push_token` | text (UNIQUE, NOT NULL) | The Expo push token |
| `device_name` | text (nullable) | Optional device identifier |
| `created_at` | timestamptz (default now()) | When registered |

**RLS policies:**
- SELECT/INSERT/DELETE: `user_id = auth.uid()`
- Service role can SELECT all (for sending push)

### Existing tables (no changes)

- `profiles.notification_preferences` — already stores user opt-in/out preferences as JSONB (`{product_updates, marketing, security_alerts}`)

## Delivery Flow

```
1. Event occurs (admin action, security event, social interaction, system broadcast)
       │
2. Notification row inserted into `notifications` table
       │
       ├── Supabase Realtime (automatic, instant)
       │     ├── Web: useNotifications hook → updates bell badge + dropdown
       │     └── Mobile: useNotifications hook → updates tab badge + list
       │
       └── Supabase Database Webhook (on INSERT)
             └── Trigger.dev "send-push-notification" task
                   ├── Check notification_preferences (is this type opted-in?)
                   ├── Fetch push_tokens for user
                   ├── Send via Expo Push API (expo-server-sdk)
                   └── Clean up invalid tokens on error
```

## Notification Types

| Type | Trigger | Example Title | Example Body | action_url |
|------|---------|---------------|--------------|------------|
| `admin` | DB trigger on profile role/status change | "Role Updated" | "An admin changed your role to admin" | `/settings/account` |
| `security` | Auth event or DB trigger | "New Sign-In Detected" | "Your account was signed into from a new device" | `/settings/password` |
| `social` | Server action (future feature) | "New Comment" | "John mentioned you in a comment" | `/posts/{id}` |
| `system` | Admin broadcast via Trigger.dev task | "New Feature Available" | "Dark mode is now available!" | `/settings/appearance` |

## Web App UI

### NotificationBell component

**Placement:** Appears in both `MobileHeader` (right side) and `AppSidebar` header area.

**Visual:**
- Lucide `Bell` icon
- Red badge with unread count (hidden when 0)
- Click opens ShadCN `Popover`

### Notification dropdown (Popover)

**Header:** "Notifications" title + "Mark all as read" link button
**List:** Last 20 notifications, each with:
- Type icon (Shield for security, UserCog for admin, Bell for system, Users for social)
- Title (bold) + body text (muted)
- Relative timestamp ("2m ago", "1h ago")
- Blue dot for unread
- Click → router.push(action_url) + mark as read

**Footer:** "View all" link (future: full /notifications page)

**Empty state:** "No notifications yet"

### useNotifications hook

- Subscribes to Supabase Realtime on `notifications` table, filtered by authenticated user
- Maintains state: `notifications[]`, `unreadCount`
- Provides: `markAsRead(id)`, `markAllAsRead()`, `refetch()`
- Initial fetch: last 20 notifications ordered by created_at DESC

## Mobile App UI

### Tab bar change

- Rename `activity.tsx` → `notifications.tsx`
- Tab label: "Notifications"
- Tab icon: `bell` (Feather)
- Tab badge: unread count via `tabBarBadge` prop

### Notifications screen

- `FlatList` of notifications
- Each row: type icon + title + body + relative timestamp + unread dot
- Pull-to-refresh
- Tap → navigate to relevant screen + mark as read
- Empty state: "You're all caught up"

### Push notification setup (on app launch, after auth)

1. `expo-notifications`: request permissions
2. Get Expo Push Token via `Notifications.getExpoPushTokenAsync()`
3. Upsert token into `push_tokens` table
4. Register notification response handler:
   - On tap → parse `action_url` from notification data → navigate

### Push token cleanup

On sign-out: delete the device's push token from `push_tokens`.

## Shared Package

### Types (`@procraft/shared`)

```ts
export type NotificationType = 'admin' | 'security' | 'social' | 'system';

export interface Notification {
  id: string;
  user_id: string;
  type: NotificationType;
  title: string;
  body: string;
  action_url: string | null;
  is_read: boolean;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface PushToken {
  id: string;
  user_id: string;
  expo_push_token: string;
  device_name: string | null;
  created_at: string;
}
```

## Trigger.dev

### `send-push-notification` task

**Input:** `{ notification_id: string, user_id: string }`

**Steps:**
1. Fetch notification from `notifications` table
2. Fetch user's `notification_preferences` from `profiles`
3. Check if notification type maps to an enabled preference
4. Fetch all `push_tokens` for the user
5. Send via Expo Push API (`expo-server-sdk` package)
6. Handle ticket errors: remove invalid tokens from `push_tokens`

**Retry:** 3 attempts with exponential backoff (matching existing send-email pattern)

### Database Webhook

A Supabase Database Webhook on `INSERT` into `notifications` that POSTs to the Trigger.dev task endpoint, passing `{ notification_id, user_id }`.

## Preference Mapping

The existing `notification_preferences` JSONB maps to notification types:

| Preference | Notification Types |
|------------|-------------------|
| `security_alerts` | `security` (always on, non-toggleable) |
| `product_updates` | `system`, `admin` |
| `marketing` | (future: promotional notifications) |

Social notifications are always delivered (future: add a `social` preference toggle).

## Error Handling

- **Invalid push token:** Remove from `push_tokens`, continue with other tokens
- **Expo Push API failure:** Retry via Trigger.dev retry mechanism
- **Realtime disconnection:** Hook auto-reconnects (Supabase client handles this)
- **Notification insert failure:** Log error, do not crash the triggering action
