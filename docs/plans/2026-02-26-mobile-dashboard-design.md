# Mobile Dashboard Design

## Overview

Build out the mobile app's authenticated dashboard shell with bottom tab navigation, replacing the current placeholder dashboard screen.

## Navigation Structure

3 bottom tabs using Expo Router's `(tabs)` layout:

| Tab | Label | Icon | Purpose |
|-----|-------|------|---------|
| 1 | Home | Home | Main dashboard with welcome message |
| 2 | Activity | BarChart3 | Placeholder for future activity feed |
| 3 | You | CircleUser | Profile + settings + admin (if applicable) |

## Tab Details

### Home Tab

- Header: "Dashboard"
- Welcome message: "Welcome, {firstName}"
- Placeholder content area for future dashboard widgets

### Activity Tab

- Header: "Activity"
- Empty state: icon + "No activity yet" message
- Placeholder for future activity feed

### You Tab (scrollable)

1. **Profile header** — Avatar with initials, full name, email, "Edit Profile" button
2. **Account group** — Password (drill-down), Email (drill-down)
3. **Preferences group** — Appearance (drill-down), Notifications (drill-down)
4. **Admin group** (admin role only, shield icon) — Dashboard, Users, Settings (drill-down)
5. **Sign Out** button (destructive style)

Each `>` row navigates to a detail screen via stack navigation nested within the tab.

## Technical Architecture

### Routing

Current structure:
```
app/(app)/index.tsx  — single placeholder dashboard
```

New structure:
```
app/(app)/(tabs)/_layout.tsx    — tab bar layout
app/(app)/(tabs)/index.tsx      — Home tab
app/(app)/(tabs)/activity.tsx   — Activity tab
app/(app)/(tabs)/you/
  _layout.tsx                   — Stack navigator for You + detail screens
  index.tsx                     — You tab main screen
  edit-profile.tsx              — Edit name/avatar
  password.tsx                  — Change password
  email.tsx                     — Change email
  appearance.tsx                — Theme preferences
  notifications.tsx             — Notification preferences
  admin-dashboard.tsx           — Admin dashboard (role-gated)
  admin-users.tsx               — Admin user management (role-gated)
  admin-settings.tsx            — Admin settings (role-gated)
```

### New Components

- **Avatar** — Displays user initials in a colored circle
- **SettingsRow** — Tappable row with icon, label, optional value, and chevron
- **SectionHeader** — Group header label (e.g., "ACCOUNT", "PREFERENCES")

### Data Requirements

- User profile data (first_name, last_name, email, avatar_url, role) already available via `useAuth()` and Supabase profiles table
- Admin group conditionally rendered based on `role === 'admin'`

### Styling

- NativeWind/Tailwind classes consistent with existing app
- Existing color variables from `global.css`
- Tab bar styled to match app theme (background, active/inactive colors)

## Decisions

- **3 tabs** (not 4) — Profile and Settings combined into "You" tab
- **Admin in You tab** — Conditionally shown section, not a separate tab
- **Stack nav inside You tab** — Drill-down for all settings/admin screens
- **Detail screens are placeholders** — Functional UI shells, not fully wired up yet
