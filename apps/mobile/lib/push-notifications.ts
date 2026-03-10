import { Platform } from "react-native";
import * as Device from "expo-device";
import Constants, { ExecutionEnvironment } from "expo-constants";
import { supabase } from "@/lib/supabase";

/**
 * Check if push notifications are supported in the current environment.
 * Push notifications are not available in Expo Go on Android (hard error in SDK 55).
 * Android emulators with Google Play Services CAN receive push notifications
 * via development builds — only iOS simulators and Expo Go are excluded.
 */
function isPushSupported(): boolean {
  const isExpoGo =
    Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
  if (isExpoGo) {
    return false;
  }
  // On iOS, Device.isDevice is false for simulators (which can't receive push).
  // On Android, Device.isDevice is false for emulators, but emulators with
  // Google Play Services CAN receive FCM push in development builds.
  if (Platform.OS === "ios") {
    return Device.isDevice;
  }
  // Android: allow both physical devices and emulators (dev builds)
  return true;
}

/**
 * Lazily load expo-notifications to avoid crash in Expo Go on Android.
 * In SDK 55, the module throws during initialization in Expo Go.
 */
function getNotifications(): typeof import("expo-notifications") | null {
  try {
    return require("expo-notifications");
  } catch {
    return null;
  }
}

// Configure how notifications appear when app is in foreground.
// Only load the module if push is supported to avoid Expo Go crash.
if (isPushSupported()) {
  const Notifications = getNotifications();
  if (Notifications) {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: true,
      }),
    });
  }
}

export async function registerForPushNotifications(): Promise<string | null> {
  if (!isPushSupported()) {
    return null;
  }

  const Notifications = getNotifications();
  if (!Notifications) {
    return null;
  }

  try {
    // Create Android notification channel FIRST (required before permissions on Android 13+)
    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("default", {
        name: "Default",
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: "#FF231F7C",
      });
    }

    // Check/request permissions
    const { status: existingStatus } =
      await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== "granted") {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== "granted") {
      return null;
    }

    // Get Expo Push Token — try both config paths for projectId
    const projectId =
      Constants.expoConfig?.extra?.eas?.projectId ??
      Constants.easConfig?.projectId;

    if (!projectId) {
      console.warn(
        "Push notifications: No EAS project ID found. " +
          "Ensure eas.projectId is set in app.json extra or run eas build:configure."
      );
      return null;
    }

    const { data: token } = await Notifications.getExpoPushTokenAsync({
      projectId,
    });
    return token;
  } catch (e) {
    console.warn("Failed to register for push notifications:", e);
    return null;
  }
}

export async function savePushToken(userId: string, token: string) {
  const { error } = await supabase.from("push_tokens").upsert(
    {
      user_id: userId,
      expo_push_token: token,
      device_name: Device.modelName ?? null,
    },
    { onConflict: "expo_push_token" }
  );

  if (error) {
    console.warn("Failed to save push token:", error.message);
  }
}

export async function removePushToken(token: string) {
  const { error } = await supabase
    .from("push_tokens")
    .delete()
    .eq("expo_push_token", token);

  if (error) {
    console.warn("Failed to remove push token:", error.message);
  }
}
