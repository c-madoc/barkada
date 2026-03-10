import Constants, { ExecutionEnvironment } from "expo-constants";
import { supabase } from "@/lib/supabase";

/**
 * Check if Google Sign-In is available in the current environment.
 * @react-native-google-signin/google-signin is a native module that crashes
 * in Expo Go. Same pattern as push-notifications.ts for expo-notifications.
 */
export function isGoogleSignInSupported(): boolean {
  return (
    Constants.executionEnvironment !== ExecutionEnvironment.StoreClient
  );
}

/** Lazy-load the native module to avoid Expo Go crashes. */
function getGoogleSignIn() {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require("@react-native-google-signin/google-signin");
}

let configured = false;

function configureGoogleSignIn() {
  if (configured) return;
  const { GoogleSignin } = getGoogleSignIn();
  GoogleSignin.configure({
    webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
  });
  configured = true;
}

export async function signInWithGoogle(): Promise<{ error?: string }> {
  if (!isGoogleSignInSupported()) {
    return { error: "Google Sign-In is not available in Expo Go. Use a development build." };
  }

  try {
    const { GoogleSignin, isSuccessResponse, isNoSavedCredentialFoundResponse } = getGoogleSignIn();

    configureGoogleSignIn();

    await GoogleSignin.hasPlayServices();
    const response = await GoogleSignin.signIn();

    if (isNoSavedCredentialFoundResponse(response)) {
      return { error: "No Google account found. Please try again." };
    }

    if (!isSuccessResponse(response)) {
      return { error: "Google sign-in was cancelled." };
    }

    const idToken = response.data.idToken;
    if (!idToken) {
      return { error: "Failed to get ID token from Google." };
    }

    const { error } = await supabase.auth.signInWithIdToken({
      provider: "google",
      token: idToken,
    });

    if (error) {
      return { error: error.message };
    }

    return {};
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Google sign-in failed";
    return { error: message };
  }
}
