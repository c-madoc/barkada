import {
  forwardRef,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  View,
  Text,
  Alert,
  ActivityIndicator,
  Pressable,
  Platform,
} from "react-native";
import { useColorScheme } from "nativewind";
import BottomSheet, { BottomSheetScrollView } from "@gorhom/bottom-sheet";
import { useThemeColor } from "@/hooks/use-theme-color";
import { Avatar } from "@/components/ui/avatar";
import { supabase, resolveLocalUrl } from "@/lib/supabase";
import type { AdminUserDetail, UserActivity } from "@/components/user-detail-types";
import { relativeTime, formatDate } from "@/components/user-detail-types";
import {
  RoleBadge,
  StatusBadge,
  InfoRow,
  ActivityItem,
  ActionButton,
} from "@/components/user-detail-parts";

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

export type { AdminUserDetail, UserActivity };

export interface UserDetailSheetProps {
  userId: string | null;
  currentUserId: string;
  onChanged: () => void;
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export const UserDetailSheet = forwardRef<BottomSheet, UserDetailSheetProps>(
  function UserDetailSheet({ userId, currentUserId, onChanged }, ref) {
    const { colorScheme } = useColorScheme();
    const isDark = colorScheme === "dark";
    const cardBg = useThemeColor("card");
    const handleColor = useThemeColor("muted-foreground");
    const mutedFg = useThemeColor("muted-foreground");

    const [detail, setDetail] = useState<AdminUserDetail | null>(null);
    const [activity, setActivity] = useState<UserActivity[]>([]);
    const [loading, setLoading] = useState(false);
    const [showAllActivity, setShowAllActivity] = useState(false);
    const [loadingMore, setLoadingMore] = useState(false);

    const snapPoints = useMemo(() => ["75%", "95%"], []);

    const isSelf = userId === currentUserId;
    const fullName = useMemo(
      () =>
        detail
          ? [detail.first_name, detail.last_name].filter(Boolean).join(" ") ||
            "No name"
          : "",
      [detail]
    );

    // -----------------------------------------------------------------------
    // Data fetching
    // -----------------------------------------------------------------------

    const fetchData = useCallback(async (id: string) => {
      setLoading(true);
      setDetail(null);
      setActivity([]);
      setShowAllActivity(false);
      const [detailRes, activityRes] = await Promise.all([
        supabase.rpc("admin_get_user_detail", { user_id: id }),
        supabase.rpc("admin_get_user_activity", {
          target_user_id: id,
          activity_limit: 20,
          activity_offset: 0,
        }),
      ]);
      if (detailRes.data && detailRes.data.length > 0) {
        setDetail(detailRes.data[0]);
      }
      if (activityRes.data) {
        setActivity(activityRes.data);
      }
      setLoading(false);
    }, []);

    useEffect(() => {
      if (userId) fetchData(userId);
    }, [userId, fetchData]);

    // -----------------------------------------------------------------------
    // Actions
    // -----------------------------------------------------------------------

    const handleEditProfile = useCallback(() => {
      if (!detail) return;
      if (Platform.OS === "ios") {
        Alert.prompt(
          "Edit First Name",
          undefined,
          (firstName) => {
            Alert.prompt(
              "Edit Last Name",
              undefined,
              async (lastName) => {
                const { error } = await supabase
                  .from("profiles")
                  .update({
                    first_name: firstName || null,
                    last_name: lastName || null,
                  })
                  .eq("id", detail.id);
                if (error) {
                  Alert.alert("Error", error.message);
                } else {
                  onChanged();
                  fetchData(detail.id);
                }
              },
              "plain-text",
              detail.last_name || ""
            );
          },
          "plain-text",
          detail.first_name || ""
        );
      } else {
        Alert.alert(
          "Edit Profile",
          "Profile editing is available on iOS. A full editor will be added for Android soon."
        );
      }
    }, [detail, onChanged, fetchData]);

    const handleChangeRole = useCallback(() => {
      if (!detail) return;
      const newRole = detail.role === "admin" ? "user" : "admin";
      Alert.alert(
        "Change Role",
        `Change ${fullName} from ${detail.role} to ${newRole}?`,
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
                onChanged();
                fetchData(detail.id);
              }
            },
          },
        ]
      );
    }, [detail, fullName, onChanged, fetchData]);

    const handleSuspend = useCallback(() => {
      if (!detail) return;
      if (Platform.OS === "ios") {
        Alert.prompt(
          "Suspend User",
          `Reason for suspending ${fullName}:`,
          async (reason) => {
            const { error } = await supabase
              .from("profiles")
              .update({
                status: "suspended",
                suspended_reason: reason || null,
              })
              .eq("id", detail.id);
            if (error) {
              Alert.alert("Error", error.message);
            } else {
              onChanged();
              fetchData(detail.id);
            }
          },
          "plain-text",
          ""
        );
      } else {
        Alert.alert("Suspend User", `Suspend ${fullName}?`, [
          { text: "Cancel", style: "cancel" },
          {
            text: "Suspend",
            style: "destructive",
            onPress: async () => {
              const { error } = await supabase
                .from("profiles")
                .update({ status: "suspended", suspended_reason: null })
                .eq("id", detail.id);
              if (error) {
                Alert.alert("Error", error.message);
              } else {
                onChanged();
                fetchData(detail.id);
              }
            },
          },
        ]);
      }
    }, [detail, fullName, onChanged, fetchData]);

    const handleUnsuspend = useCallback(() => {
      if (!detail) return;
      Alert.alert("Unsuspend User", `Unsuspend ${fullName}?`, [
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
              onChanged();
              fetchData(detail.id);
            }
          },
        },
      ]);
    }, [detail, fullName, onChanged, fetchData]);

    const handleResetPassword = useCallback(() => {
      if (!detail) return;
      Alert.alert(
        "Reset Password",
        `Send password reset email to ${detail.email}?`,
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Send",
            onPress: async () => {
              const { error } =
                await supabase.auth.resetPasswordForEmail(detail.email);
              if (error) {
                Alert.alert("Error", error.message);
              } else {
                Alert.alert("Sent", "Password reset email sent.");
              }
            },
          },
        ]
      );
    }, [detail]);

    const handleDelete = useCallback(() => {
      // Deletion requires service role (server-side only)
      Alert.alert(
        "Delete User",
        "User deletion requires server-side access. Please use the web admin panel to delete users."
      );
    }, []);

    const handleLoadMore = useCallback(async () => {
      if (!userId || loadingMore) return;
      setLoadingMore(true);
      const { data, error } = await supabase.rpc("admin_get_user_activity", {
        target_user_id: userId,
        activity_limit: 20,
        activity_offset: activity.length,
      });
      if (error) {
        Alert.alert("Error", error.message);
      } else if (data && data.length > 0) {
        const existingIds = new Set(activity.map((a) => a.id));
        const newItems = (data as UserActivity[]).filter(
          (a) => !existingIds.has(a.id)
        );
        setActivity((prev) => [...prev, ...newItems]);
      }
      setLoadingMore(false);
    }, [userId, loadingMore, activity]);

    // -----------------------------------------------------------------------
    // Derived data
    // -----------------------------------------------------------------------

    const provider =
      (detail?.raw_app_meta_data?.provider as string) || "email";
    const visibleActivity = showAllActivity
      ? activity
      : activity.slice(0, 5);

    // -----------------------------------------------------------------------
    // Render
    // -----------------------------------------------------------------------

    return (
      <BottomSheet
        ref={ref}
        index={-1}
        snapPoints={snapPoints}
        enablePanDownToClose
        backgroundStyle={{
          backgroundColor: cardBg,
        }}
        handleIndicatorStyle={{
          backgroundColor: handleColor,
        }}
      >
        <BottomSheetScrollView
          contentContainerStyle={{ paddingBottom: 40, paddingHorizontal: 16 }}
        >
          {/* Loading */}
          {loading && (
            <View className="items-center justify-center py-20">
              <ActivityIndicator size="large" color={mutedFg} />
            </View>
          )}

          {/* Not found */}
          {!loading && !detail && userId && (
            <View className="items-center justify-center py-20">
              <Text className="text-muted-foreground">User not found</Text>
            </View>
          )}

          {/* Content */}
          {!loading && detail && (
            <>
              {/* Header */}
              <View className="items-center pb-4 border-b border-border">
                <Avatar
                  firstName={detail.first_name}
                  lastName={detail.last_name}
                  imageUrl={
                    detail.avatar_url
                      ? resolveLocalUrl(detail.avatar_url)
                      : null
                  }
                  size="lg"
                />
                <Text className="text-xl font-semibold text-foreground mt-3">
                  {fullName}
                </Text>
                <Text className="text-sm text-muted-foreground mt-0.5">
                  {detail.email}
                </Text>
                <View className="flex-row items-center gap-2 mt-3">
                  <RoleBadge role={detail.role} />
                  <StatusBadge status={detail.status} />
                </View>
                {detail.status === "suspended" && detail.suspended_reason && (
                  <View className="mt-3 w-full rounded-lg bg-destructive/10 p-3">
                    <Text className="text-sm text-destructive">
                      Suspended: {detail.suspended_reason}
                    </Text>
                  </View>
                )}
              </View>

              {/* Account Info */}
              <View className="py-4 border-b border-border">
                <Text className="text-sm font-semibold text-foreground mb-2">
                  Account Info
                </Text>
                <InfoRow
                  label="User ID"
                  value={detail.id}
                  copyable
                />
                <InfoRow
                  label="Joined"
                  value={formatDate(detail.created_at)}
                />
                <InfoRow
                  label="Last seen"
                  value={relativeTime(detail.last_seen)}
                />
                <InfoRow
                  label="Email verified"
                  value={detail.email_confirmed_at ? "Yes" : "No"}
                />
              </View>

              {/* Auth Details */}
              <View className="py-4 border-b border-border">
                <Text className="text-sm font-semibold text-foreground mb-2">
                  Auth Details
                </Text>
                <InfoRow
                  label="Provider"
                  value={provider}
                />
                <InfoRow
                  label="Last sign-in"
                  value={relativeTime(detail.last_sign_in_at)}
                />
              </View>

              {/* Recent Activity */}
              <View className="py-4 border-b border-border">
                <View className="flex-row items-center justify-between mb-2">
                  <Text className="text-sm font-semibold text-foreground">
                    Recent Activity
                  </Text>
                  {activity.length > 5 && (
                    <Pressable
                      onPress={() => setShowAllActivity((v) => !v)}
                      hitSlop={8}
                      className="active:opacity-80"
                    >
                      <Text className="text-sm text-primary">
                        {showAllActivity ? "Show less" : "View all"}
                      </Text>
                    </Pressable>
                  )}
                </View>
                {visibleActivity.length === 0 && (
                  <Text className="text-sm text-muted-foreground py-2">
                    No recent activity
                  </Text>
                )}
                {visibleActivity.map((item) => (
                  <ActivityItem key={item.id} item={item} />
                ))}
                {showAllActivity && activity.length >= 20 && (
                  <Pressable
                    onPress={handleLoadMore}
                    disabled={loadingMore}
                    className="items-center py-2 mt-1 active:opacity-80"
                  >
                    <Text className="text-sm text-primary">
                      {loadingMore ? "Loading..." : "Load more"}
                    </Text>
                  </Pressable>
                )}
              </View>

              {/* Actions */}
              <View className="py-4 gap-2">
                <Text className="text-sm font-semibold text-foreground mb-2">
                  Actions
                </Text>
                <ActionButton
                  icon="edit-2"
                  label="Edit Profile"
                  onPress={handleEditProfile}
                  disabled={isSelf}
                />
                <ActionButton
                  icon="shield"
                  label="Change Role"
                  onPress={handleChangeRole}
                  disabled={isSelf}
                />
                {detail.status === "suspended" ? (
                  <ActionButton
                    icon="shield-off"
                    label="Unsuspend"
                    onPress={handleUnsuspend}
                    disabled={isSelf}
                  />
                ) : (
                  <ActionButton
                    icon="slash"
                    label="Suspend"
                    onPress={handleSuspend}
                    disabled={isSelf}
                  />
                )}
                <ActionButton
                  icon="key"
                  label="Reset Password"
                  onPress={handleResetPassword}
                />
                <ActionButton
                  icon="trash-2"
                  label="Delete User"
                  onPress={handleDelete}
                  disabled={isSelf}
                  destructive
                />
              </View>
            </>
          )}
        </BottomSheetScrollView>
      </BottomSheet>
    );
  }
);
