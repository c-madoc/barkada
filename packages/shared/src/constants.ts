/**
 * App name from environment variable.
 * In Next.js: reads NEXT_PUBLIC_APP_NAME
 * In Expo: reads EXPO_PUBLIC_APP_NAME
 * Fallback: reads APP_NAME from root .env
 */
export const APP_NAME =
  // Next.js public env
  (typeof process !== "undefined" &&
    (process.env as Record<string, string | undefined>)
      .NEXT_PUBLIC_APP_NAME) ||
  // Expo public env
  (typeof process !== "undefined" &&
    (process.env as Record<string, string | undefined>)
      .EXPO_PUBLIC_APP_NAME) ||
  // Generic fallback
  (typeof process !== "undefined" &&
    (process.env as Record<string, string | undefined>).APP_NAME) ||
  "App Template";
