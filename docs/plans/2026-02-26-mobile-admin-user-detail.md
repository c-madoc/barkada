# Mobile Admin User Detail Bottom Sheet — Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add a bottom sheet to the mobile admin users page that shows full user detail, activity log, and admin actions when tapping a user row.

**Architecture:** `@gorhom/bottom-sheet` with `BottomSheetScrollView` for scrollable content. The sheet component lives in `apps/mobile/components/user-detail-sheet.tsx` and is rendered inside `admin-users.tsx`. Data is fetched via the existing `admin_get_user_detail` and `admin_get_user_activity` Supabase RPC functions. Admin actions (role change, suspend, unsuspend, edit profile, reset password, delete) use direct Supabase client calls with `Alert.alert()` confirmations.

**Tech Stack:** React Native, Expo 55, @gorhom/bottom-sheet, NativeWind v4, Supabase RPC, Feather icons

---

### Task 1: Install dependencies

**Files:**
- Modify: `apps/mobile/package.json`

**Step 1: Install @gorhom/bottom-sheet and peer deps**

Run from repo root:
```bash
npm install @gorhom/bottom-sheet react-native-gesture-handler -w apps/mobile
```

`react-native-reanimated` is already installed (`^4.2.1` in `apps/mobile/package.json`).

**Step 2: Verify installation**

Run:
```bash
cd apps/mobile && npx expo doctor
```

Verify no version mismatch warnings for the new packages.

**Step 3: Add GestureHandlerRootView wrapper**

`@gorhom/bottom-sheet` requires `GestureHandlerRootView` wrapping the app. Check if `app/_layout.tsx` already has it. If not, wrap the root layout.

**File:** `apps/mobile/app/_layout.tsx`

Find the outermost wrapper and wrap it with:
```tsx
import { GestureHandlerRootView } from "react-native-gesture-handler";

// In the return, wrap everything:
<GestureHandlerRootView style={{ flex: 1 }}>
  {/* existing layout content */}
</GestureHandlerRootView>
```

**Step 4: Commit**

```bash
git add apps/mobile/package.json package-lock.json apps/mobile/app/_layout.tsx
git commit -m "feat(mobile): install @gorhom/bottom-sheet and react-native-gesture-handler"
```

---

### Task 2: Create user detail types

**Files:**
- Modify: `apps/mobile/app/(app)/(tabs)/you/admin-users.tsx` (extend the existing `AdminUser` type inline, OR create a local types section)

The existing `AdminUser` type in `admin-users.tsx` is:
```typescript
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
```

**Step 1: Add types for detail and activity at top of admin-users.tsx (lines 19-28)**

Add these types after the existing `AdminUser` type:

```typescript
type AdminUserDetail = {
  id: string;
  first_name: string | null;
  last_name: string | null;
  email: string;
  avatar_url: string | null;
  role: string;
  status: string;
  suspended_reason: string | null;
  last_seen: string | null;
  created_at: string;
  updated_at: string;
  email_confirmed_at: string | null;
  last_sign_in_at: string | null;
  raw_app_meta_data: Record<string, unknown> | null;
  raw_user_meta_data: Record<string, unknown> | null;
};

type UserActivity = {
  id: string;
  created_at: string;
  category: string;
  action: string;
  description: string | null;
  target_type: string | null;
  metadata: Record<string, unknown>;
  ip_address: string | null;
  actor_id: string | null;
  actor_name: string | null;
};
```

**Step 2: Commit**

```bash
git add apps/mobile/app/\(app\)/\(tabs\)/you/admin-users.tsx
git commit -m "feat(mobile): add AdminUserDetail and UserActivity types"
```

---

### Task 3: Create the user detail bottom sheet component

**Files:**
- Create: `apps/mobile/components/user-detail-sheet.tsx`

This is the main component. It receives a `ref` to control the bottom sheet, the selected user ID, the current user ID, a Supabase client reference, and callbacks for when data changes.

**Step 1: Create the component file**

Create `apps/mobile/components/user-detail-sheet.tsx` with the full implementation:

```tsx
import { forwardRef, useCallback, useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  Alert,
  ActivityIndicator,
  Pressable,
  TextInput,
} from "react-native";
import * as Clipboard from "expo-clipboard";
import { Feather } from "@expo/vector-icons";
import { useColorScheme } from "nativewind";
import BottomSheet, { BottomSheetScrollView } from "@gorhom/bottom-sheet";
import { Avatar } from "@/components/ui/avatar";
import { supabase, resolveLocalUrl } from "@/lib/supabase";

type AdminUserDetail = {
  id: string;
  first_name: string | null;
  last_name: string | null;
  email: string;
  avatar_url: string | null;
  role: string;
  status: string;
  suspended_reason: string | null;
  last_seen: string | null;
  created_at: string;
  updated_at: string;
  email_confirmed_at: string | null;
  last_sign_in_at: string | null;
  raw_app_meta_data: Record<string, unknown> | null;
  raw_user_meta_data: Record<string, unknown> | null;
};

type UserActivity = {
  id: string;
  created_at: string;
  category: string;
  action: string;
  description: string | null;
  target_type: string | null;
  metadata: Record<string, unknown>;
  ip_address: string | null;
  actor_id: string | null;
  actor_name: string | null;
};

interface UserDetailSheetProps {
  userId: string | null;
  currentUserId: string;
  onChanged: () => void;
}

function relativeTime(dateStr: string | null): string {
  if (!dateStr) return "Never";
  const diff = Date.now() - new Date(dateStr).getTime();
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(dateStr).toLocaleDateString();
}

function getCategoryIcon(category: string): string {
  switch (category) {
    case "auth": return "log-in";
    case "admin": return "shield";
    case "profile": return "user";
    case "settings": return "settings";
    default: return "activity";
  }
}

export const UserDetailSheet = forwardRef<BottomSheet, UserDetailSheetProps>(
  function UserDetailSheet({ userId, currentUserId, onChanged }, ref) {
    const { colorScheme } = useColorScheme();
    const isDark = colorScheme === "dark";
    const snapPoints = useMemo(() => ["75%", "95%"], []);

    const [detail, setDetail] = useState<AdminUserDetail | null>(null);
    const [activity, setActivity] = useState<UserActivity[]>([]);
    const [loading, setLoading] = useState(false);
    const [showAllActivity, setShowAllActivity] = useState(false);
    const [loadingMore, setLoadingMore] = useState(false);
    const [copiedId, setCopiedId] = useState(false);

    const fetchDetail = useCallback(async (uid: string) => {
      setLoading(true);
      setDetail(null);
      setActivity([]);
      setShowAllActivity(false);

      const [detailRes, activityRes] = await Promise.all([
        supabase.rpc("admin_get_user_detail", { user_id: uid }),
        supabase.rpc("admin_get_user_activity", {
          target_user_id: uid,
          activity_limit: 20,
          activity_offset: 0,
        }),
      ]);

      if (detailRes.data && detailRes.data.length > 0) {
        setDetail(detailRes.data[0] as AdminUserDetail);
      }
      if (activityRes.data) {
        setActivity(activityRes.data as UserActivity[]);
      }
      setLoading(false);
    }, []);

    useEffect(() => {
      if (userId) fetchDetail(userId);
    }, [userId, fetchDetail]);

    const fullName = detail
      ? [detail.first_name, detail.last_name].filter(Boolean).join(" ") || "Unknown User"
      : "";
    const isCurrentUser = userId === currentUserId;
    const isSuspended = detail?.status === "suspended";
    const provider = (detail?.raw_app_meta_data?.provider as string) || "email";

    async function handleCopyId() {
      if (!detail) return;
      await Clipboard.setStringAsync(detail.id);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 2000);
    }

    async function handleLoadMore() {
      if (!userId || loadingMore) return;
      setLoadingMore(true);
      const { data } = await supabase.rpc("admin_get_user_activity", {
        target_user_id: userId,
        activity_limit: 20,
        activity_offset: activity.length,
      });
      if (data) setActivity((prev) => [...prev, ...(data as UserActivity[])]);
      setLoadingMore(false);
    }

    // --- Admin Actions ---

    function handleEditProfile() {
      if (!detail) return;
      Alert.prompt(
        "Edit First Name",
        undefined,
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Next",
            onPress: (firstName) => {
              Alert.prompt(
                "Edit Last Name",
                undefined,
                [
                  { text: "Cancel", style: "cancel" },
                  {
                    text: "Save",
                    onPress: async (lastName) => {
                      const { error } = await supabase
                        .from("profiles")
                        .update({
                          first_name: firstName || detail.first_name,
                          last_name: lastName || detail.last_name,
                        })
                        .eq("id", detail.id);
                      if (error) {
                        Alert.alert("Error", error.message);
                      } else {
                        Alert.alert("Success", "Profile updated");
                        fetchDetail(detail.id);
                        onChanged();
                      }
                    },
                  },
                ],
                "plain-text",
                detail.last_name || ""
              );
            },
          },
        ],
        "plain-text",
        detail.first_name || ""
      );
    }

    function handleChangeRole() {
      if (!detail) return;
      const newRole = detail.role === "admin" ? "user" : "admin";
      Alert.alert(
        "Change Role",
        `Change ${fullName} to ${newRole}?`,
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Confirm",
            onPress: async () => {
              const { error } = await supabase
                .from("profiles")
                .update({ role: newRole })
                .eq("id", detail.id);
              if (error) {
                Alert.alert("Error", error.message);
              } else {
                fetchDetail(detail.id);
                onChanged();
              }
            },
          },
        ]
      );
    }

    function handleSuspend() {
      if (!detail) return;
      Alert.prompt(
        "Suspend User",
        `Suspend ${fullName}? Optionally provide a reason:`,
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Suspend",
            style: "destructive",
            onPress: async (reason) => {
              const { error } = await supabase
                .from("profiles")
                .update({ status: "suspended", suspended_reason: reason || null })
                .eq("id", detail.id);
              if (error) {
                Alert.alert("Error", error.message);
              } else {
                fetchDetail(detail.id);
                onChanged();
              }
            },
          },
        ],
        "plain-text"
      );
    }

    function handleUnsuspend() {
      if (!detail) return;
      Alert.alert(
        "Unsuspend User",
        `Unsuspend ${fullName}?`,
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Unsuspend",
            onPress: async () => {
              const { error } = await supabase
                .from("profiles")
                .update({ status: "active", suspended_reason: null })
                .eq("id", detail.id);
              if (error) {
                Alert.alert("Error", error.message);
              } else {
                fetchDetail(detail.id);
                onChanged();
              }
            },
          },
        ]
      );
    }

    function handleResetPassword() {
      if (!detail) return;
      Alert.alert(
        "Reset Password",
        `Send a password reset email to ${detail.email}?`,
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Send Reset",
            onPress: async () => {
              const { error } = await supabase.auth.resetPasswordForEmail(detail.email);
              if (error) {
                Alert.alert("Error", error.message);
              } else {
                Alert.alert("Success", "Password reset email sent");
              }
            },
          },
        ]
      );
    }

    function handleDelete() {
      if (!detail) return;
      Alert.prompt(
        "Delete User",
        `This is irreversible. Type "${fullName}" to confirm:`,
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Delete",
            style: "destructive",
            onPress: async (typed) => {
              if (typed !== fullName) {
                Alert.alert("Error", "Name did not match. Deletion cancelled.");
                return;
              }
              // Note: full deletion requires service role (server-side).
              // From mobile, we can only suspend. Show info message.
              Alert.alert(
                "Not Available",
                "User deletion requires server-side access. Please use the web admin panel to delete users."
              );
            },
          },
        ],
        "plain-text"
      );
    }

    const bgColor = isDark ? "#1c1c1e" : "#ffffff";
    const handleColor = isDark ? "#636366" : "#d1d5db";

    const displayedActivity = showAllActivity ? activity : activity.slice(0, 5);
    const hasMoreActivity = activity.length >= 20 && activity.length % 20 === 0;

    return (
      <BottomSheet
        ref={ref}
        index={-1}
        snapPoints={snapPoints}
        enablePanDownToClose
        backgroundStyle={{ backgroundColor: bgColor }}
        handleIndicatorStyle={{ backgroundColor: handleColor }}
      >
        <BottomSheetScrollView className="flex-1 px-4">
          {loading ? (
            <View className="items-center justify-center py-20">
              <ActivityIndicator size="large" />
            </View>
          ) : !detail ? (
            <View className="items-center justify-center py-20">
              <Text className="text-muted-foreground">User not found</Text>
            </View>
          ) : (
            <View className="pb-8">
              {/* Header */}
              <View className="items-center pb-4 border-b border-border">
                <Avatar
                  firstName={detail.first_name}
                  lastName={detail.last_name}
                  imageUrl={detail.avatar_url ? resolveLocalUrl(detail.avatar_url) : null}
                  size="lg"
                />
                <Text className="text-xl font-semibold text-foreground mt-3">
                  {fullName}
                </Text>
                <Text className="text-sm text-muted-foreground">{detail.email}</Text>
                <View className="flex-row gap-2 mt-2">
                  <View className={`rounded-full px-2.5 py-0.5 ${detail.role === "admin" ? "bg-primary" : "bg-muted"}`}>
                    <Text className={`text-xs font-medium ${detail.role === "admin" ? "text-primary-foreground" : "text-muted-foreground"}`}>
                      {detail.role}
                    </Text>
                  </View>
                  <View className={`rounded-full px-2.5 py-0.5 ${
                    detail.status === "suspended" ? "bg-destructive" :
                    detail.status === "inactive" ? "bg-amber-500/20" : "bg-green-500/20"
                  }`}>
                    <Text className={`text-xs font-medium ${
                      detail.status === "suspended" ? "text-destructive-foreground" :
                      detail.status === "inactive" ? "text-amber-700 dark:text-amber-400" : "text-green-700 dark:text-green-400"
                    }`}>
                      {detail.status}
                    </Text>
                  </View>
                </View>

                {isSuspended && detail.suspended_reason && (
                  <View className="mt-3 p-3 rounded-lg bg-destructive/10 w-full">
                    <Text className="text-xs font-medium text-destructive">Suspension reason</Text>
                    <Text className="text-sm text-muted-foreground mt-1">{detail.suspended_reason}</Text>
                  </View>
                )}
              </View>

              {/* Account Info */}
              <View className="py-4 border-b border-border">
                <Text className="text-sm font-semibold text-foreground mb-3">Account Info</Text>
                <View className="gap-2">
                  <View className="flex-row justify-between">
                    <Text className="text-sm text-muted-foreground">User ID</Text>
                    <Pressable onPress={handleCopyId} className="flex-row items-center gap-1">
                      <Text className="text-xs text-muted-foreground font-mono">
                        {detail.id.slice(0, 8)}...
                      </Text>
                      <Feather
                        name={copiedId ? "check" : "copy"}
                        size={12}
                        color={isDark ? "#a3a3a3" : "#737373"}
                      />
                    </Pressable>
                  </View>
                  <View className="flex-row justify-between">
                    <Text className="text-sm text-muted-foreground">Joined</Text>
                    <Text className="text-sm text-foreground">
                      {new Date(detail.created_at).toLocaleDateString()}
                    </Text>
                  </View>
                  <View className="flex-row justify-between">
                    <Text className="text-sm text-muted-foreground">Last seen</Text>
                    <Text className="text-sm text-foreground">{relativeTime(detail.last_seen)}</Text>
                  </View>
                  <View className="flex-row justify-between">
                    <Text className="text-sm text-muted-foreground">Email verified</Text>
                    <Text className="text-sm text-foreground">
                      {detail.email_confirmed_at ? "Yes" : "No"}
                    </Text>
                  </View>
                </View>
              </View>

              {/* Auth Details */}
              <View className="py-4 border-b border-border">
                <Text className="text-sm font-semibold text-foreground mb-3">Auth Details</Text>
                <View className="gap-2">
                  <View className="flex-row justify-between">
                    <Text className="text-sm text-muted-foreground">Provider</Text>
                    <Text className="text-sm text-foreground capitalize">{provider}</Text>
                  </View>
                  <View className="flex-row justify-between">
                    <Text className="text-sm text-muted-foreground">Last sign-in</Text>
                    <Text className="text-sm text-foreground">{relativeTime(detail.last_sign_in_at)}</Text>
                  </View>
                </View>
              </View>

              {/* Recent Activity */}
              <View className="py-4 border-b border-border">
                <View className="flex-row justify-between items-center mb-3">
                  <Text className="text-sm font-semibold text-foreground">Recent Activity</Text>
                  {activity.length > 5 && !showAllActivity && (
                    <Pressable onPress={() => setShowAllActivity(true)}>
                      <Text className="text-xs text-primary">View all</Text>
                    </Pressable>
                  )}
                  {showAllActivity && (
                    <Pressable onPress={() => setShowAllActivity(false)}>
                      <Text className="text-xs text-primary">Show less</Text>
                    </Pressable>
                  )}
                </View>
                {activity.length === 0 ? (
                  <Text className="text-sm text-muted-foreground">No activity recorded.</Text>
                ) : (
                  <View className="gap-3">
                    {displayedActivity.map((a) => (
                      <View key={a.id} className="flex-row gap-3">
                        <View className="mt-0.5 rounded-full bg-muted p-1.5">
                          <Feather
                            name={getCategoryIcon(a.category) as any}
                            size={12}
                            color={isDark ? "#a3a3a3" : "#737373"}
                          />
                        </View>
                        <View className="flex-1">
                          <Text className="text-sm text-foreground">
                            {a.description || a.action}
                          </Text>
                          <View className="flex-row gap-2 mt-0.5">
                            <Text className="text-xs text-muted-foreground">
                              {relativeTime(a.created_at)}
                            </Text>
                            {a.actor_name && (
                              <Text className="text-xs text-muted-foreground">
                                by {a.actor_name}
                              </Text>
                            )}
                            {a.ip_address && (
                              <Text className="text-xs text-muted-foreground font-mono">
                                {a.ip_address}
                              </Text>
                            )}
                          </View>
                        </View>
                      </View>
                    ))}
                    {showAllActivity && hasMoreActivity && (
                      <Pressable
                        onPress={handleLoadMore}
                        disabled={loadingMore}
                        className="items-center py-2"
                      >
                        <Text className="text-sm text-primary">
                          {loadingMore ? "Loading..." : "Load more"}
                        </Text>
                      </Pressable>
                    )}
                  </View>
                )}
              </View>

              {/* Actions */}
              <View className="py-4">
                <Text className="text-sm font-semibold text-foreground mb-3">Actions</Text>
                <View className="gap-2">
                  <Pressable
                    onPress={handleEditProfile}
                    disabled={isCurrentUser}
                    className="flex-row items-center gap-3 p-3 rounded-lg bg-card border border-border active:opacity-70 disabled:opacity-40"
                  >
                    <Feather name="edit-2" size={16} color={isDark ? "#e5e5e5" : "#171717"} />
                    <Text className="text-sm text-foreground">Edit Profile</Text>
                  </Pressable>

                  <Pressable
                    onPress={handleChangeRole}
                    disabled={isCurrentUser}
                    className="flex-row items-center gap-3 p-3 rounded-lg bg-card border border-border active:opacity-70 disabled:opacity-40"
                  >
                    <Feather name="shield" size={16} color={isDark ? "#e5e5e5" : "#171717"} />
                    <Text className="text-sm text-foreground">
                      {detail.role === "admin" ? "Change to User" : "Make Admin"}
                    </Text>
                  </Pressable>

                  {isSuspended ? (
                    <Pressable
                      onPress={handleUnsuspend}
                      disabled={isCurrentUser}
                      className="flex-row items-center gap-3 p-3 rounded-lg bg-card border border-border active:opacity-70 disabled:opacity-40"
                    >
                      <Feather name="shield-off" size={16} color={isDark ? "#e5e5e5" : "#171717"} />
                      <Text className="text-sm text-foreground">Unsuspend</Text>
                    </Pressable>
                  ) : (
                    <Pressable
                      onPress={handleSuspend}
                      disabled={isCurrentUser}
                      className="flex-row items-center gap-3 p-3 rounded-lg bg-card border border-border active:opacity-70 disabled:opacity-40"
                    >
                      <Feather name="slash" size={16} color={isDark ? "#e5e5e5" : "#171717"} />
                      <Text className="text-sm text-foreground">Suspend</Text>
                    </Pressable>
                  )}

                  <Pressable
                    onPress={handleResetPassword}
                    className="flex-row items-center gap-3 p-3 rounded-lg bg-card border border-border active:opacity-70"
                  >
                    <Feather name="key" size={16} color={isDark ? "#e5e5e5" : "#171717"} />
                    <Text className="text-sm text-foreground">Reset Password</Text>
                  </Pressable>

                  <Pressable
                    onPress={handleDelete}
                    disabled={isCurrentUser}
                    className="flex-row items-center gap-3 p-3 rounded-lg bg-destructive/10 border border-destructive/20 active:opacity-70 disabled:opacity-40"
                  >
                    <Feather name="trash-2" size={16} color="#ef4444" />
                    <Text className="text-sm text-destructive">Delete User</Text>
                  </Pressable>
                </View>
              </View>
            </View>
          )}
        </BottomSheetScrollView>
      </BottomSheet>
    );
  }
);
```

**Important notes for the implementer:**
- `Alert.prompt` is iOS-only. On Android, we need a different approach for text input prompts (edit profile, suspend reason, delete confirmation). Use a simple `Alert.alert` with pre-set options on Android, or check `Platform.OS` and use `Alert.prompt` only on iOS. For the MVP, using `Alert.alert` without text input on Android is acceptable — the edit profile and suspend-with-reason features can be iOS-only initially, with Android getting basic confirm/cancel dialogs.
- The `expo-clipboard` package may need to be installed: `npm install expo-clipboard -w apps/mobile`
- The `resolveLocalUrl` import is used for avatar URLs that point to local Supabase storage

**Step 2: Install expo-clipboard if not already installed**

```bash
npm install expo-clipboard -w apps/mobile
```

**Step 3: Commit**

```bash
git add apps/mobile/components/user-detail-sheet.tsx apps/mobile/package.json package-lock.json
git commit -m "feat(mobile): create UserDetailSheet bottom sheet component"
```

---

### Task 4: Integrate bottom sheet into admin-users.tsx

**Files:**
- Modify: `apps/mobile/app/(app)/(tabs)/you/admin-users.tsx`

**Step 1: Replace the Alert-based `handleUserPress` with bottom sheet**

Changes needed in `admin-users.tsx`:

1. Add imports:
```tsx
import { useRef, useState } from "react"; // already imported
import BottomSheet from "@gorhom/bottom-sheet";
import { UserDetailSheet } from "@/components/user-detail-sheet";
```

2. Add state and ref:
```tsx
const bottomSheetRef = useRef<BottomSheet>(null);
const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
```

3. Replace `handleUserPress` (lines 107-153) with:
```tsx
function handleUserPress(targetUser: AdminUser) {
  setSelectedUserId(targetUser.id);
  bottomSheetRef.current?.snapToIndex(0);
}
```

Note: Remove the `if (targetUser.id === user?.id) return;` guard — we want admins to see their own detail too, but destructive actions will be disabled in the sheet.

4. Remove the old `handleRoleChange`, `handleSuspend`, `handleUnsuspend` functions (lines 67-105) — actions are now handled inside the sheet component.

5. Update `renderUser` to remove `disabled={isSelf}` from the Pressable (line 160) so all users are tappable.

6. Add the sheet component inside the `SafeAreaView`, after the `FlatList`:
```tsx
<UserDetailSheet
  ref={bottomSheetRef}
  userId={selectedUserId}
  currentUserId={user?.id || ""}
  onChanged={() => fetchUsers(search)}
/>
```

**Step 2: Verify the full updated file looks correct**

The file should now be cleaner — no more Alert-based action handlers, just the list + search + sheet.

**Step 3: Commit**

```bash
git add apps/mobile/app/\(app\)/\(tabs\)/you/admin-users.tsx
git commit -m "feat(mobile): integrate user detail bottom sheet into admin users page"
```

---

### Task 5: Test and verify

**Step 1: Start the dev server**

```bash
npm run dev:mobile
```

**Step 2: Manual testing checklist**

1. Navigate to You tab > Admin Users
2. Tap any user row — bottom sheet should slide up at 75%
3. Swipe up to expand to 95%
4. Swipe down to dismiss
5. Verify header shows correct avatar, name, email, role/status badges
6. Verify Account Info section shows user ID (tap to copy), joined date, last seen, email verified
7. Verify Auth Details section shows provider and last sign-in
8. Verify Recent Activity shows up to 5 items, "View all" expands to full list
9. Test "Load more" button in activity (if user has 20+ activities)
10. Test each action button:
    - Edit Profile (iOS: prompts for first/last name)
    - Change Role (confirmation alert, then refreshes)
    - Suspend (with reason prompt on iOS)
    - Unsuspend (confirmation, then refreshes)
    - Reset Password (confirmation, sends email)
    - Delete (name confirmation, shows "use web" message)
11. Verify self-protection: tap your own user — actions should be disabled
12. Verify data refreshes after actions (list and sheet both update)

**Step 3: Fix any issues found during testing**

**Step 4: Final commit if fixes were needed**

```bash
git add -A
git commit -m "fix(mobile): address issues found during user detail sheet testing"
```

---

### Task 6: Update CLAUDE.md documentation

**Files:**
- Modify: `apps/mobile/CLAUDE.md`

**Step 1: Add documentation about the user detail sheet**

Add to the "Navigation Structure" section, under admin-users:
```
  admin-users.tsx               — Admin user management (role-gated) + UserDetailSheet bottom sheet
```

Add a new section after "UI Components":
```
## Admin User Detail

The admin users page (`admin-users.tsx`) uses a `@gorhom/bottom-sheet` to show user details when tapping a row. The sheet component lives in `components/user-detail-sheet.tsx` and:
- Fetches data via `admin_get_user_detail` and `admin_get_user_activity` RPCs
- Shows: header (avatar, name, email, badges), account info, auth details, activity log, action buttons
- Actions: edit profile, change role, suspend/unsuspend, reset password, delete (web-only)
- Self-protection: destructive actions disabled for current user
- `Alert.prompt` is iOS-only — Android gets basic confirmation dialogs without text input
```

**Step 2: Commit**

```bash
git add apps/mobile/CLAUDE.md
git commit -m "docs(mobile): document admin user detail bottom sheet"
```
