# Mobile Auth & Landing Page Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Set up the Expo mobile app with landing page, sign-in, sign-up, forgot password, and verify email screens using Expo Router, NativeWind v4, and Supabase Auth.

**Architecture:** File-based routing via Expo Router with route groups `(auth)` and `(app)`. Supabase JS client with AsyncStorage for session persistence. AuthProvider context wraps the app. NativeWind v4 for Tailwind-style styling matching the web app's neutral color palette.

**Tech Stack:** Expo SDK 55, Expo Router, NativeWind v4, Tailwind CSS 3, Supabase JS, AsyncStorage, React Native

---

### Task 1: Install NativeWind v4 and configure build tooling

**Files:**
- Modify: `apps/mobile/package.json`
- Create: `apps/mobile/tailwind.config.js`
- Create: `apps/mobile/babel.config.js`
- Create: `apps/mobile/metro.config.js`
- Create: `apps/mobile/global.css`
- Create: `apps/mobile/nativewind-env.d.ts`

**Step 1: Install NativeWind v4 dependencies**

Run from repo root:
```bash
cd apps/mobile && npx expo install nativewind react-native-reanimated react-native-safe-area-context && npm install --save-dev tailwindcss@^3.4.17 babel-preset-expo
```

**Step 2: Create `tailwind.config.js`**

```javascript
/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./app/**/*.{js,jsx,ts,tsx}",
    "./components/**/*.{js,jsx,ts,tsx}",
    "./providers/**/*.{js,jsx,ts,tsx}",
  ],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        border: "rgb(var(--color-border) / <alpha-value>)",
        input: "rgb(var(--color-input) / <alpha-value>)",
        ring: "rgb(var(--color-ring) / <alpha-value>)",
        background: "rgb(var(--color-background) / <alpha-value>)",
        foreground: "rgb(var(--color-foreground) / <alpha-value>)",
        primary: {
          DEFAULT: "rgb(var(--color-primary) / <alpha-value>)",
          foreground: "rgb(var(--color-primary-foreground) / <alpha-value>)",
        },
        secondary: {
          DEFAULT: "rgb(var(--color-secondary) / <alpha-value>)",
          foreground: "rgb(var(--color-secondary-foreground) / <alpha-value>)",
        },
        destructive: {
          DEFAULT: "rgb(var(--color-destructive) / <alpha-value>)",
          foreground: "rgb(var(--color-destructive-foreground) / <alpha-value>)",
        },
        muted: {
          DEFAULT: "rgb(var(--color-muted) / <alpha-value>)",
          foreground: "rgb(var(--color-muted-foreground) / <alpha-value>)",
        },
        accent: {
          DEFAULT: "rgb(var(--color-accent) / <alpha-value>)",
          foreground: "rgb(var(--color-accent-foreground) / <alpha-value>)",
        },
        card: {
          DEFAULT: "rgb(var(--color-card) / <alpha-value>)",
          foreground: "rgb(var(--color-card-foreground) / <alpha-value>)",
        },
      },
    },
  },
  plugins: [],
};
```

**Step 3: Create `babel.config.js`**

```javascript
module.exports = function (api) {
  api.cache(true);
  return {
    presets: [
      ["babel-preset-expo", { jsxImportSource: "nativewind" }],
      "nativewind/babel",
    ],
  };
};
```

**Step 4: Create `metro.config.js`**

```javascript
const { getDefaultConfig } = require("expo/metro-config");
const { withNativeWind } = require("nativewind/metro");

const config = getDefaultConfig(__dirname);

module.exports = withNativeWind(config, { input: "./global.css" });
```

**Step 5: Create `global.css`**

```css
@tailwind base;
@tailwind components;
@tailwind utilities;

:root {
  --color-background: 255 255 255;
  --color-foreground: 23 23 23;
  --color-card: 255 255 255;
  --color-card-foreground: 23 23 23;
  --color-primary: 23 23 23;
  --color-primary-foreground: 250 250 250;
  --color-secondary: 245 245 245;
  --color-secondary-foreground: 23 23 23;
  --color-muted: 245 245 245;
  --color-muted-foreground: 115 115 115;
  --color-accent: 245 245 245;
  --color-accent-foreground: 23 23 23;
  --color-destructive: 220 38 38;
  --color-destructive-foreground: 255 255 255;
  --color-border: 229 229 229;
  --color-input: 229 229 229;
  --color-ring: 23 23 23;
}

.dark {
  --color-background: 23 23 23;
  --color-foreground: 250 250 250;
  --color-card: 30 30 30;
  --color-card-foreground: 250 250 250;
  --color-primary: 250 250 250;
  --color-primary-foreground: 23 23 23;
  --color-secondary: 40 40 40;
  --color-secondary-foreground: 250 250 250;
  --color-muted: 40 40 40;
  --color-muted-foreground: 163 163 163;
  --color-accent: 40 40 40;
  --color-accent-foreground: 250 250 250;
  --color-destructive: 220 38 38;
  --color-destructive-foreground: 255 255 255;
  --color-border: 55 55 55;
  --color-input: 55 55 55;
  --color-ring: 212 212 212;
}
```

**Step 6: Create `nativewind-env.d.ts`**

```typescript
/// <reference types="nativewind/types" />
```

**Step 7: Update `tsconfig.json` to include the type reference**

Add to `apps/mobile/tsconfig.json`:
```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "lib": ["esnext"],
    "jsx": "react-native",
    "paths": {
      "@procraft/shared": ["../../packages/shared/src/index.ts"],
      "@/*": ["./*"]
    }
  },
  "include": ["**/*.ts", "**/*.tsx", "nativewind-env.d.ts"]
}
```

**Step 8: Commit**

```bash
git add apps/mobile/tailwind.config.js apps/mobile/babel.config.js apps/mobile/metro.config.js apps/mobile/global.css apps/mobile/nativewind-env.d.ts apps/mobile/tsconfig.json apps/mobile/package.json package-lock.json
git commit -m "feat(mobile): add NativeWind v4 with Tailwind CSS and theme tokens"
```

---

### Task 2: Configure Expo Router file-based routing

**Files:**
- Modify: `apps/mobile/package.json` (main entry)
- Modify: `apps/mobile/app.json` (scheme for deep linking)
- Delete: `apps/mobile/App.tsx` (replaced by app/_layout)
- Delete: `apps/mobile/index.ts` (replaced by expo-router/entry)
- Create: `apps/mobile/app/_layout.tsx`
- Create: `apps/mobile/app/index.tsx` (temporary placeholder)

**Step 1: Update `package.json` entry point**

Change `"main"` in `apps/mobile/package.json`:
```json
{
  "main": "expo-router/entry"
}
```

**Step 2: Add deep linking scheme to `app.json`**

Add `scheme` to the expo config in `apps/mobile/app.json`:
```json
{
  "expo": {
    "scheme": "procraft",
    ...
  }
}
```

**Step 3: Delete old entry files**

Delete `apps/mobile/App.tsx` and `apps/mobile/index.ts` — Expo Router replaces both.

**Step 4: Create root layout `app/_layout.tsx`**

```tsx
import "../global.css";
import { Stack } from "expo-router";

export default function RootLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
```

**Step 5: Create temporary placeholder `app/index.tsx`**

```tsx
import { View, Text } from "react-native";

export default function Index() {
  return (
    <View className="flex-1 items-center justify-center bg-background">
      <Text className="text-xl font-bold text-foreground">Procraft</Text>
    </View>
  );
}
```

**Step 6: Verify the app starts**

Run: `cd apps/mobile && npx expo start --clear`
Expected: App launches showing "Procraft" centered on screen with NativeWind styling applied.

**Step 7: Commit**

```bash
git add apps/mobile/package.json apps/mobile/app.json apps/mobile/app/
git rm apps/mobile/App.tsx apps/mobile/index.ts
git commit -m "feat(mobile): configure Expo Router with file-based routing"
```

---

### Task 3: Set up Supabase client with AsyncStorage

**Files:**
- Create: `apps/mobile/lib/supabase.ts`
- Create: `apps/mobile/.env.local`

**Step 1: Create `.env.local`**

```
EXPO_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
EXPO_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0
```

Note: Copy the actual anon key from the root `.env` file. The URL for mobile needs to use your machine's LAN IP instead of 127.0.0.1 when testing on a physical device.

**Step 2: Create `lib/supabase.ts`**

```typescript
import { AppState, Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!;

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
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
```

**Step 3: Commit**

```bash
git add apps/mobile/lib/supabase.ts
git commit -m "feat(mobile): add Supabase client with AsyncStorage session"
```

Note: Do NOT commit `.env.local` — it should be in `.gitignore`.

---

### Task 4: Create AuthProvider context

**Files:**
- Create: `apps/mobile/providers/auth-provider.tsx`

**Step 1: Create `providers/auth-provider.tsx`**

```tsx
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { supabase } from "@/lib/supabase";
import type { Session, User } from "@supabase/supabase-js";

type AuthContextType = {
  session: Session | null;
  user: User | null;
  loading: boolean;
};

const AuthContext = createContext<AuthContextType>({
  session: null,
  user: null,
  loading: true,
});

export function useAuth() {
  return useContext(AuthContext);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Get initial session
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setLoading(false);
    });

    // Listen for auth changes
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
    });

    return () => subscription.unsubscribe();
  }, []);

  return (
    <AuthContext.Provider
      value={{ session, user: session?.user ?? null, loading }}
    >
      {children}
    </AuthContext.Provider>
  );
}
```

**Step 2: Commit**

```bash
git add apps/mobile/providers/auth-provider.tsx
git commit -m "feat(mobile): add AuthProvider context with session management"
```

---

### Task 5: Create reusable UI components (Button, Input)

**Files:**
- Create: `apps/mobile/components/ui/button.tsx`
- Create: `apps/mobile/components/ui/input.tsx`

**Step 1: Create `components/ui/button.tsx`**

```tsx
import { Pressable, Text, ActivityIndicator } from "react-native";

type ButtonVariant = "default" | "outline" | "ghost" | "destructive";
type ButtonSize = "default" | "sm" | "lg";

type ButtonProps = {
  onPress?: () => void;
  disabled?: boolean;
  loading?: boolean;
  variant?: ButtonVariant;
  size?: ButtonSize;
  children: string;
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

export function Button({
  onPress,
  disabled,
  loading,
  variant = "default",
  size = "default",
  children,
  className = "",
}: ButtonProps) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      className={`items-center justify-center rounded-lg ${variantStyles[variant]} ${sizeStyles[size]} ${
        disabled || loading ? "opacity-50" : ""
      } ${className}`}
    >
      {loading ? (
        <ActivityIndicator
          color={variant === "default" || variant === "destructive" ? "#fafafa" : "#171717"}
          size="small"
        />
      ) : (
        <Text
          className={`font-semibold ${variantTextStyles[variant]} ${sizeTextStyles[size]}`}
        >
          {children}
        </Text>
      )}
    </Pressable>
  );
}
```

**Step 2: Create `components/ui/input.tsx`**

```tsx
import { View, Text, TextInput, type TextInputProps } from "react-native";
import { useState } from "react";

type InputProps = TextInputProps & {
  label?: string;
  error?: string;
};

export function Input({ label, error, className = "", ...props }: InputProps) {
  const [focused, setFocused] = useState(false);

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
        placeholderTextColor="rgb(115, 115, 115)"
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

**Step 3: Commit**

```bash
git add apps/mobile/components/ui/
git commit -m "feat(mobile): add Button and Input UI components"
```

---

### Task 6: Build the landing page screen

**Files:**
- Modify: `apps/mobile/app/index.tsx`

**Step 1: Implement the landing page**

Replace `apps/mobile/app/index.tsx`:

```tsx
import { View, Text } from "react-native";
import { useRouter, Redirect } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useAuth } from "@/providers/auth-provider";
import { Button } from "@/components/ui/button";
import { APP_NAME } from "@procraft/shared";

export default function LandingScreen() {
  const { session, loading } = useAuth();
  const router = useRouter();

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <Text className="text-muted-foreground">Loading...</Text>
      </View>
    );
  }

  if (session) {
    return <Redirect href="/(app)" />;
  }

  return (
    <View className="flex-1 bg-background px-6">
      <StatusBar style="auto" />
      <View className="flex-1 items-center justify-center gap-4">
        <Text className="text-4xl font-bold text-foreground">{APP_NAME}</Text>
        <Text className="text-base text-muted-foreground text-center">
          Your tagline goes here
        </Text>
      </View>
      <View className="gap-3 pb-12">
        <Button onPress={() => router.push("/(auth)/sign-up")}>
          Get Started
        </Button>
        <Button variant="outline" onPress={() => router.push("/(auth)/sign-in")}>
          Sign In
        </Button>
      </View>
    </View>
  );
}
```

**Step 2: Commit**

```bash
git add apps/mobile/app/index.tsx
git commit -m "feat(mobile): build landing page with auth redirect"
```

---

### Task 7: Create auth layout and sign-in screen

**Files:**
- Create: `apps/mobile/app/(auth)/_layout.tsx`
- Create: `apps/mobile/app/(auth)/sign-in.tsx`

**Step 1: Create auth layout `app/(auth)/_layout.tsx`**

```tsx
import { Stack } from "expo-router";

export default function AuthLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: "transparent" },
      }}
    />
  );
}
```

**Step 2: Create sign-in screen `app/(auth)/sign-in.tsx`**

```tsx
import { useState } from "react";
import {
  View,
  Text,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Pressable,
} from "react-native";
import { useRouter } from "expo-router";
import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { APP_NAME } from "@procraft/shared";

export default function SignInScreen() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSignIn() {
    setError(null);
    setLoading(true);

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    setLoading(false);
    if (error) {
      setError(error.message);
    }
    // AuthProvider will detect session change and root layout will redirect
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      className="flex-1 bg-background"
    >
      <ScrollView
        contentContainerClassName="flex-1 justify-center px-6 py-12"
        keyboardShouldPersistTaps="handled"
      >
        <View className="gap-6">
          <View className="items-center gap-2">
            <Text className="text-lg font-bold text-foreground">
              {APP_NAME}
            </Text>
            <Text className="text-2xl font-bold text-foreground">
              Welcome back
            </Text>
            <Text className="text-sm text-muted-foreground">
              Sign in to your account
            </Text>
          </View>

          {error && (
            <View className="rounded-lg bg-destructive/10 p-3">
              <Text className="text-sm text-destructive">{error}</Text>
            </View>
          )}

          <View className="gap-4">
            <Input
              label="Email"
              placeholder="you@example.com"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              textContentType="emailAddress"
              autoComplete="email"
            />
            <Input
              label="Password"
              placeholder="Your password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              textContentType="password"
              autoComplete="password"
            />
          </View>

          <Button onPress={handleSignIn} loading={loading}>
            Sign in
          </Button>

          <Pressable onPress={() => router.push("/(auth)/forgot-password")}>
            <Text className="text-center text-sm text-muted-foreground">
              Forgot your password?
            </Text>
          </Pressable>

          <View className="flex-row items-center justify-center gap-1">
            <Text className="text-sm text-muted-foreground">
              Don't have an account?
            </Text>
            <Pressable onPress={() => router.replace("/(auth)/sign-up")}>
              <Text className="text-sm font-semibold text-primary">
                Sign up
              </Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
```

**Step 3: Commit**

```bash
git add apps/mobile/app/\(auth\)/
git commit -m "feat(mobile): add auth layout and sign-in screen"
```

---

### Task 8: Create sign-up screen

**Files:**
- Create: `apps/mobile/app/(auth)/sign-up.tsx`

**Step 1: Create sign-up screen**

```tsx
import { useState } from "react";
import {
  View,
  Text,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Pressable,
} from "react-native";
import { useRouter } from "expo-router";
import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { APP_NAME } from "@procraft/shared";

export default function SignUpScreen() {
  const router = useRouter();
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSignUp() {
    if (!agreed) {
      setError("You must agree to the terms to continue.");
      return;
    }

    setError(null);
    setLoading(true);

    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          first_name: firstName,
          last_name: lastName,
        },
      },
    });

    setLoading(false);
    if (error) {
      setError(error.message);
    } else {
      router.replace("/(auth)/verify-email");
    }
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      className="flex-1 bg-background"
    >
      <ScrollView
        contentContainerClassName="flex-1 justify-center px-6 py-12"
        keyboardShouldPersistTaps="handled"
      >
        <View className="gap-6">
          <View className="items-center gap-2">
            <Text className="text-lg font-bold text-foreground">
              {APP_NAME}
            </Text>
            <Text className="text-2xl font-bold text-foreground">
              Create an account
            </Text>
            <Text className="text-sm text-muted-foreground">
              Enter your details to get started
            </Text>
          </View>

          {error && (
            <View className="rounded-lg bg-destructive/10 p-3">
              <Text className="text-sm text-destructive">{error}</Text>
            </View>
          )}

          <View className="gap-4">
            <View className="flex-row gap-4">
              <View className="flex-1">
                <Input
                  label="First name"
                  placeholder="John"
                  value={firstName}
                  onChangeText={setFirstName}
                  textContentType="givenName"
                  autoComplete="given-name"
                />
              </View>
              <View className="flex-1">
                <Input
                  label="Last name"
                  placeholder="Doe"
                  value={lastName}
                  onChangeText={setLastName}
                  textContentType="familyName"
                  autoComplete="family-name"
                />
              </View>
            </View>
            <Input
              label="Email"
              placeholder="you@example.com"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              textContentType="emailAddress"
              autoComplete="email"
            />
            <Input
              label="Password"
              placeholder="Create a password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              textContentType="newPassword"
              autoComplete="new-password"
            />
          </View>

          <Pressable
            onPress={() => setAgreed(!agreed)}
            className="flex-row items-start gap-3"
          >
            <View
              className={`mt-0.5 h-5 w-5 items-center justify-center rounded border ${
                agreed
                  ? "border-primary bg-primary"
                  : "border-input bg-transparent"
              }`}
            >
              {agreed && (
                <Text className="text-xs text-primary-foreground">✓</Text>
              )}
            </View>
            <Text className="flex-1 text-sm text-muted-foreground">
              I agree to the Terms of Service and Privacy Policy
            </Text>
          </Pressable>

          <Button
            onPress={handleSignUp}
            loading={loading}
            disabled={!agreed}
          >
            Create account
          </Button>

          <View className="flex-row items-center justify-center gap-1">
            <Text className="text-sm text-muted-foreground">
              Already have an account?
            </Text>
            <Pressable onPress={() => router.replace("/(auth)/sign-in")}>
              <Text className="text-sm font-semibold text-primary">
                Sign in
              </Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
```

**Step 2: Commit**

```bash
git add apps/mobile/app/\(auth\)/sign-up.tsx
git commit -m "feat(mobile): add sign-up screen with name, email, password, and terms"
```

---

### Task 9: Create forgot password screen

**Files:**
- Create: `apps/mobile/app/(auth)/forgot-password.tsx`

**Step 1: Create forgot password screen**

```tsx
import { useState } from "react";
import {
  View,
  Text,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Pressable,
} from "react-native";
import { useRouter } from "expo-router";
import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { APP_NAME } from "@procraft/shared";

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleReset() {
    setError(null);
    setMessage(null);
    setLoading(true);

    if (!email) {
      setError("Email is required");
      setLoading(false);
      return;
    }

    const { error } = await supabase.auth.resetPasswordForEmail(email);

    setLoading(false);
    if (error) {
      setError(error.message);
    } else {
      // Same message regardless of whether email exists — prevents enumeration
      setMessage(
        "If an account exists with that email, you'll receive a reset link."
      );
    }
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      className="flex-1 bg-background"
    >
      <ScrollView
        contentContainerClassName="flex-1 justify-center px-6 py-12"
        keyboardShouldPersistTaps="handled"
      >
        <View className="gap-6">
          <View className="items-center gap-2">
            <Text className="text-lg font-bold text-foreground">
              {APP_NAME}
            </Text>
            <Text className="text-2xl font-bold text-foreground">
              Reset password
            </Text>
            <Text className="text-sm text-muted-foreground text-center">
              Enter your email and we'll send you a reset link
            </Text>
          </View>

          {error && (
            <View className="rounded-lg bg-destructive/10 p-3">
              <Text className="text-sm text-destructive">{error}</Text>
            </View>
          )}

          {message ? (
            <View className="rounded-lg bg-muted p-3">
              <Text className="text-sm text-muted-foreground text-center">
                {message}
              </Text>
            </View>
          ) : (
            <View className="gap-4">
              <Input
                label="Email"
                placeholder="you@example.com"
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                keyboardType="email-address"
                textContentType="emailAddress"
                autoComplete="email"
              />
              <Button onPress={handleReset} loading={loading}>
                Send reset link
              </Button>
            </View>
          )}

          <Pressable onPress={() => router.back()}>
            <Text className="text-center text-sm text-muted-foreground">
              Back to sign in
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
```

**Step 2: Commit**

```bash
git add apps/mobile/app/\(auth\)/forgot-password.tsx
git commit -m "feat(mobile): add forgot password screen"
```

---

### Task 10: Create verify email screen

**Files:**
- Create: `apps/mobile/app/(auth)/verify-email.tsx`

**Step 1: Create verify email screen**

```tsx
import { useState } from "react";
import { View, Text } from "react-native";
import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { APP_NAME } from "@procraft/shared";

export default function VerifyEmailScreen() {
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleResend() {
    setError(null);
    setMessage(null);
    setLoading(true);

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user?.email) {
      setError("No email found. Please sign up again.");
      setLoading(false);
      return;
    }

    const { error } = await supabase.auth.resend({
      type: "signup",
      email: user.email,
    });

    setLoading(false);
    if (error) {
      setError(error.message);
    } else {
      setMessage("Verification email sent. Check your inbox.");
    }
  }

  async function handleSignOut() {
    await supabase.auth.signOut();
    // AuthProvider will detect and root layout will redirect to landing
  }

  return (
    <View className="flex-1 items-center justify-center bg-background px-6">
      <View className="items-center gap-6 w-full max-w-sm">
        <Text className="text-lg font-bold text-foreground">{APP_NAME}</Text>

        <Text className="text-5xl">✉️</Text>

        <View className="items-center gap-2">
          <Text className="text-2xl font-bold text-foreground">
            Check your email
          </Text>
          <Text className="text-sm text-muted-foreground text-center">
            We sent you a verification link. Please check your email to confirm
            your account.
          </Text>
        </View>

        {error && (
          <View className="w-full rounded-lg bg-destructive/10 p-3">
            <Text className="text-sm text-destructive">{error}</Text>
          </View>
        )}

        {message && (
          <View className="w-full rounded-lg bg-muted p-3">
            <Text className="text-sm text-muted-foreground text-center">
              {message}
            </Text>
          </View>
        )}

        <View className="w-full gap-3">
          <Button onPress={handleResend} loading={loading} variant="outline">
            Resend verification email
          </Button>
          <Button onPress={handleSignOut} variant="ghost">
            Sign out
          </Button>
        </View>
      </View>
    </View>
  );
}
```

**Step 2: Commit**

```bash
git add apps/mobile/app/\(auth\)/verify-email.tsx
git commit -m "feat(mobile): add verify email screen"
```

---

### Task 11: Create authenticated app layout placeholder

**Files:**
- Create: `apps/mobile/app/(app)/_layout.tsx`
- Create: `apps/mobile/app/(app)/index.tsx`

**Step 1: Create app layout `app/(app)/_layout.tsx`**

```tsx
import { Redirect, Stack } from "expo-router";
import { useAuth } from "@/providers/auth-provider";
import { View, Text } from "react-native";

export default function AppLayout() {
  const { session, loading } = useAuth();

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <Text className="text-muted-foreground">Loading...</Text>
      </View>
    );
  }

  if (!session) {
    return <Redirect href="/" />;
  }

  return <Stack screenOptions={{ headerShown: false }} />;
}
```

**Step 2: Create placeholder dashboard `app/(app)/index.tsx`**

```tsx
import { View, Text } from "react-native";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/providers/auth-provider";
import { Button } from "@/components/ui/button";

export default function DashboardScreen() {
  const { user } = useAuth();

  return (
    <View className="flex-1 items-center justify-center bg-background px-6 gap-4">
      <Text className="text-2xl font-bold text-foreground">Dashboard</Text>
      <Text className="text-sm text-muted-foreground">
        Signed in as {user?.email}
      </Text>
      <Button
        variant="outline"
        onPress={() => supabase.auth.signOut()}
      >
        Sign out
      </Button>
    </View>
  );
}
```

**Step 3: Commit**

```bash
git add apps/mobile/app/\(app\)/
git commit -m "feat(mobile): add authenticated app layout with dashboard placeholder"
```

---

### Task 12: Wire up AuthProvider in root layout with route protection

**Files:**
- Modify: `apps/mobile/app/_layout.tsx`

**Step 1: Update root layout to wrap with AuthProvider**

Replace `apps/mobile/app/_layout.tsx`:

```tsx
import "../global.css";
import { useEffect } from "react";
import { Stack, useRouter, useSegments } from "expo-router";
import { AuthProvider, useAuth } from "@/providers/auth-provider";

function RouteGuard({ children }: { children: React.ReactNode }) {
  const { session, loading } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;

    const inAuthGroup = segments[0] === "(auth)";
    const inAppGroup = segments[0] === "(app)";

    if (!session && inAppGroup) {
      // Not signed in, trying to access protected route
      router.replace("/");
    } else if (session && (inAuthGroup || segments.length === 0)) {
      // Signed in, on auth or landing page — redirect to app
      router.replace("/(app)");
    }
  }, [session, loading, segments]);

  return <>{children}</>;
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <RouteGuard>
        <Stack screenOptions={{ headerShown: false }} />
      </RouteGuard>
    </AuthProvider>
  );
}
```

**Step 2: Commit**

```bash
git add apps/mobile/app/_layout.tsx
git commit -m "feat(mobile): add route protection with AuthProvider in root layout"
```

---

### Task 13: Verify the full flow works end-to-end

**Step 1: Start local Supabase**

```bash
npx supabase start
```

**Step 2: Start the mobile app**

```bash
npm run dev:mobile
```

**Step 3: Manual test checklist**

- [ ] Landing page shows with "Get Started" and "Sign In" buttons
- [ ] Tapping "Get Started" navigates to sign-up screen
- [ ] Tapping "Sign In" navigates to sign-in screen
- [ ] Sign-up form shows first name, last name, email, password, terms checkbox
- [ ] Sign-up with valid data navigates to verify email screen
- [ ] Sign-in form shows email and password
- [ ] "Forgot your password?" navigates to forgot password screen
- [ ] Forgot password shows email field and submits successfully
- [ ] After sign-in, redirects to dashboard placeholder
- [ ] Sign-out from dashboard returns to landing page
- [ ] NativeWind styles render correctly (colors, spacing, text)

**Step 4: Final commit**

```bash
git add -A
git commit -m "feat(mobile): complete auth flow with landing, sign-in, sign-up, forgot password, verify email"
```
