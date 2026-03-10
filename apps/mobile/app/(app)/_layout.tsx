import { useEffect } from "react";
import { View } from "react-native";
import { Slot, useRouter } from "expo-router";
import Constants, { ExecutionEnvironment } from "expo-constants";
import { useAuth } from "@/providers/auth-provider";
import { SuspendedOverlay } from "@/components/suspended-overlay";

export default function AppLayout() {
  const router = useRouter();
  const { profile } = useAuth();
  const isSuspended = profile?.status === "suspended";

  useEffect(() => {
    // Don't set up notification listeners in Expo Go (crashes on Android)
    const isExpoGo =
      Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
    if (isExpoGo) return;

    let Notifications: typeof import("expo-notifications") | null = null;
    try {
      Notifications = require("expo-notifications");
    } catch {
      return;
    }
    if (!Notifications) return;

    // Handle notification taps when app is already running
    const subscription =
      Notifications.addNotificationResponseReceivedListener((response) => {
        const data = response.notification.request.content.data;
        if (data?.action_url && typeof data.action_url === "string") {
          router.push(data.action_url as any);
        } else {
          router.push("/(app)/(tabs)/notifications");
        }
      });

    // Handle case where app was launched by tapping a notification
    Notifications.getLastNotificationResponseAsync().then((response) => {
      if (response) {
        const data = response.notification.request.content.data;
        if (data?.action_url && typeof data.action_url === "string") {
          router.push(data.action_url as any);
        } else {
          router.push("/(app)/(tabs)/notifications");
        }
      }
    });

    return () => subscription.remove();
  }, [router]);

  return (
    <View className="flex-1">
      <Slot />
      {isSuspended && (
        <SuspendedOverlay reason={profile?.suspended_reason} />
      )}
    </View>
  );
}
