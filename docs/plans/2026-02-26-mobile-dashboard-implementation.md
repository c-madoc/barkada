# Mobile Dashboard Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Build out the mobile app's authenticated dashboard with bottom tab navigation (Home, Activity, You) replacing the current placeholder.

**Architecture:** Convert the current single-screen `(app)` group into a `(tabs)` layout with 3 tabs. The You tab uses a nested Stack for drill-down settings screens. New reusable components (Avatar, SettingsRow, SectionHeader) follow existing NativeWind patterns. User profile data (including role) fetched from Supabase profiles table via an expanded `useAuth` hook.

**Tech Stack:** Expo Router (tabs + stack), NativeWind/Tailwind, @expo/vector-icons (Feather set, included with Expo), Supabase JS

---

### Task 1: Expand AuthProvider to include profile data

The current `useAuth()` only exposes `session`, `user`, and `loading`. We need profile data (first_name, last_name, avatar_url, role) for the You tab and admin gating.

**Files:**
- Modify: `apps/mobile/providers/auth-provider.tsx`

**Step 1: Update the AuthContextType and provider**

Add a `profile` field to the context and fetch it from the `profiles` table when the session changes.

```tsx
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { supabase } from "@/lib/supabase";
import type { Session, User } from "@supabase/supabase-js";

type Profile = {
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  role: string;
};

type AuthContextType = {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  loading: boolean;
};

const AuthContext = createContext<AuthContextType>({
  session: null,
  user: null,
  profile: null,
  loading: true,
});

export function useAuth() {
  return useContext(AuthContext);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  async function fetchProfile(userId: string) {
    const { data } = await supabase
      .from("profiles")
      .select("first_name, last_name, avatar_url, role")
      .eq("id", userId)
      .single();
    setProfile(data);
  }

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      if (session?.user) {
        fetchProfile(session.user.id).then(() => setLoading(false));
      } else {
        setLoading(false);
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      if (session?.user) {
        fetchProfile(session.user.id);
      } else {
        setProfile(null);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  return (
    <AuthContext.Provider
      value={{ session, user: session?.user ?? null, profile, loading }}
    >
      {children}
    </AuthContext.Provider>
  );
}
```

**Step 2: Verify the app still loads**

Run: `npm run dev:mobile` from the repo root, confirm the app starts and auth still works (sign in, redirect to dashboard).

**Step 3: Commit**

```bash
git add apps/mobile/providers/auth-provider.tsx
git commit -m "feat(mobile): expand AuthProvider to include profile data"
```

---

### Task 2: Create reusable UI components (Avatar, SettingsRow, SectionHeader)

**Files:**
- Create: `apps/mobile/components/ui/avatar.tsx`
- Create: `apps/mobile/components/ui/settings-row.tsx`
- Create: `apps/mobile/components/ui/section-header.tsx`

**Step 1: Create Avatar component**

Displays user initials in a colored circle. Accepts `firstName`, `lastName`, and optional `size`.

```tsx
// apps/mobile/components/ui/avatar.tsx
import { View, Text } from "react-native";

type AvatarProps = {
  firstName?: string | null;
  lastName?: string | null;
  size?: "sm" | "default" | "lg";
};

const sizeStyles = {
  sm: "h-8 w-8",
  default: "h-12 w-12",
  lg: "h-20 w-20",
};

const textSizeStyles = {
  sm: "text-xs",
  default: "text-lg",
  lg: "text-2xl",
};

export function Avatar({ firstName, lastName, size = "default" }: AvatarProps) {
  const initials = [firstName?.[0], lastName?.[0]]
    .filter(Boolean)
    .join("")
    .toUpperCase() || "?";

  return (
    <View
      className={`items-center justify-center rounded-full bg-primary ${sizeStyles[size]}`}
    >
      <Text
        className={`font-semibold text-primary-foreground ${textSizeStyles[size]}`}
      >
        {initials}
      </Text>
    </View>
  );
}
```

**Step 2: Create SectionHeader component**

Simple uppercase label for grouping settings rows.

```tsx
// apps/mobile/components/ui/section-header.tsx
import { Text } from "react-native";

type SectionHeaderProps = {
  title: string;
};

export function SectionHeader({ title }: SectionHeaderProps) {
  return (
    <Text className="px-4 pb-2 pt-6 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
      {title}
    </Text>
  );
}
```

**Step 3: Create SettingsRow component**

Tappable row with icon, label, optional right value, and chevron.

```tsx
// apps/mobile/components/ui/settings-row.tsx
import { Pressable, View, Text } from "react-native";
import { Feather } from "@expo/vector-icons";

type SettingsRowProps = {
  icon?: keyof typeof Feather.glyphMap;
  label: string;
  value?: string;
  onPress?: () => void;
  destructive?: boolean;
  showChevron?: boolean;
};

export function SettingsRow({
  icon,
  label,
  value,
  onPress,
  destructive = false,
  showChevron = true,
}: SettingsRowProps) {
  return (
    <Pressable
      onPress={onPress}
      className="flex-row items-center bg-card px-4 py-3.5 active:opacity-70"
    >
      {icon && (
        <View className="mr-3">
          <Feather
            name={icon}
            size={20}
            color={destructive ? "rgb(220, 38, 38)" : "rgb(115, 115, 115)"}
          />
        </View>
      )}
      <Text
        className={`flex-1 text-base ${
          destructive ? "text-destructive" : "text-foreground"
        }`}
      >
        {label}
      </Text>
      {value && (
        <Text className="mr-2 text-sm text-muted-foreground">{value}</Text>
      )}
      {showChevron && !destructive && (
        <Feather name="chevron-right" size={18} color="rgb(115, 115, 115)" />
      )}
    </Pressable>
  );
}
```

**Step 4: Verify components render**

No runtime test yet — these will be used in subsequent tasks. Run typecheck:

```bash
cd apps/mobile && npx tsc --noEmit
```

**Step 5: Commit**

```bash
git add apps/mobile/components/ui/avatar.tsx apps/mobile/components/ui/settings-row.tsx apps/mobile/components/ui/section-header.tsx
git commit -m "feat(mobile): add Avatar, SettingsRow, and SectionHeader components"
```

---

### Task 3: Convert (app) layout to use bottom tabs

Replace the current single-screen Stack in `(app)` with a `(tabs)` layout containing Home, Activity, and You tabs.

**Files:**
- Modify: `apps/mobile/app/(app)/_layout.tsx` (keep auth guard, switch to Slot)
- Create: `apps/mobile/app/(app)/(tabs)/_layout.tsx` (tab bar config)
- Create: `apps/mobile/app/(app)/(tabs)/index.tsx` (Home tab)
- Create: `apps/mobile/app/(app)/(tabs)/activity.tsx` (Activity tab)
- Create: `apps/mobile/app/(app)/(tabs)/you/_layout.tsx` (You tab stack)
- Create: `apps/mobile/app/(app)/(tabs)/you/index.tsx` (You tab main screen)
- Delete: `apps/mobile/app/(app)/index.tsx` (old placeholder dashboard)

**Step 1: Update the (app) layout to use Slot**

The `(app)/_layout.tsx` still handles auth gating but renders a `Slot` instead of `Stack` so the `(tabs)` group becomes the child.

```tsx
// apps/mobile/app/(app)/_layout.tsx
import { Redirect, Slot } from "expo-router";
import { useAuth } from "@/providers/auth-provider";
import { View, Text } from "react-native";

export default function AppLayout() {
  const { session, loading } = useAuth();

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <Text className="text-muted-foreground">Loading...</Text>
      </View>
    );
  }

  if (!session) {
    return <Redirect href="/" />;
  }

  return <Slot />;
}
```

**Step 2: Create the (tabs) layout with bottom tab bar**

```tsx
// apps/mobile/app/(app)/(tabs)/_layout.tsx
import { Tabs } from "expo-router";
import { Feather } from "@expo/vector-icons";

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: "rgb(23, 23, 23)",
        tabBarInactiveTintColor: "rgb(115, 115, 115)",
        tabBarStyle: {
          backgroundColor: "rgb(255, 255, 255)",
          borderTopColor: "rgb(229, 229, 229)",
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Home",
          tabBarIcon: ({ color, size }) => (
            <Feather name="home" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="activity"
        options={{
          title: "Activity",
          tabBarIcon: ({ color, size }) => (
            <Feather name="activity" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="you"
        options={{
          title: "You",
          tabBarIcon: ({ color, size }) => (
            <Feather name="user" size={size} color={color} />
          ),
        }}
      />
    </Tabs>
  );
}
```

**Step 3: Create the Home tab screen**

```tsx
// apps/mobile/app/(app)/(tabs)/index.tsx
import { View, Text } from "react-native";
import { useAuth } from "@/providers/auth-provider";
import { SafeAreaView } from "react-native-safe-area-context";

export default function HomeScreen() {
  const { profile } = useAuth();
  const displayName = profile?.first_name || "there";

  return (
    <SafeAreaView className="flex-1 bg-background" edges={["top"]}>
      <View className="flex-1 px-6 pt-4">
        <Text className="text-2xl font-bold text-foreground">Dashboard</Text>
        <Text className="mt-1 text-base text-muted-foreground">
          Welcome, {displayName}
        </Text>
      </View>
    </SafeAreaView>
  );
}
```

**Step 4: Create the Activity tab screen**

```tsx
// apps/mobile/app/(app)/(tabs)/activity.tsx
import { View, Text } from "react-native";
import { Feather } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";

export default function ActivityScreen() {
  return (
    <SafeAreaView className="flex-1 bg-background" edges={["top"]}>
      <View className="px-6 pt-4">
        <Text className="text-2xl font-bold text-foreground">Activity</Text>
      </View>
      <View className="flex-1 items-center justify-center gap-3">
        <Feather name="activity" size={48} color="rgb(115, 115, 115)" />
        <Text className="text-base text-muted-foreground">
          No activity yet
        </Text>
      </View>
    </SafeAreaView>
  );
}
```

**Step 5: Create the You tab stack layout**

```tsx
// apps/mobile/app/(app)/(tabs)/you/_layout.tsx
import { Stack } from "expo-router";

export default function YouLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
```

**Step 6: Create the You tab main screen**

```tsx
// apps/mobile/app/(app)/(tabs)/you/index.tsx
import { View, Text, ScrollView } from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "@/providers/auth-provider";
import { supabase } from "@/lib/supabase";
import { Avatar } from "@/components/ui/avatar";
import { SectionHeader } from "@/components/ui/section-header";
import { SettingsRow } from "@/components/ui/settings-row";

export default function YouScreen() {
  const { user, profile } = useAuth();
  const router = useRouter();
  const fullName = [profile?.first_name, profile?.last_name]
    .filter(Boolean)
    .join(" ") || "User";

  return (
    <SafeAreaView className="flex-1 bg-background" edges={["top"]}>
      <View className="px-6 pt-4 pb-2">
        <Text className="text-2xl font-bold text-foreground">You</Text>
      </View>
      <ScrollView className="flex-1">
        {/* Profile Header */}
        <View className="items-center gap-2 px-6 py-6">
          <Avatar
            firstName={profile?.first_name}
            lastName={profile?.last_name}
            size="lg"
          />
          <Text className="text-xl font-semibold text-foreground">
            {fullName}
          </Text>
          <Text className="text-sm text-muted-foreground">{user?.email}</Text>
        </View>

        {/* Account Section */}
        <SectionHeader title="Account" />
        <View className="border-y border-border">
          <SettingsRow
            icon="lock"
            label="Password"
            onPress={() => router.push("/(app)/(tabs)/you/password")}
          />
          <View className="ml-11 border-t border-border" />
          <SettingsRow
            icon="mail"
            label="Email"
            value={user?.email}
            onPress={() => router.push("/(app)/(tabs)/you/email")}
          />
        </View>

        {/* Preferences Section */}
        <SectionHeader title="Preferences" />
        <View className="border-y border-border">
          <SettingsRow
            icon="sun"
            label="Appearance"
            onPress={() => router.push("/(app)/(tabs)/you/appearance")}
          />
          <View className="ml-11 border-t border-border" />
          <SettingsRow
            icon="bell"
            label="Notifications"
            onPress={() => router.push("/(app)/(tabs)/you/notifications")}
          />
        </View>

        {/* Admin Section (role-gated) */}
        {profile?.role === "admin" && (
          <>
            <SectionHeader title="Admin" />
            <View className="border-y border-border">
              <SettingsRow
                icon="shield"
                label="Dashboard"
                onPress={() =>
                  router.push("/(app)/(tabs)/you/admin-dashboard")
                }
              />
              <View className="ml-11 border-t border-border" />
              <SettingsRow
                icon="users"
                label="Users"
                onPress={() => router.push("/(app)/(tabs)/you/admin-users")}
              />
              <View className="ml-11 border-t border-border" />
              <SettingsRow
                icon="settings"
                label="Settings"
                onPress={() => router.push("/(app)/(tabs)/you/admin-settings")}
              />
            </View>
          </>
        )}

        {/* Sign Out */}
        <View className="mt-6 border-y border-border">
          <SettingsRow
            icon="log-out"
            label="Sign Out"
            destructive
            showChevron={false}
            onPress={() => supabase.auth.signOut()}
          />
        </View>

        <View className="h-8" />
      </ScrollView>
    </SafeAreaView>
  );
}
```

**Step 7: Delete old placeholder dashboard**

Delete `apps/mobile/app/(app)/index.tsx` — it's replaced by the tabs.

**Step 8: Verify tabs work**

Run the app: `npm run dev:mobile` — confirm:
- 3 tabs appear at the bottom (Home, Activity, You)
- Home shows welcome message
- Activity shows empty state
- You shows profile header and settings rows
- Sign Out works

**Step 9: Commit**

```bash
git add -A apps/mobile/app/
git commit -m "feat(mobile): add bottom tab navigation with Home, Activity, and You tabs"
```

---

### Task 4: Create settings detail screens (placeholders)

Create the drill-down screens that each SettingsRow navigates to. These are functional shells — they show the correct header and a placeholder for future form content. Each has a back button.

**Files:**
- Create: `apps/mobile/app/(app)/(tabs)/you/edit-profile.tsx`
- Create: `apps/mobile/app/(app)/(tabs)/you/password.tsx`
- Create: `apps/mobile/app/(app)/(tabs)/you/email.tsx`
- Create: `apps/mobile/app/(app)/(tabs)/you/appearance.tsx`
- Create: `apps/mobile/app/(app)/(tabs)/you/notifications.tsx`

**Step 1: Create a shared detail screen layout helper**

To avoid repeating the same SafeAreaView + header + back button pattern 5+ times, create a small helper component.

```tsx
// apps/mobile/components/ui/screen-header.tsx
import { View, Text, Pressable } from "react-native";
import { useRouter } from "expo-router";
import { Feather } from "@expo/vector-icons";

type ScreenHeaderProps = {
  title: string;
};

export function ScreenHeader({ title }: ScreenHeaderProps) {
  const router = useRouter();

  return (
    <View className="flex-row items-center gap-3 px-4 py-3 border-b border-border">
      <Pressable onPress={() => router.back()} className="p-1 active:opacity-70">
        <Feather name="arrow-left" size={24} color="rgb(23, 23, 23)" />
      </Pressable>
      <Text className="text-lg font-semibold text-foreground">{title}</Text>
    </View>
  );
}
```

**Step 2: Create Edit Profile screen**

```tsx
// apps/mobile/app/(app)/(tabs)/you/edit-profile.tsx
import { View, Text } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ScreenHeader } from "@/components/ui/screen-header";

export default function EditProfileScreen() {
  return (
    <SafeAreaView className="flex-1 bg-background" edges={["top"]}>
      <ScreenHeader title="Edit Profile" />
      <View className="flex-1 items-center justify-center px-6">
        <Text className="text-muted-foreground">Profile editing coming soon</Text>
      </View>
    </SafeAreaView>
  );
}
```

**Step 3: Create Password screen**

```tsx
// apps/mobile/app/(app)/(tabs)/you/password.tsx
import { View, Text } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ScreenHeader } from "@/components/ui/screen-header";

export default function PasswordScreen() {
  return (
    <SafeAreaView className="flex-1 bg-background" edges={["top"]}>
      <ScreenHeader title="Password" />
      <View className="flex-1 items-center justify-center px-6">
        <Text className="text-muted-foreground">Password settings coming soon</Text>
      </View>
    </SafeAreaView>
  );
}
```

**Step 4: Create Email screen**

```tsx
// apps/mobile/app/(app)/(tabs)/you/email.tsx
import { View, Text } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ScreenHeader } from "@/components/ui/screen-header";

export default function EmailScreen() {
  return (
    <SafeAreaView className="flex-1 bg-background" edges={["top"]}>
      <ScreenHeader title="Email" />
      <View className="flex-1 items-center justify-center px-6">
        <Text className="text-muted-foreground">Email settings coming soon</Text>
      </View>
    </SafeAreaView>
  );
}
```

**Step 5: Create Appearance screen**

```tsx
// apps/mobile/app/(app)/(tabs)/you/appearance.tsx
import { View, Text } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ScreenHeader } from "@/components/ui/screen-header";

export default function AppearanceScreen() {
  return (
    <SafeAreaView className="flex-1 bg-background" edges={["top"]}>
      <ScreenHeader title="Appearance" />
      <View className="flex-1 items-center justify-center px-6">
        <Text className="text-muted-foreground">Appearance settings coming soon</Text>
      </View>
    </SafeAreaView>
  );
}
```

**Step 6: Create Notifications screen**

```tsx
// apps/mobile/app/(app)/(tabs)/you/notifications.tsx
import { View, Text } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ScreenHeader } from "@/components/ui/screen-header";

export default function NotificationsScreen() {
  return (
    <SafeAreaView className="flex-1 bg-background" edges={["top"]}>
      <ScreenHeader title="Notifications" />
      <View className="flex-1 items-center justify-center px-6">
        <Text className="text-muted-foreground">Notification settings coming soon</Text>
      </View>
    </SafeAreaView>
  );
}
```

**Step 7: Add "Edit Profile" button to You screen**

Update the profile header section in `apps/mobile/app/(app)/(tabs)/you/index.tsx` to add a tappable "Edit Profile" link below the email:

Add after the email `<Text>`:
```tsx
<Pressable onPress={() => router.push("/(app)/(tabs)/you/edit-profile")}>
  <Text className="text-sm font-medium text-primary">Edit Profile</Text>
</Pressable>
```

(Import `Pressable` from `react-native` — it should already be available.)

**Step 8: Verify navigation works**

Run the app. On the You tab:
- Tap each settings row — verify it navigates to the correct detail screen
- Tap the back arrow — verify it returns to the You screen
- Tab bar should remain visible on the You index, but may hide on detail screens (this is fine)

**Step 9: Commit**

```bash
git add apps/mobile/components/ui/screen-header.tsx apps/mobile/app/(app)/(tabs)/you/
git commit -m "feat(mobile): add settings detail screens with back navigation"
```

---

### Task 5: Create admin detail screens (placeholders)

**Files:**
- Create: `apps/mobile/app/(app)/(tabs)/you/admin-dashboard.tsx`
- Create: `apps/mobile/app/(app)/(tabs)/you/admin-users.tsx`
- Create: `apps/mobile/app/(app)/(tabs)/you/admin-settings.tsx`

**Step 1: Create Admin Dashboard screen**

```tsx
// apps/mobile/app/(app)/(tabs)/you/admin-dashboard.tsx
import { View, Text } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ScreenHeader } from "@/components/ui/screen-header";

export default function AdminDashboardScreen() {
  return (
    <SafeAreaView className="flex-1 bg-background" edges={["top"]}>
      <ScreenHeader title="Admin Dashboard" />
      <View className="flex-1 items-center justify-center px-6">
        <Text className="text-muted-foreground">Admin dashboard coming soon</Text>
      </View>
    </SafeAreaView>
  );
}
```

**Step 2: Create Admin Users screen**

```tsx
// apps/mobile/app/(app)/(tabs)/you/admin-users.tsx
import { View, Text } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ScreenHeader } from "@/components/ui/screen-header";

export default function AdminUsersScreen() {
  return (
    <SafeAreaView className="flex-1 bg-background" edges={["top"]}>
      <ScreenHeader title="Users" />
      <View className="flex-1 items-center justify-center px-6">
        <Text className="text-muted-foreground">User management coming soon</Text>
      </View>
    </SafeAreaView>
  );
}
```

**Step 3: Create Admin Settings screen**

```tsx
// apps/mobile/app/(app)/(tabs)/you/admin-settings.tsx
import { View, Text } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ScreenHeader } from "@/components/ui/screen-header";

export default function AdminSettingsScreen() {
  return (
    <SafeAreaView className="flex-1 bg-background" edges={["top"]}>
      <ScreenHeader title="Admin Settings" />
      <View className="flex-1 items-center justify-center px-6">
        <Text className="text-muted-foreground">Admin settings coming soon</Text>
      </View>
    </SafeAreaView>
  );
}
```

**Step 4: Verify admin screens**

To test admin screens, the signed-in user must have `role: 'admin'` in the `profiles` table. If your dev user is an admin, you should see the Admin section in the You tab. Tap each row to verify navigation.

**Step 5: Commit**

```bash
git add apps/mobile/app/(app)/(tabs)/you/admin-dashboard.tsx apps/mobile/app/(app)/(tabs)/you/admin-users.tsx apps/mobile/app/(app)/(tabs)/you/admin-settings.tsx
git commit -m "feat(mobile): add admin detail screens (placeholder)"
```

---

### Task 6: Update RouteGuard for new tab routing

The RouteGuard in `apps/mobile/app/_layout.tsx` currently checks `segments[0] === "(app)"` for redirect logic. With the new `(tabs)` group nested inside `(app)`, verify the guard still works. The first segment should still be `"(app)"` so this likely needs no change — but verify and fix if needed.

**Files:**
- Verify/Modify: `apps/mobile/app/_layout.tsx`

**Step 1: Test the auth flow end-to-end**

1. Sign out — verify redirect to landing page
2. Sign in — verify redirect to Home tab
3. Close and reopen app — verify session persists and lands on Home tab
4. While signed in, manually navigate to `/(auth)/sign-in` — verify redirect back to app

**Step 2: Fix if needed**

If the RouteGuard breaks due to nested segments, update the check. The `segments[0]` should still be `"(app)"` since `(tabs)` is a layout group inside it. No change expected.

**Step 3: Commit (only if changes were made)**

```bash
git add apps/mobile/app/_layout.tsx
git commit -m "fix(mobile): update RouteGuard for nested tab routing"
```

---

### Task 7: Run typecheck and final verification

**Step 1: Run TypeScript check**

```bash
cd apps/mobile && npx tsc --noEmit
```

Fix any type errors.

**Step 2: Full manual test**

Verify:
- [ ] App starts without errors
- [ ] Auth flow (sign in/out) works
- [ ] 3 bottom tabs visible: Home, Activity, You
- [ ] Home tab shows welcome with user's first name
- [ ] Activity tab shows empty state
- [ ] You tab shows avatar, name, email, Edit Profile link
- [ ] You tab settings rows navigate to detail screens
- [ ] Back button on detail screens works
- [ ] Admin section only visible for admin users
- [ ] Sign Out button works

**Step 3: Final commit (if any fixes)**

```bash
git add -A apps/mobile/
git commit -m "fix(mobile): typecheck and polish mobile dashboard"
```

---

### Task 8: Update CLAUDE.md for mobile app

**Files:**
- Modify: `apps/mobile/CLAUDE.md`

**Step 1: Update the documentation**

Add the new navigation structure and component info to the mobile CLAUDE.md so future work has context.

Add after the existing content:

```markdown

## Navigation Structure

Bottom tab navigation with 3 tabs inside the `(app)` authenticated group:

```
app/(app)/(tabs)/_layout.tsx    — Tab bar (Home, Activity, You)
app/(app)/(tabs)/index.tsx      — Home tab
app/(app)/(tabs)/activity.tsx   — Activity tab
app/(app)/(tabs)/you/           — You tab (stack navigator)
  index.tsx                     — Profile header + settings list
  edit-profile.tsx              — Edit name/avatar
  password.tsx                  — Change password
  email.tsx                     — Change email
  appearance.tsx                — Theme preferences
  notifications.tsx             — Notification preferences
  admin-dashboard.tsx           — Admin dashboard (role-gated)
  admin-users.tsx               — Admin user management (role-gated)
  admin-settings.tsx            — Admin settings (role-gated)
```

## UI Components

Located in `components/ui/`:
- `button.tsx` — Button with variants (default, outline, ghost, destructive)
- `input.tsx` — Text input with label and error states
- `avatar.tsx` — Initials avatar circle (sm, default, lg)
- `settings-row.tsx` — Tappable settings row with icon, label, chevron
- `section-header.tsx` — Uppercase group label for settings sections
- `screen-header.tsx` — Back button + title header for detail screens

## Icons

Uses `@expo/vector-icons` Feather set (included with Expo, no extra install).
```

**Step 2: Commit**

```bash
git add apps/mobile/CLAUDE.md
git commit -m "docs(mobile): update CLAUDE.md with dashboard navigation structure"
```
