# iOS Grouped Settings Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Redesign the mobile You tab to use iOS-style grouped rounded cards on a muted background, creating a premium native feel.

**Architecture:** Add a `variant="grouped"` prop to `ScreenLayout` for muted backgrounds, create a `SettingsGroup` component that wraps rows in rounded cards with auto-inserted separators, update the profile header to a horizontal card layout, and bump the page title size. Update `UI_STANDARDS.md` with the new patterns.

**Tech Stack:** React Native, NativeWind v4, Expo Router, existing semantic color tokens

---

### Task 1: Add `variant` prop to `ScreenLayout`

**Files:**
- Modify: `apps/mobile/components/ui/screen-layout.tsx`

**Step 1: Update ScreenLayout to accept a variant prop**

Change the type and component to support `variant="default" | "grouped"`:

```tsx
import { Platform, KeyboardAvoidingView, ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { ReactNode } from "react";

type ScreenLayoutProps = {
  children: ReactNode;
  scroll?: boolean;
  hasForm?: boolean;
  variant?: "default" | "grouped";
  className?: string;
};

export function ScreenLayout({
  children,
  scroll = true,
  hasForm = false,
  variant = "default",
  className = "",
}: ScreenLayoutProps) {
  const bgClass = variant === "grouped" ? "bg-muted" : "bg-background";

  const content = scroll ? (
    <ScrollView
      className="flex-1"
      contentContainerClassName="pb-8"
      keyboardShouldPersistTaps={hasForm ? "handled" : undefined}
    >
      {children}
    </ScrollView>
  ) : (
    children
  );

  const wrapped = hasForm ? (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      className="flex-1"
    >
      {content}
    </KeyboardAvoidingView>
  ) : (
    content
  );

  return (
    <SafeAreaView
      className={`flex-1 ${bgClass} ${className}`}
      edges={["top"]}
    >
      {wrapped}
    </SafeAreaView>
  );
}
```

**Step 2: Verify no existing screens break**

Run: `cd apps/mobile && npx expo export --platform ios --no-minify 2>&1 | head -20`
Expected: No errors (the default variant preserves current behavior)

**Step 3: Commit**

```bash
git add apps/mobile/components/ui/screen-layout.tsx
git commit -m "feat(mobile): add grouped variant to ScreenLayout for muted backgrounds"
```

---

### Task 2: Create `SettingsGroup` component

**Files:**
- Create: `apps/mobile/components/ui/settings-group.tsx`

**Step 1: Create the SettingsGroup component**

This wraps children in a rounded card and auto-inserts `Separator` dividers between them. It filters out null/undefined children (for conditional rows).

```tsx
import { View } from "react-native";
import { Separator } from "./separator";
import type { ReactNode } from "react";
import React from "react";

type SettingsGroupProps = {
  children: ReactNode;
  className?: string;
};

export function SettingsGroup({ children, className = "" }: SettingsGroupProps) {
  const validChildren = React.Children.toArray(children).filter(Boolean);

  return (
    <View
      className={`mx-4 overflow-hidden rounded-xl bg-card ${className}`}
    >
      {validChildren.map((child, index) => (
        <React.Fragment key={index}>
          {index > 0 && <Separator inset />}
          {child}
        </React.Fragment>
      ))}
    </View>
  );
}
```

**Step 2: Commit**

```bash
git add apps/mobile/components/ui/settings-group.tsx
git commit -m "feat(mobile): add SettingsGroup component for iOS grouped cards"
```

---

### Task 3: Update `SectionHeader` padding for grouped cards

**Files:**
- Modify: `apps/mobile/components/ui/section-header.tsx`

**Step 1: Adjust padding to align with inset grouped cards**

The section header needs `px-5` (to visually align with the card's `mx-4` + internal padding) and tighter bottom padding:

```tsx
import { Text } from "react-native";

type SectionHeaderProps = {
  title: string;
};

export function SectionHeader({ title }: SectionHeaderProps) {
  return (
    <Text className="px-5 pb-1.5 pt-6 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
      {title}
    </Text>
  );
}
```

**Step 2: Commit**

```bash
git add apps/mobile/components/ui/section-header.tsx
git commit -m "feat(mobile): adjust SectionHeader padding for grouped card alignment"
```

---

### Task 4: Update `SettingsRow` padding

**Files:**
- Modify: `apps/mobile/components/ui/settings-row.tsx`

**Step 1: Increase vertical padding and remove bg-card**

The row no longer needs its own `bg-card` since the parent `SettingsGroup` provides it. Bump `py-3.5` to `py-4` for more breathing room:

```tsx
import { Pressable, View, Text } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useThemeColor } from "@/hooks/use-theme-color";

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
  const mutedFg = useThemeColor("muted-foreground");
  const destructiveColor = useThemeColor("destructive");

  return (
    <Pressable
      onPress={onPress}
      className="flex-row items-center px-4 py-4 active:opacity-80"
    >
      {icon && (
        <View className="mr-3">
          <Feather
            name={icon}
            size={20}
            color={destructive ? destructiveColor : mutedFg}
          />
        </View>
      )}
      <Text
        className={`flex-1 text-base font-medium ${
          destructive ? "text-destructive" : "text-foreground"
        }`}
      >
        {label}
      </Text>
      {value && (
        <Text className="mr-2 text-sm text-muted-foreground">{value}</Text>
      )}
      {showChevron && !destructive && (
        <Feather name="chevron-right" size={18} color={mutedFg} />
      )}
    </Pressable>
  );
}
```

Key changes:
- `py-3.5` → `py-4`
- Removed `bg-card` from className (inherited from SettingsGroup)

**Step 2: Commit**

```bash
git add apps/mobile/components/ui/settings-row.tsx
git commit -m "feat(mobile): increase SettingsRow padding and remove bg-card"
```

---

### Task 5: Update `PageHeader` title size

**Files:**
- Modify: `apps/mobile/components/ui/page-header.tsx`

**Step 1: Bump title from text-2xl to text-3xl**

```tsx
import { View, Text } from "react-native";
import type { ReactNode } from "react";

type PageHeaderProps = {
  title: string;
  subtitle?: string;
  rightAction?: ReactNode;
  className?: string;
};

export function PageHeader({
  title,
  subtitle,
  rightAction,
  className = "",
}: PageHeaderProps) {
  return (
    <View className={`px-6 pt-4 pb-2 ${className}`}>
      <View className="flex-row items-center justify-between">
        <Text className="text-3xl font-bold text-foreground">{title}</Text>
        {rightAction}
      </View>
      {subtitle && (
        <Text className="mt-1 text-sm text-muted-foreground">{subtitle}</Text>
      )}
    </View>
  );
}
```

**Step 2: Commit**

```bash
git add apps/mobile/components/ui/page-header.tsx
git commit -m "feat(mobile): bump PageHeader title to text-3xl for more presence"
```

---

### Task 6: Redesign the You tab screen

**Files:**
- Modify: `apps/mobile/app/(app)/(tabs)/you/index.tsx`

**Step 1: Rewrite the You tab using the new grouped pattern**

```tsx
import { View, Text, Pressable } from "react-native";
import { useRouter } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { useAuth } from "@/providers/auth-provider";
import { useThemeColor } from "@/hooks/use-theme-color";
import { supabase } from "@/lib/supabase";
import { ScreenLayout } from "@/components/ui/screen-layout";
import { PageHeader } from "@/components/ui/page-header";
import { Avatar } from "@/components/ui/avatar";
import { SectionHeader } from "@/components/ui/section-header";
import { SettingsRow } from "@/components/ui/settings-row";
import { SettingsGroup } from "@/components/ui/settings-group";

export default function YouScreen() {
  const { user, profile } = useAuth();
  const router = useRouter();
  const mutedFg = useThemeColor("muted-foreground");
  const fullName =
    [profile?.first_name, profile?.last_name].filter(Boolean).join(" ") ||
    "User";

  return (
    <ScreenLayout variant="grouped">
      <PageHeader title="You" />

      {/* Profile Card */}
      <Pressable
        onPress={() => router.push("/(app)/(tabs)/you/edit-profile")}
        className="mx-4 mt-2 flex-row items-center rounded-xl bg-card p-4 active:opacity-80"
      >
        <Avatar
          firstName={profile?.first_name}
          lastName={profile?.last_name}
          imageUrl={profile?.avatar_url}
          size="default"
        />
        <View className="ml-3 flex-1">
          <Text className="text-lg font-semibold text-foreground">
            {fullName}
          </Text>
          <Text className="text-sm text-muted-foreground">{user?.email}</Text>
        </View>
        <Feather name="chevron-right" size={18} color={mutedFg} />
      </Pressable>

      {/* Account Section */}
      <SectionHeader title="Account" />
      <SettingsGroup>
        <SettingsRow
          icon="lock"
          label="Password"
          onPress={() => router.push("/(app)/(tabs)/you/password")}
        />
        <SettingsRow
          icon="mail"
          label="Email"
          value={user?.email}
          onPress={() => router.push("/(app)/(tabs)/you/email")}
        />
        <SettingsRow
          icon="send"
          label="Invites"
          onPress={() => router.push("/(app)/(tabs)/you/invites")}
        />
      </SettingsGroup>

      {/* Preferences Section */}
      <SectionHeader title="Preferences" />
      <SettingsGroup>
        <SettingsRow
          icon="sun"
          label="Appearance"
          onPress={() => router.push("/(app)/(tabs)/you/appearance")}
        />
        <SettingsRow
          icon="bell"
          label="Notifications"
          onPress={() => router.push("/(app)/(tabs)/you/notifications")}
        />
      </SettingsGroup>

      {/* Admin Section (role-gated) */}
      {profile?.role === "admin" && (
        <>
          <SectionHeader title="Admin" />
          <SettingsGroup>
            <SettingsRow
              icon="shield"
              label="Dashboard"
              onPress={() =>
                router.push("/(app)/(tabs)/you/admin-dashboard")
              }
            />
            <SettingsRow
              icon="users"
              label="Users"
              onPress={() => router.push("/(app)/(tabs)/you/admin-users")}
            />
            <SettingsRow
              icon="settings"
              label="Settings"
              onPress={() => router.push("/(app)/(tabs)/you/admin-settings")}
            />
          </SettingsGroup>
        </>
      )}

      {/* Sign Out */}
      <View className="mt-6">
        <SettingsGroup>
          <SettingsRow
            icon="log-out"
            label="Sign Out"
            destructive
            showChevron={false}
            onPress={() => supabase.auth.signOut()}
          />
        </SettingsGroup>
      </View>
    </ScreenLayout>
  );
}
```

Key changes:
- `ScreenLayout variant="grouped"` — muted background
- Profile header → horizontal card with avatar left, name/email right, chevron
- All section rows wrapped in `<SettingsGroup>` — rounded cards with auto-separators
- No more manual `<Separator inset />` — SettingsGroup handles it
- Sign Out in its own grouped card with top margin

**Step 2: Visually verify on device/simulator**

Run: `npm run dev:mobile`
Check: You tab should show muted background with rounded grouped cards. Profile card should be horizontal. All sections should have rounded corners. Dark mode should also work.

**Step 3: Commit**

```bash
git add apps/mobile/app/(app)/(tabs)/you/index.tsx
git commit -m "feat(mobile): redesign You tab with iOS grouped settings pattern"
```

---

### Task 7: Update UI_STANDARDS.md

**Files:**
- Modify: `apps/mobile/UI_STANDARDS.md`

**Step 1: Update the documentation**

Add/modify these sections:

1. **Typography section** — update page title from `text-2xl` to `text-3xl`
2. **Component Library section** — add `SettingsGroup` component documentation
3. **Screen Patterns section** — update "Settings List Screen" pattern to use grouped variant
4. **Layout Primitives section** — document `variant` prop on `ScreenLayout`

Specific changes:

In the **Typography / Heading & Text Scale** table, change page title row:
```
| **Page title** | `text-3xl font-bold text-foreground` | One per screen, top-left |
```

In the **Layout Primitives / ScreenLayout** section, add the grouped variant:
```tsx
<ScreenLayout variant="grouped">  {/* settings screen with muted background */}
```

Add **SettingsGroup** to the Component Library section:
```markdown
### SettingsGroup

Rounded card container for settings rows. Auto-inserts inset separators between children. Filters out null/undefined children for conditional rows.

\`\`\`tsx
<SettingsGroup>
  <SettingsRow icon="lock" label="Password" onPress={...} />
  <SettingsRow icon="mail" label="Email" onPress={...} />
</SettingsGroup>
\`\`\`

Style: `rounded-xl bg-card mx-4 overflow-hidden`. Used with `ScreenLayout variant="grouped"` for the iOS grouped settings aesthetic.
```

Update **Settings List Screen** pattern:
```tsx
<ScreenLayout variant="grouped">
  <PageHeader title="You" />
  {/* Profile card */}
  <Pressable className="mx-4 mt-2 flex-row items-center rounded-xl bg-card p-4 active:opacity-80">
    <Avatar ... size="default" />
    <View className="ml-3 flex-1">
      <Text className="text-lg font-semibold text-foreground">{name}</Text>
      <Text className="text-sm text-muted-foreground">{email}</Text>
    </View>
    <Feather name="chevron-right" size={18} color={mutedFg} />
  </Pressable>

  {/* Settings sections with grouped cards */}
  <SectionHeader title="Account" />
  <SettingsGroup>
    <SettingsRow icon="lock" label="Password" onPress={...} />
    <SettingsRow icon="mail" label="Email" onPress={...} />
  </SettingsGroup>
</ScreenLayout>
```

**Step 2: Commit**

```bash
git add apps/mobile/UI_STANDARDS.md
git commit -m "docs(mobile): update UI standards with iOS grouped settings pattern"
```

---

### Task 8: Update CLAUDE.md references

**Files:**
- Modify: `apps/mobile/CLAUDE.md`

**Step 1: Add SettingsGroup to the UI Components list**

In the **UI Components** section, add:
```
- `settings-group.tsx` — Rounded card wrapper for settings rows, auto-inserts separators (iOS grouped style)
```

**Step 2: Update the Quick Reference — Typography table**

Change page title row from `text-2xl font-bold text-foreground` to `text-3xl font-bold text-foreground`.

**Step 3: Commit**

```bash
git add apps/mobile/CLAUDE.md
git commit -m "docs(mobile): update CLAUDE.md with SettingsGroup and typography changes"
```
