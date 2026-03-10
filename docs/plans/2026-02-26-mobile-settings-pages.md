# Mobile Settings Pages Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Build out all settings pages in the mobile app to match the web app's functionality — user profile editing, password change, appearance/theme toggle, notification preferences, and admin pages (dashboard, users, settings).

**Architecture:** All pages are client-side React Native screens using direct Supabase calls (no server actions). Each page follows the established pattern: `SafeAreaView` + `ScreenHeader` + content. Forms use `useState` + `supabase` client. Admin pages use existing RPC functions. Theme uses NativeWind's `useColorScheme` + AsyncStorage persistence.

**Tech Stack:** Expo Router, NativeWind v4, Supabase JS client, React Native built-in `Switch`, AsyncStorage, `@expo/vector-icons` Feather set.

---

## Task 1: Add `refreshProfile` to AuthProvider

**Files:**
- Modify: `apps/mobile/providers/auth-provider.tsx`

**Step 1: Add `refreshProfile` to the context type and value**

```tsx
// In AuthContextType, add:
refreshProfile: () => Promise<void>;

// In default context value, add:
refreshProfile: async () => {},

// In AuthProvider component, add before the return:
const refreshProfile = async () => {
  if (session?.user) {
    await fetchProfile(session.user.id);
  }
};

// In context value, add:
refreshProfile
```

**Step 2: Verify the app still runs**

Run: `npm run dev:mobile`
Expected: No errors, app loads normally.

**Step 3: Commit**

```bash
git add apps/mobile/providers/auth-provider.tsx
git commit -m "feat(mobile): add refreshProfile to AuthProvider context"
```

---

## Task 2: Create Switch UI Component

**Files:**
- Create: `apps/mobile/components/ui/switch.tsx`

**Step 1: Create the Switch component**

```tsx
import { Switch as RNSwitch } from "react-native";
import { useColorScheme } from "nativewind";

type SwitchProps = {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
};

export function Switch({ checked, onCheckedChange, disabled }: SwitchProps) {
  const { colorScheme } = useColorScheme();
  const isDark = colorScheme === "dark";

  return (
    <RNSwitch
      value={checked}
      onValueChange={onCheckedChange}
      disabled={disabled}
      trackColor={{
        false: isDark ? "rgb(55, 55, 55)" : "rgb(229, 229, 229)",
        true: isDark ? "rgb(250, 250, 250)" : "rgb(23, 23, 23)",
      }}
      thumbColor="rgb(255, 255, 255)"
      ios_backgroundColor={isDark ? "rgb(55, 55, 55)" : "rgb(229, 229, 229)"}
    />
  );
}
```

**Step 2: Commit**

```bash
git add apps/mobile/components/ui/switch.tsx
git commit -m "feat(mobile): add Switch UI component"
```

---

## Task 3: Build Edit Profile Page

**Files:**
- Modify: `apps/mobile/app/(app)/(tabs)/you/edit-profile.tsx`

**Step 1: Implement the edit profile screen**

Replace the stub entirely. Key features:
- Two `Input` fields: first name, last name
- `Avatar` display (lg, centered, read-only)
- Save button with loading state, disabled when form is unchanged
- On save: `supabase.from("profiles").update({ first_name, last_name }).eq("id", user.id)`
- After success: call `refreshProfile()`, show `Alert.alert("Success", "Profile updated")`, then `router.back()`
- On error: show `Alert.alert("Error", message)`

```tsx
import { useState } from "react";
import { View, Alert, KeyboardAvoidingView, Platform, ScrollView } from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { ScreenHeader } from "@/components/ui/screen-header";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/avatar";
import { useAuth } from "@/providers/auth-provider";
import { supabase } from "@/lib/supabase";

export default function EditProfileScreen() {
  const router = useRouter();
  const { user, profile, refreshProfile } = useAuth();
  const [firstName, setFirstName] = useState(profile?.first_name ?? "");
  const [lastName, setLastName] = useState(profile?.last_name ?? "");
  const [saving, setSaving] = useState(false);

  const isDirty =
    firstName !== (profile?.first_name ?? "") ||
    lastName !== (profile?.last_name ?? "");

  async function handleSave() {
    if (!user) return;
    setSaving(true);

    const { error } = await supabase
      .from("profiles")
      .update({ first_name: firstName, last_name: lastName })
      .eq("id", user.id);

    setSaving(false);

    if (error) {
      Alert.alert("Error", error.message);
      return;
    }

    await refreshProfile();
    Alert.alert("Success", "Profile updated");
    router.back();
  }

  return (
    <SafeAreaView className="flex-1 bg-background" edges={["top"]}>
      <ScreenHeader title="Edit Profile" />
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        className="flex-1"
      >
        <ScrollView
          contentContainerClassName="px-6 py-6"
          keyboardShouldPersistTaps="handled"
        >
          <View className="items-center mb-6">
            <Avatar
              firstName={firstName || profile?.first_name}
              lastName={lastName || profile?.last_name}
              size="lg"
            />
          </View>

          <View className="gap-4">
            <Input
              label="First name"
              placeholder="First name"
              value={firstName}
              onChangeText={setFirstName}
              autoCapitalize="words"
              textContentType="givenName"
            />
            <Input
              label="Last name"
              placeholder="Last name"
              value={lastName}
              onChangeText={setLastName}
              autoCapitalize="words"
              textContentType="familyName"
            />
          </View>

          <View className="mt-6">
            <Button
              onPress={handleSave}
              loading={saving}
              disabled={!isDirty}
            >
              Save changes
            </Button>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
```

**Step 2: Test manually**

1. Open app > You tab > tap "Edit Profile"
2. Change name > Save > verify success alert > verify You screen shows updated name
3. Open again > verify fields pre-filled with saved values
4. Try saving without changes > verify button is disabled

**Step 3: Commit**

```bash
git add apps/mobile/app/(app)/(tabs)/you/edit-profile.tsx
git commit -m "feat(mobile): implement edit profile screen"
```

---

## Task 4: Build Password Page

**Files:**
- Modify: `apps/mobile/app/(app)/(tabs)/you/password.tsx`

**Step 1: Implement the password screen**

```tsx
import { useState } from "react";
import { View, Text, Alert, KeyboardAvoidingView, Platform, ScrollView } from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { ScreenHeader } from "@/components/ui/screen-header";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { supabase } from "@/lib/supabase";

export default function PasswordScreen() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [saving, setSaving] = useState(false);

  const tooShort = password.length > 0 && password.length < 8;
  const mismatch = confirmPassword.length > 0 && password !== confirmPassword;
  const isValid = password.length >= 8 && password === confirmPassword;

  async function handleUpdate() {
    setSaving(true);

    const { error } = await supabase.auth.updateUser({ password });

    setSaving(false);

    if (error) {
      Alert.alert("Error", error.message);
      return;
    }

    setPassword("");
    setConfirmPassword("");
    Alert.alert("Success", "Password updated");
    router.back();
  }

  return (
    <SafeAreaView className="flex-1 bg-background" edges={["top"]}>
      <ScreenHeader title="Password" />
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        className="flex-1"
      >
        <ScrollView
          contentContainerClassName="px-6 py-6"
          keyboardShouldPersistTaps="handled"
        >
          <View className="gap-4">
            <Input
              label="New password"
              placeholder="Minimum 8 characters"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              textContentType="newPassword"
              autoComplete="new-password"
              error={tooShort ? "Password must be at least 8 characters" : undefined}
            />
            <Input
              label="Confirm password"
              placeholder="Confirm your new password"
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              secureTextEntry
              textContentType="newPassword"
              autoComplete="new-password"
              error={mismatch ? "Passwords do not match" : undefined}
            />
          </View>

          <View className="mt-6">
            <Button
              onPress={handleUpdate}
              loading={saving}
              disabled={!isValid}
            >
              Update password
            </Button>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
```

**Step 2: Test manually**

1. Open Password screen > type < 8 chars > verify error shown
2. Type 8+ chars > type mismatched confirm > verify mismatch error
3. Type matching passwords > verify button enabled > save > verify success

**Step 3: Commit**

```bash
git add apps/mobile/app/(app)/(tabs)/you/password.tsx
git commit -m "feat(mobile): implement password change screen"
```

---

## Task 5: Dark Mode Infrastructure

**Files:**
- Modify: `apps/mobile/app/_layout.tsx` (theme persistence on startup)
- Modify: `apps/mobile/components/ui/screen-header.tsx` (dark mode icon fix)
- Modify: `apps/mobile/app/(app)/(tabs)/_layout.tsx` (dark mode tab bar)

**Step 1: Add theme persistence to root layout**

In `apps/mobile/app/_layout.tsx`, add theme restoration from AsyncStorage on app startup:

```tsx
import "../global.css";
import { useEffect, useState } from "react";
import { Stack } from "expo-router";
import { useColorScheme } from "nativewind";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { AuthProvider, useAuth } from "@/providers/auth-provider";

function RootNavigator() {
  const { session, loading } = useAuth();
  const { setColorScheme } = useColorScheme();
  const [themeLoaded, setThemeLoaded] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem("theme").then((stored) => {
      if (stored === "light" || stored === "dark" || stored === "system") {
        setColorScheme(stored);
      }
      setThemeLoaded(true);
    });
  }, []);

  if (loading || !themeLoaded) {
    return null;
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={!session}>
        <Stack.Screen name="index" />
        <Stack.Screen name="(auth)" />
      </Stack.Protected>

      <Stack.Protected guard={!!session}>
        <Stack.Screen name="(app)" />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <RootNavigator />
    </AuthProvider>
  );
}
```

**Step 2: Fix ScreenHeader dark mode**

In `apps/mobile/components/ui/screen-header.tsx`, change the hardcoded back arrow color to be theme-aware:

```tsx
import { View, Text, Pressable } from "react-native";
import { useRouter } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { useColorScheme } from "nativewind";

type ScreenHeaderProps = {
  title: string;
};

export function ScreenHeader({ title }: ScreenHeaderProps) {
  const router = useRouter();
  const { colorScheme } = useColorScheme();

  return (
    <View className="flex-row items-center gap-3 px-4 py-3 border-b border-border">
      <Pressable onPress={() => router.back()} className="p-1 active:opacity-70">
        <Feather
          name="arrow-left"
          size={24}
          color={colorScheme === "dark" ? "rgb(250, 250, 250)" : "rgb(23, 23, 23)"}
        />
      </Pressable>
      <Text className="text-lg font-semibold text-foreground">{title}</Text>
    </View>
  );
}
```

**Step 3: Fix tab bar dark mode**

In `apps/mobile/app/(app)/(tabs)/_layout.tsx`, make tab bar colors theme-aware:

```tsx
import { Tabs } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { useColorScheme } from "nativewind";

export default function TabsLayout() {
  const { colorScheme } = useColorScheme();
  const isDark = colorScheme === "dark";

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: isDark ? "rgb(250, 250, 250)" : "rgb(23, 23, 23)",
        tabBarInactiveTintColor: isDark ? "rgb(163, 163, 163)" : "rgb(115, 115, 115)",
        tabBarStyle: {
          backgroundColor: isDark ? "rgb(23, 23, 23)" : "rgb(255, 255, 255)",
          borderTopColor: isDark ? "rgb(55, 55, 55)" : "rgb(229, 229, 229)",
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

**Step 4: Commit**

```bash
git add apps/mobile/app/_layout.tsx apps/mobile/components/ui/screen-header.tsx apps/mobile/app/(app)/(tabs)/_layout.tsx
git commit -m "feat(mobile): add dark mode infrastructure with theme persistence"
```

---

## Task 6: Build Appearance Page

**Files:**
- Modify: `apps/mobile/app/(app)/(tabs)/you/appearance.tsx`

**Step 1: Implement the appearance screen**

```tsx
import { View, Text, Pressable } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useColorScheme } from "nativewind";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { ScreenHeader } from "@/components/ui/screen-header";
import { useState, useEffect } from "react";

type ThemeOption = "light" | "dark" | "system";

const options: { value: ThemeOption; label: string; description: string; icon: keyof typeof Feather.glyphMap }[] = [
  { value: "light", label: "Light", description: "Always use light theme", icon: "sun" },
  { value: "dark", label: "Dark", description: "Always use dark theme", icon: "moon" },
  { value: "system", label: "System", description: "Match your device settings", icon: "smartphone" },
];

export default function AppearanceScreen() {
  const { colorScheme, setColorScheme } = useColorScheme();
  const [selected, setSelected] = useState<ThemeOption>("system");

  useEffect(() => {
    AsyncStorage.getItem("theme").then((stored) => {
      if (stored === "light" || stored === "dark" || stored === "system") {
        setSelected(stored);
      }
    });
  }, []);

  function handleSelect(value: ThemeOption) {
    setSelected(value);
    setColorScheme(value);
    AsyncStorage.setItem("theme", value);
  }

  return (
    <SafeAreaView className="flex-1 bg-background" edges={["top"]}>
      <ScreenHeader title="Appearance" />
      <View className="px-6 pt-4 gap-3">
        <Text className="text-sm text-muted-foreground mb-1">
          Choose how the app looks.
        </Text>

        {options.map((option) => {
          const isActive = selected === option.value;
          return (
            <Pressable
              key={option.value}
              onPress={() => handleSelect(option.value)}
              className={`flex-row items-center gap-4 rounded-lg border-2 p-4 ${
                isActive ? "border-primary bg-secondary" : "border-border"
              }`}
            >
              <Feather
                name={option.icon}
                size={22}
                color={
                  colorScheme === "dark"
                    ? "rgb(250, 250, 250)"
                    : "rgb(23, 23, 23)"
                }
              />
              <View className="flex-1">
                <Text className="text-base font-medium text-foreground">
                  {option.label}
                </Text>
                <Text className="text-sm text-muted-foreground">
                  {option.description}
                </Text>
              </View>
              <View
                className={`h-5 w-5 rounded-full border-2 items-center justify-center ${
                  isActive ? "border-primary" : "border-border"
                }`}
              >
                {isActive && (
                  <View className="h-2.5 w-2.5 rounded-full bg-primary" />
                )}
              </View>
            </Pressable>
          );
        })}
      </View>
    </SafeAreaView>
  );
}
```

**Step 2: Test manually**

1. Open Appearance > tap Dark > verify app switches to dark mode
2. Tap Light > verify app switches to light mode
3. Tap System > verify it matches device setting
4. Kill and reopen app > verify theme persisted from AsyncStorage

**Step 3: Commit**

```bash
git add apps/mobile/app/(app)/(tabs)/you/appearance.tsx
git commit -m "feat(mobile): implement appearance/theme settings screen"
```

---

## Task 7: Build Notifications Page

**Files:**
- Modify: `apps/mobile/app/(app)/(tabs)/you/notifications.tsx`

**Step 1: Implement the notifications screen**

```tsx
import { useState, useEffect } from "react";
import { View, Text, Alert, ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ScreenHeader } from "@/components/ui/screen-header";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/providers/auth-provider";
import { supabase } from "@/lib/supabase";

type NotificationPrefs = {
  product_updates: boolean;
  marketing: boolean;
  security_alerts: boolean;
};

const defaults: NotificationPrefs = {
  product_updates: true,
  marketing: true,
  security_alerts: true,
};

const notificationOptions: {
  key: keyof NotificationPrefs;
  label: string;
  description: string;
  locked?: boolean;
}[] = [
  {
    key: "product_updates",
    label: "Product updates",
    description: "News about product features and improvements",
  },
  {
    key: "marketing",
    label: "Marketing",
    description: "Promotional offers and announcements",
  },
  {
    key: "security_alerts",
    label: "Security alerts",
    description: "Important security notifications (always on)",
    locked: true,
  },
];

export default function NotificationsScreen() {
  const { user } = useAuth();
  const [prefs, setPrefs] = useState<NotificationPrefs>(defaults);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    supabase
      .from("profiles")
      .select("notification_preferences")
      .eq("id", user.id)
      .single()
      .then(({ data }) => {
        if (data?.notification_preferences) {
          setPrefs({ ...defaults, ...data.notification_preferences });
        }
        setLoading(false);
      });
  }, [user]);

  async function handleToggle(key: keyof NotificationPrefs) {
    if (key === "security_alerts" || !user) return;
    const prev = { ...prefs };
    const updated = { ...prefs, [key]: !prefs[key] };
    setPrefs(updated);
    setSaving(key);

    const { error } = await supabase
      .from("profiles")
      .update({ notification_preferences: updated })
      .eq("id", user.id);

    if (error) {
      setPrefs(prev);
      Alert.alert("Error", "Failed to update preferences");
    }
    setSaving(null);
  }

  return (
    <SafeAreaView className="flex-1 bg-background" edges={["top"]}>
      <ScreenHeader title="Notifications" />
      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" />
        </View>
      ) : (
        <View className="px-6 pt-4">
          <Text className="text-sm text-muted-foreground mb-4">
            Choose which notifications you receive.
          </Text>
          {notificationOptions.map((option) => (
            <View
              key={option.key}
              className="flex-row items-center justify-between py-4 border-b border-border"
            >
              <View className="flex-1 mr-4">
                <Text className="text-base text-foreground">{option.label}</Text>
                <Text className="text-sm text-muted-foreground">
                  {option.description}
                </Text>
              </View>
              <Switch
                checked={prefs[option.key]}
                onCheckedChange={() => handleToggle(option.key)}
                disabled={option.locked || saving === option.key}
              />
            </View>
          ))}
        </View>
      )}
    </SafeAreaView>
  );
}
```

**Step 2: Test manually**

1. Open Notifications > verify toggles load with current preferences
2. Toggle Product updates off > verify it saves (no error)
3. Verify Security alerts toggle is disabled
4. Toggle Marketing > verify optimistic update (switch flips immediately)

**Step 3: Commit**

```bash
git add apps/mobile/app/(app)/(tabs)/you/notifications.tsx
git commit -m "feat(mobile): implement notification preferences screen"
```

---

## Task 8: Build Admin Dashboard Page

**Files:**
- Modify: `apps/mobile/app/(app)/(tabs)/you/admin-dashboard.tsx`

**Step 1: Implement the admin dashboard screen**

```tsx
import { useState, useEffect } from "react";
import { View, Text, ActivityIndicator, ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useColorScheme } from "nativewind";
import { ScreenHeader } from "@/components/ui/screen-header";
import { SectionHeader } from "@/components/ui/section-header";
import { useAuth } from "@/providers/auth-provider";
import { supabase } from "@/lib/supabase";

type Stats = {
  totalUsers: number;
  new7d: number;
  new30d: number;
  new90d: number;
};

type AppStatus = Record<string, boolean>;

function StatCard({
  label,
  value,
  icon,
}: {
  label: string;
  value: number;
  icon: keyof typeof Feather.glyphMap;
}) {
  const { colorScheme } = useColorScheme();
  return (
    <View className="flex-1 min-w-[48%] bg-card rounded-lg p-4 border border-border m-1">
      <Feather
        name={icon}
        size={18}
        color={colorScheme === "dark" ? "rgb(163, 163, 163)" : "rgb(115, 115, 115)"}
      />
      <Text className="text-2xl font-bold text-foreground mt-2">{value}</Text>
      <Text className="text-sm text-muted-foreground">{label}</Text>
    </View>
  );
}

function StatusBadge({ label, enabled }: { label: string; enabled: boolean }) {
  return (
    <View className="flex-row items-center justify-between px-4 py-3.5 bg-card border-b border-border">
      <Text className="text-base text-foreground">{label}</Text>
      <View
        className={`rounded-full px-2.5 py-0.5 ${
          enabled ? "bg-primary" : "bg-muted"
        }`}
      >
        <Text
          className={`text-xs font-medium ${
            enabled ? "text-primary-foreground" : "text-muted-foreground"
          }`}
        >
          {enabled ? "On" : "Off"}
        </Text>
      </View>
    </View>
  );
}

export default function AdminDashboardScreen() {
  const { profile } = useAuth();
  const [stats, setStats] = useState<Stats | null>(null);
  const [appStatus, setAppStatus] = useState<AppStatus | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (profile?.role !== "admin") return;

    const now = Date.now();
    Promise.all([
      supabase.from("profiles").select("*", { count: "exact", head: true }),
      supabase
        .from("profiles")
        .select("*", { count: "exact", head: true })
        .gte("created_at", new Date(now - 7 * 86400000).toISOString()),
      supabase
        .from("profiles")
        .select("*", { count: "exact", head: true })
        .gte("created_at", new Date(now - 30 * 86400000).toISOString()),
      supabase
        .from("profiles")
        .select("*", { count: "exact", head: true })
        .gte("created_at", new Date(now - 90 * 86400000).toISOString()),
      supabase
        .from("app_settings")
        .select("key, value")
        .in("key", [
          "maintenance_mode",
          "allow_signups",
          "require_email_verification",
          "enable_notifications",
        ]),
    ]).then(([total, d7, d30, d90, settings]) => {
      setStats({
        totalUsers: total.count ?? 0,
        new7d: d7.count ?? 0,
        new30d: d30.count ?? 0,
        new90d: d90.count ?? 0,
      });
      const map: AppStatus = {};
      (settings.data ?? []).forEach((r) => {
        map[r.key] = r.value as boolean;
      });
      setAppStatus(map);
      setLoading(false);
    });
  }, [profile?.role]);

  return (
    <SafeAreaView className="flex-1 bg-background" edges={["top"]}>
      <ScreenHeader title="Admin Dashboard" />
      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" />
        </View>
      ) : (
        <ScrollView className="flex-1">
          <SectionHeader title="Users" />
          <View className="flex-row flex-wrap px-3">
            <StatCard label="Total Users" value={stats?.totalUsers ?? 0} icon="users" />
            <StatCard label="New (7 days)" value={stats?.new7d ?? 0} icon="trending-up" />
            <StatCard label="New (30 days)" value={stats?.new30d ?? 0} icon="trending-up" />
            <StatCard label="New (90 days)" value={stats?.new90d ?? 0} icon="trending-up" />
          </View>

          <SectionHeader title="App Status" />
          <View className="border-y border-border">
            <StatusBadge
              label="Maintenance Mode"
              enabled={appStatus?.maintenance_mode ?? false}
            />
            <StatusBadge
              label="Signups"
              enabled={appStatus?.allow_signups ?? true}
            />
            <StatusBadge
              label="Email Verification"
              enabled={appStatus?.require_email_verification ?? true}
            />
            <StatusBadge
              label="Notifications"
              enabled={appStatus?.enable_notifications ?? true}
            />
          </View>

          <View className="h-8" />
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
```

**Step 2: Test manually**

1. Sign in as admin > You tab > Admin > Dashboard
2. Verify user stat cards show correct counts
3. Verify app status badges reflect current settings

**Step 3: Commit**

```bash
git add apps/mobile/app/(app)/(tabs)/you/admin-dashboard.tsx
git commit -m "feat(mobile): implement admin dashboard screen"
```

---

## Task 9: Build Admin Users Page

**Files:**
- Modify: `apps/mobile/app/(app)/(tabs)/you/admin-users.tsx`

**Step 1: Implement the admin users screen**

This is the most complex page. Uses `FlatList` for performance, debounced search, and `Alert.alert` for user actions.

```tsx
import { useState, useEffect, useRef, useCallback } from "react";
import {
  View,
  Text,
  Alert,
  ActivityIndicator,
  FlatList,
  Pressable,
  TextInput,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useColorScheme } from "nativewind";
import { ScreenHeader } from "@/components/ui/screen-header";
import { Avatar } from "@/components/ui/avatar";
import { useAuth } from "@/providers/auth-provider";
import { supabase } from "@/lib/supabase";

type AdminUser = {
  id: string;
  first_name: string | null;
  last_name: string | null;
  email: string;
  avatar_url: string | null;
  role: string;
  status: string;
  created_at: string;
};

export default function AdminUsersScreen() {
  const { user, profile } = useAuth();
  const { colorScheme } = useColorScheme();
  const isDark = colorScheme === "dark";
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const searchTimeout = useRef<ReturnType<typeof setTimeout>>();

  const fetchUsers = useCallback(async (query?: string) => {
    setLoading(true);
    const { data, error } = await supabase.rpc("admin_get_users", {
      search_query: query || null,
      role_filter: null,
      status_filter: null,
      joined_after: null,
      joined_before: null,
      sort_column: "created_at",
      sort_order: "desc",
      page_number: 1,
      page_size: 50,
      inactive_threshold_days: 30,
    });
    if (!error && data) setUsers(data);
    setLoading(false);
  }, []);

  useEffect(() => {
    if (profile?.role === "admin") fetchUsers();
  }, [profile?.role, fetchUsers]);

  function handleSearch(text: string) {
    setSearch(text);
    clearTimeout(searchTimeout.current);
    searchTimeout.current = setTimeout(() => fetchUsers(text), 300);
  }

  async function handleRoleChange(targetUser: AdminUser) {
    const newRole = targetUser.role === "admin" ? "user" : "admin";
    const { error } = await supabase
      .from("profiles")
      .update({ role: newRole })
      .eq("id", targetUser.id);

    if (error) {
      Alert.alert("Error", error.message);
    } else {
      fetchUsers(search);
    }
  }

  async function handleSuspend(targetUser: AdminUser) {
    const { error } = await supabase
      .from("profiles")
      .update({ status: "suspended", suspended_reason: null })
      .eq("id", targetUser.id);

    if (error) {
      Alert.alert("Error", error.message);
    } else {
      fetchUsers(search);
    }
  }

  async function handleUnsuspend(targetUser: AdminUser) {
    const { error } = await supabase
      .from("profiles")
      .update({ status: "active", suspended_reason: null })
      .eq("id", targetUser.id);

    if (error) {
      Alert.alert("Error", error.message);
    } else {
      fetchUsers(search);
    }
  }

  function handleUserPress(targetUser: AdminUser) {
    if (targetUser.id === user?.id) return;

    const name =
      [targetUser.first_name, targetUser.last_name].filter(Boolean).join(" ") ||
      targetUser.email;

    const buttons: any[] = [
      {
        text: targetUser.role === "admin" ? "Change to User" : "Make Admin",
        onPress: () =>
          Alert.alert(
            "Change Role",
            `Change ${name} to ${targetUser.role === "admin" ? "user" : "admin"}?`,
            [
              { text: "Cancel", style: "cancel" },
              { text: "Confirm", onPress: () => handleRoleChange(targetUser) },
            ]
          ),
      },
    ];

    if (targetUser.status === "suspended") {
      buttons.push({
        text: "Unsuspend",
        onPress: () => handleUnsuspend(targetUser),
      });
    } else {
      buttons.push({
        text: "Suspend",
        style: "destructive",
        onPress: () =>
          Alert.alert("Suspend User", `Suspend ${name}?`, [
            { text: "Cancel", style: "cancel" },
            {
              text: "Suspend",
              style: "destructive",
              onPress: () => handleSuspend(targetUser),
            },
          ]),
      });
    }

    buttons.push({ text: "Cancel", style: "cancel" });

    Alert.alert(name, `${targetUser.email}\nRole: ${targetUser.role}\nStatus: ${targetUser.status}`, buttons);
  }

  function renderUser({ item }: { item: AdminUser }) {
    const isSelf = item.id === user?.id;
    return (
      <Pressable
        onPress={() => handleUserPress(item)}
        disabled={isSelf}
        className="flex-row items-center px-4 py-3 bg-card border-b border-border active:opacity-70"
      >
        <Avatar firstName={item.first_name} lastName={item.last_name} size="sm" />
        <View className="flex-1 ml-3">
          <Text className="text-base text-foreground">
            {[item.first_name, item.last_name].filter(Boolean).join(" ") || "No name"}
            {isSelf && " (you)"}
          </Text>
          <Text className="text-sm text-muted-foreground">{item.email}</Text>
        </View>
        <View className="items-end gap-1">
          <View className={`rounded-full px-2 py-0.5 ${item.role === "admin" ? "bg-primary" : "bg-muted"}`}>
            <Text className={`text-xs font-medium ${item.role === "admin" ? "text-primary-foreground" : "text-muted-foreground"}`}>
              {item.role}
            </Text>
          </View>
          {item.status === "suspended" && (
            <View className="rounded-full px-2 py-0.5 bg-destructive">
              <Text className="text-xs font-medium text-destructive-foreground">suspended</Text>
            </View>
          )}
        </View>
      </Pressable>
    );
  }

  return (
    <SafeAreaView className="flex-1 bg-background" edges={["top"]}>
      <ScreenHeader title="Users" />
      <View className="px-4 py-2">
        <View className="flex-row items-center rounded-lg border border-input bg-transparent px-3 py-2.5">
          <Feather
            name="search"
            size={18}
            color={isDark ? "rgb(163, 163, 163)" : "rgb(115, 115, 115)"}
          />
          <TextInput
            className="flex-1 ml-2 text-base text-foreground"
            placeholder="Search users..."
            placeholderTextColor={isDark ? "rgb(163, 163, 163)" : "rgb(115, 115, 115)"}
            value={search}
            onChangeText={handleSearch}
            autoCapitalize="none"
          />
        </View>
      </View>
      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" />
        </View>
      ) : (
        <FlatList
          data={users}
          renderItem={renderUser}
          keyExtractor={(item) => item.id}
          ListEmptyComponent={
            <View className="flex-1 items-center justify-center py-12">
              <Text className="text-muted-foreground">No users found</Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}
```

**Step 2: Test manually**

1. Sign in as admin > You > Admin > Users
2. Verify user list loads with names, emails, role badges
3. Search for a user > verify debounced search works
4. Tap a user (not yourself) > verify action sheet appears
5. Change role > verify confirmation dialog > verify list refreshes
6. Verify you cannot act on yourself (tap does nothing)

**Step 3: Commit**

```bash
git add apps/mobile/app/(app)/(tabs)/you/admin-users.tsx
git commit -m "feat(mobile): implement admin user management screen"
```

---

## Task 10: Build Admin Settings Page

**Files:**
- Modify: `apps/mobile/app/(app)/(tabs)/you/admin-settings.tsx`

**Step 1: Implement the admin settings screen**

Combines General settings + Feature toggles in one scrollable page.

```tsx
import { useState, useEffect } from "react";
import {
  View,
  Text,
  Alert,
  ActivityIndicator,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Pressable,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ScreenHeader } from "@/components/ui/screen-header";
import { SectionHeader } from "@/components/ui/section-header";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/providers/auth-provider";
import { supabase } from "@/lib/supabase";

type Settings = {
  app_name: string;
  app_tagline: string;
  default_user_role: string;
  maintenance_mode: boolean;
  allow_signups: boolean;
  enable_notifications: boolean;
  enable_avatars: boolean;
  require_email_verification: boolean;
  enable_cookie_consent: boolean;
};

const defaults: Settings = {
  app_name: "",
  app_tagline: "",
  default_user_role: "user",
  maintenance_mode: false,
  allow_signups: true,
  enable_notifications: true,
  enable_avatars: true,
  require_email_verification: true,
  enable_cookie_consent: false,
};

const featureOptions: {
  key: keyof Settings;
  label: string;
  description: string;
}[] = [
  { key: "allow_signups", label: "Allow signups", description: "Allow new users to create accounts" },
  { key: "enable_notifications", label: "Notifications", description: "Send email notifications to users" },
  { key: "enable_avatars", label: "User avatars", description: "Allow users to upload profile pictures" },
  { key: "require_email_verification", label: "Email verification", description: "Require users to verify their email" },
  { key: "enable_cookie_consent", label: "Cookie consent", description: "Show cookie consent banner" },
];

export default function AdminSettingsScreen() {
  const { user, profile } = useAuth();
  const [settings, setSettings] = useState<Settings>(defaults);
  const [loading, setLoading] = useState(true);
  const [savingGeneral, setSavingGeneral] = useState(false);
  const [savingFeature, setSavingFeature] = useState<string | null>(null);

  useEffect(() => {
    if (profile?.role !== "admin") return;
    supabase
      .from("app_settings")
      .select("key, value")
      .then(({ data }) => {
        if (data) {
          const map = Object.fromEntries(data.map((r) => [r.key, r.value]));
          setSettings((prev) => ({ ...prev, ...map }));
        }
        setLoading(false);
      });
  }, [profile?.role]);

  async function handleSaveGeneral() {
    if (!user) return;
    setSavingGeneral(true);

    const entries = [
      { key: "app_name", value: settings.app_name },
      { key: "app_tagline", value: settings.app_tagline },
      { key: "default_user_role", value: settings.default_user_role },
      { key: "maintenance_mode", value: settings.maintenance_mode },
    ].map((e) => ({ ...e, updated_by: user.id }));

    const { error } = await supabase
      .from("app_settings")
      .upsert(entries, { onConflict: "key" });

    setSavingGeneral(false);
    if (error) Alert.alert("Error", error.message);
    else Alert.alert("Success", "Settings saved");
  }

  async function handleFeatureToggle(key: keyof Settings) {
    if (!user) return;
    const prev = { ...settings };
    const updated = { ...settings, [key]: !settings[key] };
    setSettings(updated);
    setSavingFeature(key);

    const { error } = await supabase
      .from("app_settings")
      .upsert(
        { key, value: updated[key], updated_by: user.id },
        { onConflict: "key" }
      );

    if (error) {
      setSettings(prev);
      Alert.alert("Error", "Failed to update setting");
    }
    setSavingFeature(null);
  }

  if (loading) {
    return (
      <SafeAreaView className="flex-1 bg-background" edges={["top"]}>
        <ScreenHeader title="Admin Settings" />
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView className="flex-1 bg-background" edges={["top"]}>
      <ScreenHeader title="Admin Settings" />
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        className="flex-1"
      >
        <ScrollView
          contentContainerClassName="pb-8"
          keyboardShouldPersistTaps="handled"
        >
          {/* General Section */}
          <SectionHeader title="General" />
          <View className="px-6 gap-4">
            <Input
              label="App name"
              placeholder="Your app name"
              value={settings.app_name}
              onChangeText={(text) =>
                setSettings((prev) => ({ ...prev, app_name: text }))
              }
            />
            <Input
              label="Tagline"
              placeholder="A short description"
              value={settings.app_tagline}
              onChangeText={(text) =>
                setSettings((prev) => ({ ...prev, app_tagline: text }))
              }
            />

            <View className="gap-1.5">
              <Text className="text-sm font-medium text-foreground">
                Default user role
              </Text>
              <View className="flex-row rounded-lg border border-border overflow-hidden">
                {["user", "admin"].map((role) => (
                  <Pressable
                    key={role}
                    onPress={() =>
                      setSettings((prev) => ({
                        ...prev,
                        default_user_role: role,
                      }))
                    }
                    className={`flex-1 py-2.5 items-center ${
                      settings.default_user_role === role
                        ? "bg-primary"
                        : "bg-transparent"
                    }`}
                  >
                    <Text
                      className={`text-sm font-medium capitalize ${
                        settings.default_user_role === role
                          ? "text-primary-foreground"
                          : "text-foreground"
                      }`}
                    >
                      {role}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <View className="flex-row items-center justify-between py-2">
              <View className="flex-1 mr-4">
                <Text className="text-sm font-medium text-foreground">
                  Maintenance mode
                </Text>
                <Text className="text-sm text-muted-foreground">
                  Temporarily disable access for non-admin users
                </Text>
              </View>
              <Switch
                checked={settings.maintenance_mode}
                onCheckedChange={(val) =>
                  setSettings((prev) => ({ ...prev, maintenance_mode: val }))
                }
              />
            </View>

            <Button onPress={handleSaveGeneral} loading={savingGeneral}>
              Save general settings
            </Button>
          </View>

          {/* Features Section */}
          <SectionHeader title="Features" />
          <View className="px-6">
            {featureOptions.map((option) => (
              <View
                key={option.key}
                className="flex-row items-center justify-between py-4 border-b border-border"
              >
                <View className="flex-1 mr-4">
                  <Text className="text-base text-foreground">
                    {option.label}
                  </Text>
                  <Text className="text-sm text-muted-foreground">
                    {option.description}
                  </Text>
                </View>
                <Switch
                  checked={settings[option.key] as boolean}
                  onCheckedChange={() => handleFeatureToggle(option.key)}
                  disabled={savingFeature === option.key}
                />
              </View>
            ))}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
```

**Step 2: Test manually**

1. Sign in as admin > You > Admin > Settings
2. Verify general settings load with current values
3. Change app name > Save > verify success alert
4. Toggle a feature > verify optimistic update (no alert on success)
5. Test the role segmented control

**Step 3: Commit**

```bash
git add apps/mobile/app/(app)/(tabs)/you/admin-settings.tsx
git commit -m "feat(mobile): implement admin settings screen"
```

---

## Task 11: Final Verification & Commit

**Step 1: Full walkthrough**

Test every page in sequence:
1. Edit Profile > change name > save > verify You screen updated
2. Password > change password > verify success
3. Appearance > toggle to Dark > verify entire app switches theme
4. Appearance > toggle to Light > verify it switches back
5. Notifications > toggle product updates > verify it saves
6. Admin Dashboard > verify stats load
7. Admin Users > search a user > tap > change role
8. Admin Settings > change a general setting > toggle a feature
9. Kill app > reopen > verify theme persisted

**Step 2: Final commit (if any fixes needed)**

```bash
git add -A
git commit -m "fix(mobile): polish settings pages after manual testing"
```

---

## Summary of All Files

| File | Action | Description |
|------|--------|-------------|
| `apps/mobile/providers/auth-provider.tsx` | Modify | Add `refreshProfile()` to context |
| `apps/mobile/components/ui/switch.tsx` | Create | Toggle switch component |
| `apps/mobile/app/_layout.tsx` | Modify | Theme persistence on startup |
| `apps/mobile/components/ui/screen-header.tsx` | Modify | Dark mode icon color |
| `apps/mobile/app/(app)/(tabs)/_layout.tsx` | Modify | Dark mode tab bar |
| `apps/mobile/app/(app)/(tabs)/you/edit-profile.tsx` | Modify | Full implementation |
| `apps/mobile/app/(app)/(tabs)/you/password.tsx` | Modify | Full implementation |
| `apps/mobile/app/(app)/(tabs)/you/appearance.tsx` | Modify | Full implementation |
| `apps/mobile/app/(app)/(tabs)/you/notifications.tsx` | Modify | Full implementation |
| `apps/mobile/app/(app)/(tabs)/you/admin-dashboard.tsx` | Modify | Full implementation |
| `apps/mobile/app/(app)/(tabs)/you/admin-users.tsx` | Modify | Full implementation |
| `apps/mobile/app/(app)/(tabs)/you/admin-settings.tsx` | Modify | Full implementation |
| `apps/mobile/app/(app)/(tabs)/you/email.tsx` | No change | Stays as "coming soon" stub |
