# Mobile UI Design System Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Implement the mobile UI design system — design tokens, shared hook, new components, component upgrades, and screen refactors — so every screen follows a consistent minimal/airy pattern.

**Architecture:** Bottom-up component-first approach. Layer 1: design tokens + useThemeColor hook. Layer 2: new components (Card, Badge, EmptyState, Separator, ScreenLayout, PageHeader). Layer 3: upgrade existing components to use hook. Layer 4: refactor all screens to use new primitives.

**Tech Stack:** Expo 55, NativeWind v4, React Native, TypeScript, Feather icons

**Reference:** `apps/mobile/UI_STANDARDS.md` for the full design spec.

---

### Task 1: Add semantic status color tokens

**Files:**
- Modify: `apps/mobile/global.css`
- Modify: `apps/mobile/tailwind.config.js`

**Step 1: Add success/warning/info CSS variables to global.css**

In `global.css`, add these variables to `:root` (after `--color-ring`):

```css
  --color-success: 22 163 74;
  --color-success-foreground: 255 255 255;
  --color-warning: 217 119 6;
  --color-warning-foreground: 255 255 255;
  --color-info: 37 99 235;
  --color-info-foreground: 255 255 255;
```

And in `.dark`:

```css
  --color-success: 34 197 94;
  --color-success-foreground: 255 255 255;
  --color-warning: 245 158 11;
  --color-warning-foreground: 255 255 255;
  --color-info: 59 130 246;
  --color-info-foreground: 255 255 255;
```

**Step 2: Add color mappings to tailwind.config.js**

In `tailwind.config.js`, inside `theme.extend.colors`, add after the `card` entry:

```js
        success: {
          DEFAULT: "rgb(var(--color-success) / <alpha-value>)",
          foreground: "rgb(var(--color-success-foreground) / <alpha-value>)",
        },
        warning: {
          DEFAULT: "rgb(var(--color-warning) / <alpha-value>)",
          foreground: "rgb(var(--color-warning-foreground) / <alpha-value>)",
        },
        info: {
          DEFAULT: "rgb(var(--color-info) / <alpha-value>)",
          foreground: "rgb(var(--color-info-foreground) / <alpha-value>)",
        },
```

**Step 3: Commit**

```bash
git add apps/mobile/global.css apps/mobile/tailwind.config.js
git commit -m "feat(mobile): add success/warning/info semantic color tokens"
```

---

### Task 2: Create useThemeColor hook

**Files:**
- Create: `apps/mobile/hooks/use-theme-color.ts`

**Step 1: Create the hook**

```ts
import { useColorScheme } from "nativewind";

const lightColors: Record<string, string> = {
  background: "rgb(255, 255, 255)",
  foreground: "rgb(23, 23, 23)",
  card: "rgb(255, 255, 255)",
  "card-foreground": "rgb(23, 23, 23)",
  primary: "rgb(23, 23, 23)",
  "primary-foreground": "rgb(250, 250, 250)",
  secondary: "rgb(245, 245, 245)",
  "secondary-foreground": "rgb(23, 23, 23)",
  muted: "rgb(245, 245, 245)",
  "muted-foreground": "rgb(115, 115, 115)",
  accent: "rgb(245, 245, 245)",
  "accent-foreground": "rgb(23, 23, 23)",
  destructive: "rgb(220, 38, 38)",
  "destructive-foreground": "rgb(255, 255, 255)",
  border: "rgb(229, 229, 229)",
  input: "rgb(229, 229, 229)",
  ring: "rgb(23, 23, 23)",
  success: "rgb(22, 163, 74)",
  "success-foreground": "rgb(255, 255, 255)",
  warning: "rgb(217, 119, 6)",
  "warning-foreground": "rgb(255, 255, 255)",
  info: "rgb(37, 99, 235)",
  "info-foreground": "rgb(255, 255, 255)",
};

const darkColors: Record<string, string> = {
  background: "rgb(23, 23, 23)",
  foreground: "rgb(250, 250, 250)",
  card: "rgb(30, 30, 30)",
  "card-foreground": "rgb(250, 250, 250)",
  primary: "rgb(250, 250, 250)",
  "primary-foreground": "rgb(23, 23, 23)",
  secondary: "rgb(40, 40, 40)",
  "secondary-foreground": "rgb(250, 250, 250)",
  muted: "rgb(40, 40, 40)",
  "muted-foreground": "rgb(163, 163, 163)",
  accent: "rgb(40, 40, 40)",
  "accent-foreground": "rgb(250, 250, 250)",
  destructive: "rgb(220, 38, 38)",
  "destructive-foreground": "rgb(255, 255, 255)",
  border: "rgb(55, 55, 55)",
  input: "rgb(55, 55, 55)",
  ring: "rgb(212, 212, 212)",
  success: "rgb(34, 197, 94)",
  "success-foreground": "rgb(255, 255, 255)",
  warning: "rgb(245, 158, 11)",
  "warning-foreground": "rgb(255, 255, 255)",
  info: "rgb(59, 130, 246)",
  "info-foreground": "rgb(255, 255, 255)",
};

type ThemeColor = keyof typeof lightColors;

export function useThemeColor(color: ThemeColor): string {
  const { colorScheme } = useColorScheme();
  const colors = colorScheme === "dark" ? darkColors : lightColors;
  return colors[color] ?? lightColors[color];
}
```

**Step 2: Commit**

```bash
git add apps/mobile/hooks/use-theme-color.ts
git commit -m "feat(mobile): add useThemeColor hook for runtime color resolution"
```

---

### Task 3: Create new components — Separator, Badge, Card, EmptyState

**Files:**
- Create: `apps/mobile/components/ui/separator.tsx`
- Create: `apps/mobile/components/ui/badge.tsx`
- Create: `apps/mobile/components/ui/card.tsx`
- Create: `apps/mobile/components/ui/empty-state.tsx`

**Step 1: Create Separator**

```tsx
import { View } from "react-native";

type SeparatorProps = {
  inset?: boolean;
  className?: string;
};

export function Separator({ inset = false, className = "" }: SeparatorProps) {
  return (
    <View
      className={`border-t border-border ${inset ? "ml-11" : ""} ${className}`}
    />
  );
}
```

**Step 2: Create Badge**

```tsx
import { View, Text } from "react-native";

type BadgeVariant =
  | "default"
  | "secondary"
  | "destructive"
  | "success"
  | "warning"
  | "outline";

type BadgeProps = {
  variant?: BadgeVariant;
  children: string;
  className?: string;
};

const variantStyles: Record<BadgeVariant, string> = {
  default: "bg-primary",
  secondary: "bg-muted",
  destructive: "bg-destructive",
  success: "bg-success",
  warning: "bg-warning",
  outline: "border border-border bg-transparent",
};

const variantTextStyles: Record<BadgeVariant, string> = {
  default: "text-primary-foreground",
  secondary: "text-muted-foreground",
  destructive: "text-destructive-foreground",
  success: "text-success-foreground",
  warning: "text-warning-foreground",
  outline: "text-foreground",
};

export function Badge({
  variant = "default",
  children,
  className = "",
}: BadgeProps) {
  return (
    <View
      className={`rounded-full px-2.5 py-0.5 ${variantStyles[variant]} ${className}`}
    >
      <Text className={`text-xs font-medium ${variantTextStyles[variant]}`}>
        {children}
      </Text>
    </View>
  );
}
```

**Step 3: Create Card**

```tsx
import { View, Text } from "react-native";
import type { ReactNode } from "react";

type CardProps = {
  children: ReactNode;
  className?: string;
};

export function Card({ children, className = "" }: CardProps) {
  return (
    <View
      className={`rounded-xl border border-border bg-card p-4 ${className}`}
    >
      {children}
    </View>
  );
}

type CardHeaderProps = {
  title: string;
  description?: string;
  className?: string;
};

export function CardHeader({
  title,
  description,
  className = "",
}: CardHeaderProps) {
  return (
    <View className={`pb-3 ${className}`}>
      <Text className="text-base font-medium text-card-foreground">
        {title}
      </Text>
      {description && (
        <Text className="mt-0.5 text-sm text-muted-foreground">
          {description}
        </Text>
      )}
    </View>
  );
}

type CardContentProps = {
  children: ReactNode;
  className?: string;
};

export function CardContent({ children, className = "" }: CardContentProps) {
  return <View className={className}>{children}</View>;
}
```

**Step 4: Create EmptyState**

```tsx
import { View, Text } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useThemeColor } from "@/hooks/use-theme-color";
import { Button } from "@/components/ui/button";

type EmptyStateProps = {
  icon: keyof typeof Feather.glyphMap;
  title: string;
  description?: string;
  action?: {
    label: string;
    onPress: () => void;
  };
  className?: string;
};

export function EmptyState({
  icon,
  title,
  description,
  action,
  className = "",
}: EmptyStateProps) {
  const mutedFg = useThemeColor("muted-foreground");

  return (
    <View className={`items-center justify-center gap-3 py-16 ${className}`}>
      <Feather name={icon} size={48} color={mutedFg} />
      <Text className="text-base font-medium text-foreground">{title}</Text>
      {description && (
        <Text className="text-sm text-muted-foreground text-center px-8">
          {description}
        </Text>
      )}
      {action && (
        <Button variant="outline" size="sm" onPress={action.onPress}>
          {action.label}
        </Button>
      )}
    </View>
  );
}
```

**Step 5: Commit**

```bash
git add apps/mobile/components/ui/separator.tsx apps/mobile/components/ui/badge.tsx apps/mobile/components/ui/card.tsx apps/mobile/components/ui/empty-state.tsx
git commit -m "feat(mobile): add Card, Badge, EmptyState, Separator components"
```

---

### Task 4: Create layout primitives — ScreenLayout, PageHeader

**Files:**
- Create: `apps/mobile/components/ui/screen-layout.tsx`
- Create: `apps/mobile/components/ui/page-header.tsx`

**Step 1: Create ScreenLayout**

```tsx
import { Platform, KeyboardAvoidingView, ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { ReactNode } from "react";

type ScreenLayoutProps = {
  children: ReactNode;
  scroll?: boolean;
  hasForm?: boolean;
  className?: string;
};

export function ScreenLayout({
  children,
  scroll = true,
  hasForm = false,
  className = "",
}: ScreenLayoutProps) {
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
      className={`flex-1 bg-background ${className}`}
      edges={["top"]}
    >
      {wrapped}
    </SafeAreaView>
  );
}
```

**Step 2: Create PageHeader**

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
        <Text className="text-2xl font-bold text-foreground">{title}</Text>
        {rightAction}
      </View>
      {subtitle && (
        <Text className="mt-1 text-sm text-muted-foreground">{subtitle}</Text>
      )}
    </View>
  );
}
```

**Step 3: Commit**

```bash
git add apps/mobile/components/ui/screen-layout.tsx apps/mobile/components/ui/page-header.tsx
git commit -m "feat(mobile): add ScreenLayout and PageHeader layout primitives"
```

---

### Task 5: Upgrade existing components — Button, Input, ScreenHeader, SettingsRow, Switch

**Files:**
- Modify: `apps/mobile/components/ui/button.tsx`
- Modify: `apps/mobile/components/ui/input.tsx`
- Modify: `apps/mobile/components/ui/screen-header.tsx`
- Modify: `apps/mobile/components/ui/settings-row.tsx`
- Modify: `apps/mobile/components/ui/switch.tsx`

**Step 1: Upgrade Button**

Replace entire contents of `apps/mobile/components/ui/button.tsx`:

```tsx
import { Pressable, Text, View, ActivityIndicator } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useThemeColor } from "@/hooks/use-theme-color";
import type { ReactNode } from "react";

type ButtonVariant = "default" | "outline" | "ghost" | "destructive";
type ButtonSize = "default" | "sm" | "lg";

type ButtonProps = {
  onPress?: () => void;
  disabled?: boolean;
  loading?: boolean;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: keyof typeof Feather.glyphMap;
  children: ReactNode;
  className?: string;
};

const variantStyles: Record<ButtonVariant, string> = {
  default: "bg-primary",
  outline: "border border-border bg-transparent",
  ghost: "bg-transparent",
  destructive: "bg-destructive",
};

const variantTextStyles: Record<ButtonVariant, string> = {
  default: "text-primary-foreground",
  outline: "text-foreground",
  ghost: "text-foreground",
  destructive: "text-destructive-foreground",
};

const sizeStyles: Record<ButtonSize, string> = {
  sm: "py-2 px-3",
  default: "py-3 px-4",
  lg: "py-4 px-6",
};

const sizeTextStyles: Record<ButtonSize, string> = {
  sm: "text-sm",
  default: "text-base",
  lg: "text-lg",
};

const iconSizes: Record<ButtonSize, number> = {
  sm: 16,
  default: 18,
  lg: 20,
};

export function Button({
  onPress,
  disabled,
  loading,
  variant = "default",
  size = "default",
  icon,
  children,
  className = "",
}: ButtonProps) {
  const spinnerColor = useThemeColor(
    variant === "default" || variant === "destructive"
      ? "primary-foreground"
      : "foreground"
  );
  const iconColor = useThemeColor(
    variantTextStyles[variant].replace("text-", "") as any
  );

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      className={`flex-row items-center justify-center gap-2 rounded-lg active:opacity-80 ${variantStyles[variant]} ${sizeStyles[size]} ${
        disabled || loading ? "opacity-50" : ""
      } ${className}`}
    >
      {loading ? (
        <ActivityIndicator color={spinnerColor} size="small" />
      ) : (
        <>
          {icon && (
            <Feather name={icon} size={iconSizes[size]} color={iconColor} />
          )}
          {typeof children === "string" ? (
            <Text
              className={`font-semibold ${variantTextStyles[variant]} ${sizeTextStyles[size]}`}
            >
              {children}
            </Text>
          ) : (
            children
          )}
        </>
      )}
    </Pressable>
  );
}
```

**Note on iconColor:** The `variantTextStyles` values are Tailwind class names like `text-primary-foreground`. We strip the `text-` prefix to get the token name for `useThemeColor`. This works because our token names match: `primary-foreground`, `foreground`, `destructive-foreground`.

**Step 2: Upgrade Input**

In `apps/mobile/components/ui/input.tsx`, replace the import line and the component to use `useThemeColor` instead of manual color scheme logic:

Replace the entire file:

```tsx
import { View, Text, TextInput, type TextInputProps } from "react-native";
import { useState } from "react";
import { useThemeColor } from "@/hooks/use-theme-color";

type InputProps = TextInputProps & {
  label?: string;
  error?: string;
};

export function Input({ label, error, className = "", ...props }: InputProps) {
  const [focused, setFocused] = useState(false);
  const placeholderColor = useThemeColor("muted-foreground");

  return (
    <View className="gap-1.5">
      {label && (
        <Text className="text-sm font-medium text-foreground">{label}</Text>
      )}
      <TextInput
        className={`rounded-lg border bg-transparent px-3 py-2.5 text-base text-foreground ${
          error
            ? "border-destructive"
            : focused
              ? "border-ring"
              : "border-input"
        } ${className}`}
        placeholderTextColor={placeholderColor}
        onFocus={(e) => {
          setFocused(true);
          props.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          props.onBlur?.(e);
        }}
        {...props}
      />
      {error && (
        <Text className="text-sm text-destructive">{error}</Text>
      )}
    </View>
  );
}
```

**Step 3: Upgrade ScreenHeader**

Replace `apps/mobile/components/ui/screen-header.tsx` — use `useThemeColor`, remove bottom border:

```tsx
import { View, Text, Pressable } from "react-native";
import { useRouter } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { useThemeColor } from "@/hooks/use-theme-color";

type ScreenHeaderProps = {
  title: string;
};

export function ScreenHeader({ title }: ScreenHeaderProps) {
  const router = useRouter();
  const foreground = useThemeColor("foreground");

  return (
    <View className="flex-row items-center gap-3 px-4 py-3">
      <Pressable onPress={() => router.back()} className="p-1 active:opacity-80">
        <Feather name="arrow-left" size={24} color={foreground} />
      </Pressable>
      <Text className="text-lg font-semibold text-foreground">{title}</Text>
    </View>
  );
}
```

**Step 4: Upgrade SettingsRow**

Replace `apps/mobile/components/ui/settings-row.tsx` — use `useThemeColor`:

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
      className="flex-row items-center bg-card px-4 py-3.5 active:opacity-80"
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
        <Feather name="chevron-right" size={18} color={mutedFg} />
      )}
    </Pressable>
  );
}
```

**Step 5: Upgrade Switch**

Replace `apps/mobile/components/ui/switch.tsx` — use `useThemeColor`:

```tsx
import { Switch as RNSwitch } from "react-native";
import { useThemeColor } from "@/hooks/use-theme-color";

type SwitchProps = {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
};

export function Switch({ checked, onCheckedChange, disabled }: SwitchProps) {
  const trackOff = useThemeColor("border");
  const trackOn = useThemeColor("primary");
  const iosBg = useThemeColor("border");

  return (
    <RNSwitch
      value={checked}
      onValueChange={onCheckedChange}
      disabled={disabled}
      trackColor={{ false: trackOff, true: trackOn }}
      thumbColor="rgb(255, 255, 255)"
      ios_backgroundColor={iosBg}
    />
  );
}
```

**Step 6: Commit**

```bash
git add apps/mobile/components/ui/button.tsx apps/mobile/components/ui/input.tsx apps/mobile/components/ui/screen-header.tsx apps/mobile/components/ui/settings-row.tsx apps/mobile/components/ui/switch.tsx
git commit -m "feat(mobile): upgrade existing components to use useThemeColor hook"
```

---

### Task 6: Refactor tab screens — Home, Notifications, You hub

**Files:**
- Modify: `apps/mobile/app/(app)/(tabs)/index.tsx`
- Modify: `apps/mobile/app/(app)/(tabs)/notifications.tsx`
- Modify: `apps/mobile/app/(app)/(tabs)/you/index.tsx`

**Step 1: Refactor Home screen**

Replace `apps/mobile/app/(app)/(tabs)/index.tsx`:

```tsx
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { useAuth } from "@/providers/auth-provider";
import BottomSheet from "@gorhom/bottom-sheet";
import { OnboardingSheet } from "@/components/onboarding-sheet";
import { supabase } from "@/lib/supabase";
import { ScreenLayout } from "@/components/ui/screen-layout";
import { PageHeader } from "@/components/ui/page-header";

export default function HomeScreen() {
  const { profile } = useAuth();
  const displayName = profile?.first_name || "there";
  const sheetRef = useRef<BottomSheet>(null);
  const [onboardingEnabled, setOnboardingEnabled] = useState(true);

  useEffect(() => {
    supabase
      .from("app_settings")
      .select("value")
      .eq("key", "enable_onboarding")
      .single()
      .then(({ data }) => {
        if (data) {
          setOnboardingEnabled(data.value === true);
        }
      });
  }, []);

  const showOnboarding =
    onboardingEnabled && profile && !profile.onboarding_completed_at;

  return (
    <ScreenLayout>
      <PageHeader title="Home" subtitle={`Welcome, ${displayName}`} />
      <View className="flex-1 px-6 gap-6">
        {/* Content will go here as features are added */}
      </View>
      {showOnboarding && <OnboardingSheet ref={sheetRef} />}
    </ScreenLayout>
  );
}
```

**Step 2: Refactor Notifications screen**

Replace `apps/mobile/app/(app)/(tabs)/notifications.tsx`:

```tsx
import { Text, FlatList, Pressable, RefreshControl } from "react-native";
import { View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useNotificationContext } from "@/providers/notification-provider";
import { useThemeColor } from "@/hooks/use-theme-color";
import { ScreenLayout } from "@/components/ui/screen-layout";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import type { Notification, NotificationType } from "@procraft/shared";

const typeIcons: Record<NotificationType, keyof typeof Feather.glyphMap> = {
  security: "shield",
  admin: "user-check",
  system: "radio",
  social: "users",
};

function timeAgo(dateStr: string): string {
  const seconds = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

function NotificationRow({
  notification,
  onPress,
}: {
  notification: Notification;
  onPress: () => void;
}) {
  const mutedFg = useThemeColor("muted-foreground");
  const iconName = typeIcons[notification.type] ?? "bell";

  return (
    <Pressable
      className="flex-row items-start gap-3 px-6 py-3 active:opacity-80"
      onPress={onPress}
    >
      <View className="mt-0.5 h-8 w-8 items-center justify-center rounded-full bg-muted">
        <Feather name={iconName} size={16} color={mutedFg} />
      </View>
      <View className="flex-1">
        <View className="flex-row items-start justify-between gap-2">
          <Text
            className={`text-sm leading-tight text-foreground ${!notification.is_read ? "font-semibold" : ""}`}
            numberOfLines={1}
          >
            {notification.title}
          </Text>
          {!notification.is_read && (
            <View className="mt-1.5 h-2 w-2 rounded-full bg-primary" />
          )}
        </View>
        <Text className="mt-0.5 text-xs text-muted-foreground" numberOfLines={2}>
          {notification.body}
        </Text>
        <Text className="mt-1 text-xs text-muted-foreground/70">
          {timeAgo(notification.created_at)}
        </Text>
      </View>
    </Pressable>
  );
}

export default function NotificationsScreen() {
  const { notifications, unreadCount, loading, markAsRead, markAllAsRead, refetch } =
    useNotificationContext();

  function handlePress(notification: Notification) {
    markAsRead(notification.id);
  }

  const rightAction = unreadCount > 0 ? (
    <Pressable onPress={() => markAllAsRead()}>
      <Text className="text-sm font-medium text-primary">Mark all read</Text>
    </Pressable>
  ) : undefined;

  return (
    <ScreenLayout scroll={false}>
      <PageHeader title="Notifications" rightAction={rightAction} />
      <FlatList
        data={notifications}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <NotificationRow
            notification={item}
            onPress={() => handlePress(item)}
          />
        )}
        refreshControl={
          <RefreshControl refreshing={loading} onRefresh={refetch} />
        }
        ListEmptyComponent={
          !loading ? (
            <EmptyState
              icon="bell"
              title="You're all caught up"
              description="No notifications right now"
            />
          ) : null
        }
      />
    </ScreenLayout>
  );
}
```

**Step 3: Refactor You hub screen**

Replace `apps/mobile/app/(app)/(tabs)/you/index.tsx`:

```tsx
import { View, Text, Pressable } from "react-native";
import { useRouter } from "expo-router";
import { useAuth } from "@/providers/auth-provider";
import { supabase } from "@/lib/supabase";
import { ScreenLayout } from "@/components/ui/screen-layout";
import { PageHeader } from "@/components/ui/page-header";
import { Avatar } from "@/components/ui/avatar";
import { SectionHeader } from "@/components/ui/section-header";
import { SettingsRow } from "@/components/ui/settings-row";
import { Separator } from "@/components/ui/separator";

export default function YouScreen() {
  const { user, profile } = useAuth();
  const router = useRouter();
  const fullName =
    [profile?.first_name, profile?.last_name].filter(Boolean).join(" ") ||
    "User";

  return (
    <ScreenLayout>
      <PageHeader title="You" />

      {/* Profile Header */}
      <View className="items-center gap-2 px-6 py-6">
        <Avatar
          firstName={profile?.first_name}
          lastName={profile?.last_name}
          imageUrl={profile?.avatar_url}
          size="lg"
        />
        <Text className="text-xl font-semibold text-foreground">
          {fullName}
        </Text>
        <Text className="text-sm text-muted-foreground">{user?.email}</Text>
        <Pressable
          onPress={() => router.push("/(app)/(tabs)/you/edit-profile")}
          className="active:opacity-80"
        >
          <Text className="text-sm font-medium text-primary">
            Edit Profile
          </Text>
        </Pressable>
      </View>

      {/* Account Section */}
      <SectionHeader title="Account" />
      <View className="border-y border-border">
        <SettingsRow
          icon="lock"
          label="Password"
          onPress={() => router.push("/(app)/(tabs)/you/password")}
        />
        <Separator inset />
        <SettingsRow
          icon="mail"
          label="Email"
          value={user?.email}
          onPress={() => router.push("/(app)/(tabs)/you/email")}
        />
        <Separator inset />
        <SettingsRow
          icon="send"
          label="Invites"
          onPress={() => router.push("/(app)/(tabs)/you/invites")}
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
        <Separator inset />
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
            <Separator inset />
            <SettingsRow
              icon="users"
              label="Users"
              onPress={() => router.push("/(app)/(tabs)/you/admin-users")}
            />
            <Separator inset />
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
    </ScreenLayout>
  );
}
```

**Step 4: Commit**

```bash
git add apps/mobile/app/(app)/(tabs)/index.tsx apps/mobile/app/(app)/(tabs)/notifications.tsx apps/mobile/app/(app)/(tabs)/you/index.tsx
git commit -m "feat(mobile): refactor tab screens to use ScreenLayout and PageHeader"
```

---

### Task 7: Refactor detail/form screens — Edit Profile, Password, Email, Appearance, Notification Preferences

**Files:**
- Modify: `apps/mobile/app/(app)/(tabs)/you/edit-profile.tsx`
- Modify: `apps/mobile/app/(app)/(tabs)/you/password.tsx`
- Modify: `apps/mobile/app/(app)/(tabs)/you/email.tsx`
- Modify: `apps/mobile/app/(app)/(tabs)/you/appearance.tsx`
- Modify: `apps/mobile/app/(app)/(tabs)/you/notifications.tsx`

**Step 1: Refactor Edit Profile**

Replace `apps/mobile/app/(app)/(tabs)/you/edit-profile.tsx`:

```tsx
import { useState } from "react";
import { View, Alert } from "react-native";
import { useRouter } from "expo-router";
import { ScreenLayout } from "@/components/ui/screen-layout";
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
    <ScreenLayout hasForm>
      <ScreenHeader title="Edit Profile" />
      <View className="px-6 py-6">
        <View className="items-center mb-6">
          <Avatar
            firstName={firstName || profile?.first_name}
            lastName={lastName || profile?.last_name}
            imageUrl={profile?.avatar_url}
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

        <Button
          className="mt-6"
          onPress={handleSave}
          loading={saving}
          disabled={!isDirty}
        >
          Save changes
        </Button>
      </View>
    </ScreenLayout>
  );
}
```

**Step 2: Refactor Password**

Replace `apps/mobile/app/(app)/(tabs)/you/password.tsx`:

```tsx
import { useState } from "react";
import { View, Alert } from "react-native";
import { useRouter } from "expo-router";
import { ScreenLayout } from "@/components/ui/screen-layout";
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
    <ScreenLayout hasForm>
      <ScreenHeader title="Password" />
      <View className="px-6 py-6 gap-4">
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
        <Button
          className="mt-6"
          onPress={handleUpdate}
          loading={saving}
          disabled={!isValid}
        >
          Update password
        </Button>
      </View>
    </ScreenLayout>
  );
}
```

**Step 3: Refactor Email**

Replace `apps/mobile/app/(app)/(tabs)/you/email.tsx`:

```tsx
import { View, Text } from "react-native";
import { ScreenLayout } from "@/components/ui/screen-layout";
import { ScreenHeader } from "@/components/ui/screen-header";
import { EmptyState } from "@/components/ui/empty-state";

export default function EmailScreen() {
  return (
    <ScreenLayout>
      <ScreenHeader title="Email" />
      <EmptyState
        icon="mail"
        title="Coming soon"
        description="Email settings will be available in a future update"
      />
    </ScreenLayout>
  );
}
```

**Step 4: Refactor Appearance**

Replace `apps/mobile/app/(app)/(tabs)/you/appearance.tsx`:

```tsx
import { View, Text, Pressable } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useColorScheme } from "nativewind";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { ScreenLayout } from "@/components/ui/screen-layout";
import { ScreenHeader } from "@/components/ui/screen-header";
import { useThemeColor } from "@/hooks/use-theme-color";
import { useState, useEffect } from "react";

type ThemeOption = "light" | "dark" | "system";

const options: { value: ThemeOption; label: string; description: string; icon: keyof typeof Feather.glyphMap }[] = [
  { value: "light", label: "Light", description: "Always use light theme", icon: "sun" },
  { value: "dark", label: "Dark", description: "Always use dark theme", icon: "moon" },
  { value: "system", label: "System", description: "Match your device settings", icon: "smartphone" },
];

export default function AppearanceScreen() {
  const { setColorScheme } = useColorScheme();
  const [selected, setSelected] = useState<ThemeOption>("system");
  const foreground = useThemeColor("foreground");

  useEffect(() => {
    AsyncStorage.getItem("theme").then((stored) => {
      if (stored === "light" || stored === "dark" || stored === "system") {
        setSelected(stored);
      }
    });
  }, []);

  function handleSelect(value: ThemeOption) {
    setSelected(value);
    if (value === "light" || value === "dark") {
      setColorScheme(value);
    } else {
      const { Appearance } = require("react-native");
      setColorScheme(Appearance.getColorScheme() ?? "light");
    }
    AsyncStorage.setItem("theme", value);
  }

  return (
    <ScreenLayout>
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
              className={`flex-row items-center gap-4 rounded-lg border-2 p-4 active:opacity-80 ${
                isActive ? "border-primary bg-secondary" : "border-border"
              }`}
            >
              <Feather name={option.icon} size={22} color={foreground} />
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
    </ScreenLayout>
  );
}
```

**Step 5: Refactor Notification Preferences**

Replace `apps/mobile/app/(app)/(tabs)/you/notifications.tsx`:

```tsx
import { useState, useEffect } from "react";
import { View, Text, Alert, ActivityIndicator } from "react-native";
import { ScreenLayout } from "@/components/ui/screen-layout";
import { ScreenHeader } from "@/components/ui/screen-header";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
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
    <ScreenLayout>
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
          {notificationOptions.map((option, index) => (
            <View key={option.key}>
              {index > 0 && <Separator />}
              <View className="flex-row items-center justify-between py-4">
                <View className="flex-1 mr-4">
                  <Text className="text-base font-medium text-foreground">
                    {option.label}
                  </Text>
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
            </View>
          ))}
        </View>
      )}
    </ScreenLayout>
  );
}
```

**Step 6: Commit**

```bash
git add apps/mobile/app/(app)/(tabs)/you/edit-profile.tsx apps/mobile/app/(app)/(tabs)/you/password.tsx apps/mobile/app/(app)/(tabs)/you/email.tsx apps/mobile/app/(app)/(tabs)/you/appearance.tsx apps/mobile/app/(app)/(tabs)/you/notifications.tsx
git commit -m "feat(mobile): refactor detail/form screens to use ScreenLayout primitives"
```

---

### Task 8: Refactor Invites screen — use Card, Badge, EmptyState, Separator

**Files:**
- Modify: `apps/mobile/app/(app)/(tabs)/you/invites.tsx`

**Step 1: Refactor Invites**

Replace `apps/mobile/app/(app)/(tabs)/you/invites.tsx`:

```tsx
import { useState, useEffect, useCallback } from "react";
import { View, Text, Alert, Pressable, ActivityIndicator } from "react-native";
import { ScreenLayout } from "@/components/ui/screen-layout";
import { ScreenHeader } from "@/components/ui/screen-header";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Separator } from "@/components/ui/separator";
import { SectionHeader } from "@/components/ui/section-header";
import { useAuth } from "@/providers/auth-provider";
import { supabase } from "@/lib/supabase";

type Invite = {
  id: string;
  email: string;
  status: "pending" | "accepted" | "expired" | "revoked";
  created_at: string;
};

type InviteStats = {
  used: number;
  limit: number;
  remaining: number;
  period_days: number;
  accepted_total: number;
};

const STATUS_VARIANTS: Record<Invite["status"], "warning" | "success" | "secondary" | "destructive"> = {
  pending: "warning",
  accepted: "success",
  expired: "secondary",
  revoked: "destructive",
};

function formatDate(dateStr: string): string {
  const date = new Date(dateStr);
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export default function InvitesScreen() {
  const { user } = useAuth();
  const [email, setEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [stats, setStats] = useState<InviteStats | null>(null);

  const fetchData = useCallback(async () => {
    if (!user) return;

    const [invitesResult, statsResult] = await Promise.all([
      supabase
        .from("invites")
        .select("*")
        .eq("invited_by", user.id)
        .order("created_at", { ascending: false }),
      supabase.rpc("get_invite_stats"),
    ]);

    if (invitesResult.data) {
      setInvites(invitesResult.data as Invite[]);
    }
    if (statsResult.data) {
      setStats(statsResult.data as InviteStats);
    }

    setLoading(false);
  }, [user]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  async function handleSend() {
    if (!email.trim()) return;
    setSending(true);

    const { data, error } = await supabase.rpc("create_invite", {
      p_email: email.trim().toLowerCase(),
    });

    if (error) {
      Alert.alert("Error", error.message);
      setSending(false);
      return;
    }

    const result = data as {
      error?: string;
      id?: string;
      token?: string;
      email?: string;
      expires_at?: string;
    };
    if (result.error) {
      Alert.alert("Error", result.error);
      setSending(false);
      return;
    }

    setSending(false);
    Alert.alert("Invite Sent", `An invite has been sent to ${email.trim()}.`);
    setEmail("");
    fetchData();
  }

  function handleRevoke(invite: Invite) {
    Alert.alert(
      "Revoke Invite",
      `Revoke the invite sent to ${invite.email}?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Revoke",
          style: "destructive",
          onPress: async () => {
            const { error } = await supabase
              .from("invites")
              .update({ status: "revoked" })
              .eq("id", invite.id)
              .eq("status", "pending");

            if (error) {
              Alert.alert("Error", error.message);
              return;
            }

            fetchData();
          },
        },
      ]
    );
  }

  if (loading) {
    return (
      <ScreenLayout>
        <ScreenHeader title="Invites" />
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" />
        </View>
      </ScreenLayout>
    );
  }

  return (
    <ScreenLayout hasForm>
      <ScreenHeader title="Invites" />
      <View className="px-6 py-6 gap-6">
        {/* Send Invite Form */}
        <View className="gap-4">
          <Input
            label="Email address"
            placeholder="friend@example.com"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            textContentType="emailAddress"
          />
          <Button icon="send" onPress={handleSend} loading={sending} disabled={!email.trim()}>
            Send Invite
          </Button>
        </View>

        {/* Stats */}
        {stats && (
          <Card>
            <CardContent className="gap-2">
              <Text className="text-sm text-muted-foreground">
                {stats.remaining} of {stats.limit} invites remaining
              </Text>
              <Text className="text-sm text-muted-foreground">
                {stats.accepted_total}{" "}
                {stats.accepted_total === 1 ? "person" : "people"} joined from
                your invites
              </Text>
            </CardContent>
          </Card>
        )}

        {/* Sent Invites */}
        {invites.length > 0 && (
          <View>
            <SectionHeader title="Sent Invites" />
            <Card className="p-0 overflow-hidden">
              <CardContent>
                {invites.map((invite, index) => (
                  <Pressable
                    key={invite.id}
                    onLongPress={
                      invite.status === "pending"
                        ? () => handleRevoke(invite)
                        : undefined
                    }
                    className={`px-4 py-3 active:opacity-80 ${
                      index > 0 ? "border-t border-border" : ""
                    }`}
                  >
                    <View className="flex-row items-center justify-between">
                      <View className="flex-1 mr-3">
                        <Text
                          className="text-sm font-medium text-foreground"
                          numberOfLines={1}
                        >
                          {invite.email}
                        </Text>
                        <Text className="text-xs text-muted-foreground mt-0.5">
                          {formatDate(invite.created_at)}
                        </Text>
                      </View>
                      <View className="flex-row items-center gap-2">
                        <Badge variant={STATUS_VARIANTS[invite.status]}>
                          {invite.status}
                        </Badge>
                        {invite.status === "pending" && (
                          <Pressable
                            onPress={() => handleRevoke(invite)}
                            hitSlop={8}
                            className="active:opacity-80"
                          >
                            <Text className="text-xs text-destructive font-medium">
                              Revoke
                            </Text>
                          </Pressable>
                        )}
                      </View>
                    </View>
                  </Pressable>
                ))}
              </CardContent>
            </Card>
          </View>
        )}

        {invites.length === 0 && (
          <EmptyState
            icon="send"
            title="No invites sent yet"
            description="Invite friends to join the app"
          />
        )}
      </View>
    </ScreenLayout>
  );
}
```

**Step 2: Commit**

```bash
git add apps/mobile/app/(app)/(tabs)/you/invites.tsx
git commit -m "feat(mobile): refactor invites screen with Card, Badge, EmptyState"
```

---

### Task 9: Refactor admin screens — Dashboard, Users, Settings

**Files:**
- Modify: `apps/mobile/app/(app)/(tabs)/you/admin-dashboard.tsx`
- Modify: `apps/mobile/app/(app)/(tabs)/you/admin-users.tsx`
- Modify: `apps/mobile/app/(app)/(tabs)/you/admin-settings.tsx`

**Step 1: Refactor Admin Dashboard**

Replace `apps/mobile/app/(app)/(tabs)/you/admin-dashboard.tsx`:

```tsx
import { useState, useEffect } from "react";
import { View, Text, ActivityIndicator } from "react-native";
import { Feather } from "@expo/vector-icons";
import { ScreenLayout } from "@/components/ui/screen-layout";
import { ScreenHeader } from "@/components/ui/screen-header";
import { SectionHeader } from "@/components/ui/section-header";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useThemeColor } from "@/hooks/use-theme-color";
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
  const mutedFg = useThemeColor("muted-foreground");
  return (
    <Card className="flex-1 min-w-[48%] m-1">
      <CardContent>
        <Feather name={icon} size={18} color={mutedFg} />
        <Text className="text-2xl font-bold text-foreground mt-2">{value}</Text>
        <Text className="text-sm text-muted-foreground">{label}</Text>
      </CardContent>
    </Card>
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
    <ScreenLayout>
      <ScreenHeader title="Admin Dashboard" />
      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" />
        </View>
      ) : (
        <>
          <SectionHeader title="Users" />
          <View className="flex-row flex-wrap px-3">
            <StatCard label="Total Users" value={stats?.totalUsers ?? 0} icon="users" />
            <StatCard label="New (7 days)" value={stats?.new7d ?? 0} icon="trending-up" />
            <StatCard label="New (30 days)" value={stats?.new30d ?? 0} icon="trending-up" />
            <StatCard label="New (90 days)" value={stats?.new90d ?? 0} icon="trending-up" />
          </View>

          <SectionHeader title="App Status" />
          <View className="border-y border-border">
            {[
              { key: "maintenance_mode", label: "Maintenance Mode", fallback: false },
              { key: "allow_signups", label: "Signups", fallback: true },
              { key: "require_email_verification", label: "Email Verification", fallback: true },
              { key: "enable_notifications", label: "Notifications", fallback: true },
            ].map((item, index) => {
              const enabled = appStatus?.[item.key] ?? item.fallback;
              return (
                <View
                  key={item.key}
                  className={`flex-row items-center justify-between px-4 py-3.5 bg-card ${
                    index > 0 ? "border-t border-border" : ""
                  }`}
                >
                  <Text className="text-base font-medium text-foreground">{item.label}</Text>
                  <Badge variant={enabled ? "default" : "secondary"}>
                    {enabled ? "On" : "Off"}
                  </Badge>
                </View>
              );
            })}
          </View>
        </>
      )}
    </ScreenLayout>
  );
}
```

**Step 2: Refactor Admin Users**

Replace `apps/mobile/app/(app)/(tabs)/you/admin-users.tsx`:

```tsx
import { useState, useEffect, useRef, useCallback } from "react";
import {
  View,
  Text,
  ActivityIndicator,
  FlatList,
  Pressable,
  TextInput,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import BottomSheet from "@gorhom/bottom-sheet";
import { ScreenLayout } from "@/components/ui/screen-layout";
import { ScreenHeader } from "@/components/ui/screen-header";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { UserDetailSheet } from "@/components/user-detail-sheet";
import { useThemeColor } from "@/hooks/use-theme-color";
import { useAuth } from "@/providers/auth-provider";
import { supabase, resolveLocalUrl } from "@/lib/supabase";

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
  const mutedFg = useThemeColor("muted-foreground");
  const placeholderColor = useThemeColor("muted-foreground");
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const searchTimeout = useRef<ReturnType<typeof setTimeout>>(undefined);
  const bottomSheetRef = useRef<BottomSheet>(null);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);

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

  function handleUserPress(targetUser: AdminUser) {
    setSelectedUserId(targetUser.id);
    bottomSheetRef.current?.snapToIndex(0);
  }

  function renderUser({ item }: { item: AdminUser }) {
    const isSelf = item.id === user?.id;
    return (
      <Pressable
        onPress={() => handleUserPress(item)}
        className="flex-row items-center px-4 py-3 bg-card border-b border-border active:opacity-80"
      >
        <Avatar firstName={item.first_name} lastName={item.last_name} imageUrl={item.avatar_url ? resolveLocalUrl(item.avatar_url) : null} size="sm" />
        <View className="flex-1 ml-3">
          <Text className="text-sm font-medium text-foreground">
            {[item.first_name, item.last_name].filter(Boolean).join(" ") || "No name"}
            {isSelf && " (you)"}
          </Text>
          <Text className="text-xs text-muted-foreground">{item.email}</Text>
        </View>
        <View className="items-end gap-1">
          <Badge variant={item.role === "admin" ? "default" : "secondary"}>
            {item.role}
          </Badge>
          {item.status === "suspended" && (
            <Badge variant="destructive">suspended</Badge>
          )}
        </View>
      </Pressable>
    );
  }

  return (
    <ScreenLayout scroll={false}>
      <ScreenHeader title="Users" />
      <View className="px-4 py-2">
        <View className="flex-row items-center rounded-lg border border-input bg-transparent px-3 py-2.5">
          <Feather name="search" size={18} color={mutedFg} />
          <TextInput
            className="flex-1 ml-2 text-base text-foreground"
            placeholder="Search users..."
            placeholderTextColor={placeholderColor}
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
            <EmptyState icon="users" title="No users found" />
          }
        />
      )}
      <UserDetailSheet
        ref={bottomSheetRef}
        userId={selectedUserId}
        currentUserId={user?.id || ""}
        onChanged={() => fetchUsers(search)}
      />
    </ScreenLayout>
  );
}
```

**Step 3: Refactor Admin Settings**

Replace `apps/mobile/app/(app)/(tabs)/you/admin-settings.tsx`:

```tsx
import { useState, useEffect } from "react";
import {
  View,
  Text,
  Alert,
  ActivityIndicator,
  Pressable,
} from "react-native";
import { ScreenLayout } from "@/components/ui/screen-layout";
import { ScreenHeader } from "@/components/ui/screen-header";
import { SectionHeader } from "@/components/ui/section-header";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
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
      <ScreenLayout>
        <ScreenHeader title="Admin Settings" />
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" />
        </View>
      </ScreenLayout>
    );
  }

  return (
    <ScreenLayout hasForm>
      <ScreenHeader title="Admin Settings" />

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
                className={`flex-1 py-2.5 items-center active:opacity-80 ${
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
        {featureOptions.map((option, index) => (
          <View key={option.key}>
            {index > 0 && <Separator />}
            <View className="flex-row items-center justify-between py-4">
              <View className="flex-1 mr-4">
                <Text className="text-base font-medium text-foreground">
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
          </View>
        ))}
      </View>
    </ScreenLayout>
  );
}
```

**Step 4: Commit**

```bash
git add apps/mobile/app/(app)/(tabs)/you/admin-dashboard.tsx apps/mobile/app/(app)/(tabs)/you/admin-users.tsx apps/mobile/app/(app)/(tabs)/you/admin-settings.tsx
git commit -m "feat(mobile): refactor admin screens with new UI components"
```

---

### Task 10: Update user-detail-parts.tsx to use Badge and useThemeColor

**Files:**
- Modify: `apps/mobile/components/user-detail-parts.tsx`

**Step 1: Update imports and refactor badge/color usage**

Replace `apps/mobile/components/user-detail-parts.tsx`:

```tsx
import { useCallback, useState } from "react";
import { View, Text, Pressable } from "react-native";
import * as Clipboard from "expo-clipboard";
import { Feather } from "@expo/vector-icons";
import { Badge } from "@/components/ui/badge";
import { useThemeColor } from "@/hooks/use-theme-color";
import type { UserActivity } from "@/components/user-detail-types";
import { relativeTime, getCategoryIcon } from "@/components/user-detail-types";

// ---------------------------------------------------------------------------
// Badges
// ---------------------------------------------------------------------------

export function RoleBadge({ role }: { role: string }) {
  return (
    <Badge variant={role === "admin" ? "default" : "secondary"}>
      {role}
    </Badge>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const variant =
    status === "suspended"
      ? "destructive"
      : status === "inactive"
        ? "warning"
        : "success";
  return <Badge variant={variant}>{status}</Badge>;
}

// ---------------------------------------------------------------------------
// Info row (with optional copy)
// ---------------------------------------------------------------------------

export function InfoRow({
  label,
  value,
  copyable,
}: {
  label: string;
  value: string;
  copyable?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const mutedFg = useThemeColor("muted-foreground");
  const successColor = useThemeColor("success");

  const handleCopy = useCallback(async () => {
    await Clipboard.setStringAsync(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }, [value]);

  return (
    <View className="flex-row items-center justify-between py-2">
      <Text className="text-sm text-muted-foreground">{label}</Text>
      <View className="flex-row items-center gap-1.5">
        <Text
          className="text-sm text-foreground"
          numberOfLines={1}
          style={{ maxWidth: 200 }}
        >
          {value}
        </Text>
        {copyable && (
          <Pressable onPress={handleCopy} hitSlop={8}>
            <Feather
              name={copied ? "check" : "copy"}
              size={14}
              color={copied ? successColor : mutedFg}
            />
          </Pressable>
        )}
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Activity item
// ---------------------------------------------------------------------------

export function ActivityItem({ item }: { item: UserActivity }) {
  const mutedFg = useThemeColor("muted-foreground");

  return (
    <View className="flex-row items-start gap-3 py-2">
      <Feather
        name={getCategoryIcon(item.category)}
        size={16}
        color={mutedFg}
        style={{ marginTop: 2 }}
      />
      <View className="flex-1">
        <Text className="text-sm text-foreground" numberOfLines={2}>
          {item.description || item.action}
        </Text>
        <View className="flex-row items-center gap-2 mt-0.5">
          <Text className="text-xs text-muted-foreground">
            {relativeTime(item.created_at)}
          </Text>
          {item.actor_name && (
            <Text className="text-xs text-muted-foreground">
              by {item.actor_name}
            </Text>
          )}
          {item.ip_address && (
            <Text className="text-xs text-muted-foreground">
              {item.ip_address}
            </Text>
          )}
        </View>
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Action button
// ---------------------------------------------------------------------------

export function ActionButton({
  icon,
  label,
  onPress,
  disabled,
  destructive,
}: {
  icon: React.ComponentProps<typeof Feather>["name"];
  label: string;
  onPress: () => void;
  disabled?: boolean;
  destructive?: boolean;
}) {
  const foreground = useThemeColor("foreground");
  const destructiveColor = useThemeColor("destructive");

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      className="flex-row items-center p-3 rounded-lg bg-card border border-border active:opacity-80"
      style={disabled ? { opacity: 0.4 } : undefined}
    >
      <Feather
        name={icon}
        size={18}
        color={destructive ? destructiveColor : foreground}
      />
      <Text
        className={`ml-3 text-base ${destructive ? "text-destructive" : "text-foreground"}`}
      >
        {label}
      </Text>
    </Pressable>
  );
}
```

**Note:** The `isDark` prop is removed from `InfoRow`, `ActivityItem`, and `ActionButton` — they now use `useThemeColor` internally. Callers in `user-detail-sheet.tsx` will need the `isDark` prop removed from their call sites.

**Step 2: Update user-detail-sheet.tsx call sites**

In `apps/mobile/components/user-detail-sheet.tsx`, find all instances where `isDark` is passed to `InfoRow`, `ActivityItem`, or `ActionButton` and remove the `isDark` prop. Also remove the `isDark` local variable if it's no longer used elsewhere in the file.

**Step 3: Commit**

```bash
git add apps/mobile/components/user-detail-parts.tsx apps/mobile/components/user-detail-sheet.tsx
git commit -m "feat(mobile): refactor user-detail components to use Badge and useThemeColor"
```

---

### Task 11: Update tab bar to use useThemeColor

**Files:**
- Modify: `apps/mobile/app/(app)/(tabs)/_layout.tsx`

**Step 1: Refactor tabs layout**

Replace `apps/mobile/app/(app)/(tabs)/_layout.tsx`:

```tsx
import { Tabs } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { useThemeColor } from "@/hooks/use-theme-color";
import { NotificationProvider, useNotificationBadge } from "@/providers/notification-provider";

function TabsContent() {
  const activeColor = useThemeColor("foreground");
  const inactiveColor = useThemeColor("muted-foreground");
  const tabBg = useThemeColor("background");
  const tabBorder = useThemeColor("border");
  const { unreadCount } = useNotificationBadge();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: activeColor,
        tabBarInactiveTintColor: inactiveColor,
        tabBarStyle: {
          backgroundColor: tabBg,
          borderTopColor: tabBorder,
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
        name="notifications"
        options={{
          title: "Notifications",
          tabBarIcon: ({ color, size }) => (
            <Feather name="bell" size={size} color={color} />
          ),
          tabBarBadge: unreadCount > 0 ? unreadCount : undefined,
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

export default function TabsLayout() {
  return (
    <NotificationProvider>
      <TabsContent />
    </NotificationProvider>
  );
}
```

**Step 2: Commit**

```bash
git add apps/mobile/app/(app)/(tabs)/_layout.tsx
git commit -m "feat(mobile): refactor tab bar to use useThemeColor hook"
```

---

### Task 12: Verify and test

**Step 1: Start the mobile dev server**

Run: `npm run dev:mobile` from repo root.

**Step 2: Manual verification checklist**

Test in both light and dark mode:
- [ ] Home tab renders with PageHeader, no hardcoded colors
- [ ] Notifications tab renders with EmptyState when empty, notifications look correct when populated
- [ ] You tab renders with Avatar, settings rows, Separator components
- [ ] Edit Profile screen uses ScreenLayout with keyboard avoidance
- [ ] Password screen uses ScreenLayout with keyboard avoidance
- [ ] Email screen shows EmptyState "Coming soon"
- [ ] Appearance screen uses useThemeColor for icon colors
- [ ] Notification preferences screen uses Separator between items
- [ ] Invites screen uses Card for stats, Badge for status, EmptyState when empty
- [ ] Admin Dashboard uses Card for stats, Badge for status
- [ ] Admin Users uses Badge for role/status, EmptyState when no results
- [ ] Admin Settings uses Separator between feature toggles
- [ ] Tab bar colors match theme in both light and dark mode
- [ ] All pressable elements show `active:opacity-80` feedback
- [ ] No hardcoded RGB color strings visible in any component

**Step 3: Commit all docs**

```bash
git add apps/mobile/UI_STANDARDS.md apps/mobile/CLAUDE.md apps/web/CLAUDE.md CLAUDE.md docs/plans/2026-02-27-mobile-ui-design.md docs/plans/2026-02-27-mobile-ui-implementation.md
git commit -m "docs: add mobile UI design system standards and implementation plan"
```
