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
import { signInWithGoogle } from "@/lib/google-auth";

export default function SignInScreen() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleDevLogin() {
    setEmail("admin@app.com");
    setPassword("Tr!123123123");
    setError(null);
    setLoading(true);

    const { error } = await supabase.auth.signInWithPassword({
      email: "admin@app.com",
      password: "Tr!123123123",
    });

    if (error) {
      setLoading(false);
      setError(error.message);
      return;
    }

    // Check if MFA verification is needed
    const { data: aal } =
      await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aal && aal.currentLevel === "aal1" && aal.nextLevel === "aal2") {
      setLoading(false);
      router.push("/(auth)/verify-mfa");
      return;
    }

    setLoading(false);
  }

  async function handleSignIn() {
    setError(null);
    setLoading(true);

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      setLoading(false);
      setError(error.message);
      return;
    }

    // Check if MFA verification is needed
    const { data: aal } =
      await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aal && aal.currentLevel === "aal1" && aal.nextLevel === "aal2") {
      setLoading(false);
      router.push("/(auth)/verify-mfa");
      return;
    }

    setLoading(false);
    // AuthProvider will detect session change and root layout will redirect
  }

  async function handleGoogleSignIn() {
    setError(null);
    setLoading(true);
    const { error } = await signInWithGoogle();
    setLoading(false);
    if (error) {
      setError(error);
    }
    // AuthProvider will detect session change via onAuthStateChange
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

          {/* Google Sign-In */}
          <Button variant="outline" onPress={handleGoogleSignIn} disabled={loading}>
            Continue with Google
          </Button>

          <View className="flex-row items-center gap-3">
            <View className="flex-1 border-t border-border" />
            <Text className="text-xs uppercase text-muted-foreground">or</Text>
            <View className="flex-1 border-t border-border" />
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

          {__DEV__ && (
            <Pressable
              onPress={handleDevLogin}
              className="items-center justify-center rounded-lg border border-dashed border-muted-foreground/25 py-2"
            >
              <Text className="text-xs text-muted-foreground">Dev Login</Text>
            </Pressable>
          )}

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
