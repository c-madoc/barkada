# Mobile App (Expo/React Native)

## Overview

React Native mobile app built with Expo, sharing the same Supabase backend as the web app.

## Tech Stack

- **Framework:** Expo 55 (managed workflow)
- **Navigation:** Expo Router (file-based)
- **Styling:** NativeWind v4 (Tailwind for React Native)
- **Auth:** Supabase Auth via `@supabase/supabase-js` + AsyncStorage
- **State:** React state/context

**NOTE:** Expo 55 is BRAND NEW. You must double check the documentation for any new features or changes. 

## Key Patterns

- File-based routing via Expo Router (similar to Next.js App Router)
- Shared types and constants imported from `@procraft/shared`
- Platform-specific Supabase client (uses AsyncStorage, not cookies)
- NativeWind for styling — same Tailwind class names as web where possible

## Commands

From repo root:
- `npm run dev:mobile` — Start Expo dev server

## Auth

Mobile auth uses `@supabase/supabase-js` directly with `AsyncStorage` for session persistence. This is different from the web app which uses `@supabase/ssr` with cookie-based sessions.

The `AuthProvider` exposes `session`, `user`, `profile` (from profiles table), and `loading` via `useAuth()`. The `Profile` type includes `first_name`, `last_name`, `avatar_url`, and `role`.

## Google Sign-In

- Uses `@react-native-google-signin/google-signin` for native account picker
- Configuration in `lib/google-auth.ts` — call `signInWithGoogle()` from auth screens
- Requires `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` env var
- Uses `signInWithIdToken` (not `signInWithOAuth`) — no browser redirect
- `skip_nonce_check = true` in Supabase config is required for this flow
- Won't work in Expo Go — requires a development build (native module)

## Route Protection (IMPORTANT)

Route protection uses **`Stack.Protected`** in `app/_layout.tsx`. This is the correct SDK 53+ API.

```tsx
<Stack.Protected guard={!session}>   {/* visible when signed OUT */}
<Stack.Protected guard={!!session}>  {/* visible when signed IN */}
```

**DO NOT use the old manual redirect pattern:**
- No `useSegments()` + `useEffect` + `router.replace()` for auth redirects
- No `<Redirect>` components for auth gating
- No conditional `<View />` vs `<Slot />` in layout files (breaks Expo Router's internal navigation state and causes infinite re-render loops)

Layout files (`_layout.tsx`) must ALWAYS render their navigator (`<Slot />`, `<Stack />`, `<Tabs />`). Never conditionally swap them for a plain `<View />`.

## Navigation Structure

Bottom tab navigation with 3 tabs inside the `(app)` authenticated group:

```
app/(app)/(tabs)/_layout.tsx         — Tab bar (Home, Notifications, You)
app/(app)/(tabs)/index.tsx           — Home tab
app/(app)/(tabs)/notifications.tsx   — Notifications tab (Realtime-powered)
app/(app)/(tabs)/you/                — You tab (stack navigator)
  index.tsx                     — Profile header + settings list
  edit-profile.tsx              — Edit name/avatar
  password.tsx                  — Change password
  email.tsx                     — Change email
  appearance.tsx                — Theme preferences
  notifications.tsx             — Notification preferences
  admin-dashboard.tsx           — Admin dashboard (role-gated)
  admin-users.tsx               — Admin user management (role-gated) + user detail bottom sheet
  admin-settings.tsx            — Admin settings (role-gated)
  invites.tsx                    — Send invites, view sent, manage referrals
```

## UI/UX Standards

**Full reference: `UI_STANDARDS.md`** — Read this before building or modifying any UI.

**Design language:** Minimal, airy, clean. Mirrors the web app's ShadCN aesthetic. For the web design system, see `apps/web/CLAUDE.md`.

### Quick Reference — Typography

| Level | Classes |
|-------|---------|
| Page title | `text-3xl font-bold text-foreground` |
| Section heading | `text-xs font-semibold uppercase tracking-wider text-muted-foreground` |
| Card/row title | `text-base font-medium text-foreground` |
| Body | `text-sm text-foreground` |
| Secondary | `text-sm text-muted-foreground` |
| Caption | `text-xs text-muted-foreground` |

### Quick Reference — Spacing

- Screen horizontal padding: `px-6` (applied by content, not layout)
- Section gaps: `gap-6` | Form field gaps: `gap-4` | List item gaps: `gap-3`
- Card padding: `p-4` | Content bottom padding: `pb-8`

### Quick Reference — Colors

Use semantic tokens only. **Never hardcode RGB/hex values.** For native props that can't take Tailwind classes (icon `color`, `ActivityIndicator`, `placeholderTextColor`), use the `useThemeColor()` hook from `@/hooks/use-theme-color`.

### Creating New Components

1. Use semantic color tokens only — Tailwind classes or `useThemeColor()`
2. Follow the typography scale — do not invent new text sizes
3. Match existing component patterns (variant/size maps, `className` prop, consistent naming)
4. All interactive elements get `active:opacity-80` press feedback
5. Minimum 44px touch targets
6. Must work in both light and dark themes
7. If a pattern appears on 2+ screens, extract to `components/ui/`

See `UI_STANDARDS.md` for full component specs, screen patterns, and examples.

## UI Components

Located in `components/ui/`:
- `button.tsx` — Button with variants (default, outline, ghost, destructive), icon support
- `input.tsx` — Text input with label and error states
- `avatar.tsx` — Initials avatar circle (sm, default, lg)
- `card.tsx` — Content container (CardHeader, CardContent)
- `badge.tsx` — Status/label indicator with variants (default, secondary, destructive, success, warning, outline)
- `empty-state.tsx` — Centered placeholder for empty data (icon, title, description, action)
- `separator.tsx` — Divider line, optionally inset for list contexts
- `settings-group.tsx` — Rounded card wrapper for settings rows, auto-inserts separators (iOS grouped style)
- `settings-row.tsx` — Tappable settings row with icon, label, chevron
- `section-header.tsx` — Uppercase group label for settings sections
- `screen-header.tsx` — Back button + title header for detail screens
- `screen-layout.tsx` — Standard screen wrapper (SafeAreaView + scroll + keyboard avoidance)
- `page-header.tsx` — Standardized title area for tab screens

## Admin User Detail

The admin users page (`admin-users.tsx`) uses `@gorhom/bottom-sheet` to show user details when tapping a row. The sheet component is split across three files in `components/`:

- `user-detail-types.ts` — `AdminUserDetail`, `UserActivity` types + `relativeTime()`, `getCategoryIcon()` helpers
- `user-detail-parts.tsx` — Reusable sub-components: `RoleBadge`, `StatusBadge`, `InfoRow`, `ActivityItem`, `ActionButton`
- `user-detail-sheet.tsx` — Main `UserDetailSheet` component (forwardRef, controlled via ref)

**Data:** Fetches via `admin_get_user_detail` and `admin_get_user_activity` RPCs (parallel).

**Sections:** Header (avatar, name, email, badges), Account Info (copyable ID, joined, last seen, email verified), Auth Details (provider, last sign-in), Recent Activity (5 initial, expandable, paginated), Actions.

**Actions:** Edit profile, change role, suspend/unsuspend, reset password, delete (web-only — requires service role).

**Platform notes:** `Alert.prompt` is iOS-only. Android gets simplified confirmation dialogs without text input. `GestureHandlerRootView` wrapper is in `app/_layout.tsx`.

## Notifications

- **Tab:** Notifications tab (`(tabs)/notifications.tsx`) with FlatList and pull-to-refresh
- **Hook:** `useNotifications(userId)` in `hooks/use-notifications.ts` — same pattern as web, Supabase Realtime subscription
- **Badge:** `NotificationProvider` in `providers/notification-provider.tsx` exposes `useNotificationBadge()` for unread count on tab icon
- **Push:** `lib/push-notifications.ts` handles Expo Push token registration/cleanup
- **Auth integration:** Push tokens registered on sign-in, removed on sign-out (in `AuthProvider`)

## Invites

- **Screen:** `app/(app)/(tabs)/you/invites.tsx` -- Send invites, view sent invites, revoke pending, referral stats
- **Navigation:** Accessible from You tab -> Invites settings row
- **Data:** Direct Supabase calls to `create_invite` RPC, `get_invite_stats` RPC, `invites` table
- **Sign-up integration:** `useLocalSearchParams` reads `invite` and `email` params to pre-fill sign-up

## Expo Go Compatibility (IMPORTANT)

`expo-notifications` crashes in Expo Go on Android (push notifications removed from Expo Go since SDK 53, hard error in SDK 55). To avoid this:

- **DO NOT use `import * as Notifications from "expo-notifications"` at the top level.** The static import evaluates the module immediately, which throws in Expo Go and crashes the entire app (all routes fail with "missing default export").
- **Use lazy `require()` via `getNotifications()` helper** in `lib/push-notifications.ts`. This defers loading until `isPushSupported()` confirms the environment supports push.
- **Guard all push code with `isPushSupported()`** which checks `Constants.executionEnvironment === ExecutionEnvironment.StoreClient` (Expo Go) and `Device.isDevice`.
- **In-app notifications (Supabase Realtime) work everywhere** including Expo Go — only push token registration is environment-gated.

This same pattern should be used for any future native module that isn't available in Expo Go.

## Icons

Uses `@expo/vector-icons` Feather set (included with Expo, no extra install).
