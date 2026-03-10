# Mobile Notifications UI Refresh — Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Redesign the mobile notifications screen to use grouped cards with date sections, color-coded type icons, and subtle unread tinting — matching the You page's iOS grouped settings aesthetic.

**Architecture:** Replace the flat `FlatList` with a `SectionList` grouped by date (Today, Yesterday, Earlier). Each section renders notifications inside a rounded card container on a muted background. Notification rows get type-specific icon colors and unread background tinting.

**Tech Stack:** React Native `SectionList`, NativeWind v4, existing UI primitives (`ScreenLayout`, `PageHeader`, `SectionHeader`, `Separator`, `EmptyState`), `useThemeColor` hook.

---

### Task 1: Add date grouping utility

**Files:**
- Modify: `apps/mobile/app/(app)/(tabs)/notifications.tsx`

**Step 1: Add the grouping function and type color map above the component**

Add these after the existing `timeAgo` function (~line 27):

```tsx
type NotificationSection = {
  title: string;
  data: Notification[];
};

function groupByDate(notifications: Notification[]): NotificationSection[] {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterday = new Date(today.getTime() - 86_400_000);

  const groups: Record<string, Notification[]> = {
    Today: [],
    Yesterday: [],
    Earlier: [],
  };

  for (const n of notifications) {
    const created = new Date(n.created_at);
    if (created >= today) groups.Today.push(n);
    else if (created >= yesterday) groups.Yesterday.push(n);
    else groups.Earlier.push(n);
  }

  return Object.entries(groups)
    .filter(([, items]) => items.length > 0)
    .map(([title, data]) => ({ title, data }));
}

const typeColors: Record<
  NotificationType,
  { bg: string; iconColor: string }
> = {
  security: { bg: "bg-destructive/10", iconColor: "destructive" },
  admin: { bg: "bg-info/10", iconColor: "info" },
  system: { bg: "bg-muted", iconColor: "muted-foreground" },
  social: { bg: "bg-success/10", iconColor: "success" },
};
```

**Step 2: Verify the app still compiles**

Run: `cd apps/mobile && npx expo start` (check for compile errors in terminal)

**Step 3: Commit**

```
feat(mobile): add date grouping utility for notifications
```

---

### Task 2: Redesign NotificationRow component

**Files:**
- Modify: `apps/mobile/app/(app)/(tabs)/notifications.tsx`

**Step 1: Replace the existing `NotificationRow` component (lines 29-68)**

Replace the entire `NotificationRow` function with:

```tsx
function NotificationRow({
  notification,
  onPress,
}: {
  notification: Notification;
  onPress: () => void;
}) {
  const colors = typeColors[notification.type] ?? typeColors.system;
  const iconColor = useThemeColor(colors.iconColor as ThemeColor);
  const iconName = typeIcons[notification.type] ?? "bell";

  return (
    <Pressable
      className={`flex-row items-start gap-3 px-4 py-3 active:opacity-80 ${
        !notification.is_read ? "bg-primary/5" : ""
      }`}
      onPress={onPress}
    >
      <View
        className={`mt-0.5 h-8 w-8 items-center justify-center rounded-full ${colors.bg}`}
      >
        <Feather name={iconName} size={16} color={iconColor} />
      </View>
      <View className="flex-1">
        <View className="flex-row items-start justify-between gap-2">
          <Text
            className={`flex-1 text-sm leading-tight text-foreground ${
              !notification.is_read ? "font-semibold" : ""
            }`}
            numberOfLines={1}
          >
            {notification.title}
          </Text>
          <View className="flex-row items-center gap-1.5">
            {!notification.is_read && (
              <View className="h-2 w-2 rounded-full bg-primary" />
            )}
            <Text className="text-xs text-muted-foreground/70">
              {timeAgo(notification.created_at)}
            </Text>
          </View>
        </View>
        <Text className="mt-0.5 text-xs text-muted-foreground" numberOfLines={2}>
          {notification.body}
        </Text>
      </View>
    </Pressable>
  );
}
```

**Step 2: Add ThemeColor import**

Add to the existing `useThemeColor` import line:

```tsx
import { useThemeColor, type ThemeColor } from "@/hooks/use-theme-color";
```

**Step 3: Verify the app still compiles and notification rows render**

Run the app and check that existing notifications display with the new color-coded icons and unread tinting.

**Step 4: Commit**

```
feat(mobile): redesign notification row with color-coded icons and unread tint
```

---

### Task 3: Switch to SectionList with grouped cards layout

**Files:**
- Modify: `apps/mobile/app/(app)/(tabs)/notifications.tsx`

**Step 1: Add SectionList to imports**

Change the React Native import line to:

```tsx
import { Text, SectionList, Pressable, RefreshControl, View } from "react-native";
```

Remove the existing separate `import { View } from "react-native";` line and the `FlatList` import (it's no longer needed).

**Step 2: Add Separator import**

```tsx
import { Separator } from "@/components/ui/separator";
```

**Step 3: Replace the screen body**

Replace the entire return statement of `NotificationsScreen` (the JSX) with:

```tsx
  const sections = groupByDate(notifications);

  const rightAction =
    unreadCount > 0 ? (
      <Pressable onPress={() => markAllAsRead()} className="active:opacity-80">
        <Text className="text-sm font-medium text-primary">Mark all read</Text>
      </Pressable>
    ) : undefined;

  return (
    <ScreenLayout scroll={false} variant="grouped">
      <PageHeader title="Notifications" rightAction={rightAction} />
      <SectionList
        sections={sections}
        keyExtractor={(item) => item.id}
        renderSectionHeader={({ section: { title } }) => (
          <Text className="px-5 pb-1.5 pt-6 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {title}
          </Text>
        )}
        renderItem={({ item, index, section }) => {
          const isFirst = index === 0;
          const isLast = index === section.data.length - 1;

          return (
            <View
              className={`mx-5 overflow-hidden bg-card ${isFirst ? "rounded-t-xl" : ""} ${isLast ? "rounded-b-xl" : ""}`}
            >
              {index > 0 && <Separator inset />}
              <NotificationRow
                notification={item}
                onPress={() => handlePress(item)}
              />
            </View>
          );
        }}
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
        stickySectionHeadersEnabled={false}
        contentContainerStyle={{ paddingBottom: 32 }}
      />
    </ScreenLayout>
  );
```

**Step 4: Clean up unused imports**

Make sure `FlatList` is removed from imports since it's no longer used.

**Step 5: Verify the full screen renders correctly**

Run the app and verify:
- Muted background shows behind cards
- Notifications are grouped by date with section headers
- Cards have rounded corners (top on first item, bottom on last)
- Inset separators appear between rows within a card
- Pull-to-refresh works
- Empty state still shows when no notifications exist
- "Mark all read" button still functions
- Both light and dark mode look correct

**Step 6: Commit**

```
feat(mobile): switch notifications to SectionList with grouped cards layout
```

---

### Task 4: Final cleanup and verification

**Files:**
- Modify: `apps/mobile/app/(app)/(tabs)/notifications.tsx`

**Step 1: Review the complete file for unused imports and dead code**

Verify all imports are used. Remove any orphaned code from the old implementation.

**Step 2: Verify the final file compiles cleanly**

Run: `cd apps/mobile && npx expo start`

**Step 3: Full manual test**

Test the following scenarios:
- Screen with mix of read and unread notifications
- Screen with notifications spanning multiple days (Today + Earlier)
- Screen with only today's notifications (single section)
- Empty state (no notifications)
- Pull-to-refresh
- Tap to mark as read (row should lose tint and bold)
- "Mark all read" button
- Dark mode appearance

**Step 4: Commit**

```
refactor(mobile): clean up notifications screen after UI refresh
```
