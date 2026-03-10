import { AppState, Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";
import Constants from "expo-constants";

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!;

export function resolveLocalUrl(url: string): string {
  if (!__DEV__ || !url.includes("127.0.0.1")) return url;

  // In development, 127.0.0.1 is unreachable from devices/emulators.
  // Use the dev server's host IP which Expo already knows.
  const debuggerHost = Constants.expoConfig?.hostUri?.split(":")[0];
  if (debuggerHost) {
    return url.replace("127.0.0.1", debuggerHost);
  }

  // Fallback for Android emulator
  if (Platform.OS === "android") {
    return url.replace("127.0.0.1", "10.0.2.2");
  }

  return url;
}

/**
 * Reverse of resolveLocalUrl — converts emulator-specific hosts back to
 * canonical 127.0.0.1 so URLs stored in the database work on all platforms.
 */
export function canonicalUrl(url: string): string {
  if (!__DEV__) return url;
  const resolved = resolveLocalUrl("http://127.0.0.1");
  const resolvedHost = resolved.replace("http://", "");
  return url.replace(resolvedHost, "127.0.0.1");
}

export const supabase = createClient(resolveLocalUrl(supabaseUrl), supabaseAnonKey, {
  auth: {
    ...(Platform.OS !== "web" ? { storage: AsyncStorage } : {}),
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

// Auto-refresh session when app comes to foreground
if (Platform.OS !== "web") {
  AppState.addEventListener("change", (state) => {
    if (state === "active") {
      supabase.auth.startAutoRefresh();
    } else {
      supabase.auth.stopAutoRefresh();
    }
  });
}
