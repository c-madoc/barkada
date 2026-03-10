import { useState, useEffect } from "react";
import {
  View,
  Text,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Pressable,
  ActivityIndicator,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { APP_NAME } from "@procraft/shared";
import { signInWithGoogle } from "@/lib/google-auth";
import { WaitlistForm } from "@/components/waitlist-form";

export default function SignUpScreen() {
  const router = useRouter();
  const { invite, email: inviteEmail, first_name: inviteFirstName, last_name: inviteLastName } = useLocalSearchParams<{
    invite?: string;
    email?: string;
    first_name?: string;
    last_name?: string;
  }>();
  const isInvite = !!invite;

  const [signupsEnabled, setSignupsEnabled] = useState<boolean | null>(null);
  const [firstName, setFirstName] = useState(inviteFirstName ?? "");
  const [lastName, setLastName] = useState(inviteLastName ?? "");
  const [email, setEmail] = useState(inviteEmail ?? "");
  const [password, setPassword] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    // Initial fetch
    async function checkSignups() {
      const { data } = await supabase
        .from("app_settings")
        .select("value")
        .eq("key", "allow_signups")
        .single();
      // If the setting doesn't exist, default to signups enabled
      setSignupsEnabled(data?.value === true || data === null);
    }
    checkSignups();

    // Real-time subscription for changes
    const channel = supabase
      .channel(`allow-signups:${Date.now()}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "app_settings",
          filter: "key=eq.allow_signups",
        },
        (payload) => {
          const newValue = (payload.new as { value: boolean }).value;
          setSignupsEnabled(newValue === true);
        }
      )
      .subscribe((status, err) => {
        if (err) console.error("[allow-signups] Realtime error:", err);
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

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

  async function handleGoogleSignUp() {
    setError(null);
    setLoading(true);
    const { error } = await signInWithGoogle();
    if (error) {
      setLoading(false);
      setError(error);
      return;
    }
    // If there's an invite token, accept it after sign-in
    if (invite) {
      await supabase.rpc("accept_invite_by_token", { p_token: invite });
      // Best-effort — don't block on failure
    }
    setLoading(false);
    // AuthProvider will detect session change via onAuthStateChange
  }

  // Show waitlist form when signups are disabled and no invite token is present
  if (signupsEnabled === false && !isInvite) {
    return <WaitlistForm />;
  }

  // Show loading indicator while checking signup setting
  if (signupsEnabled === null) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator size="large" />
      </View>
    );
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

          {isInvite && (
            <View className="rounded-lg bg-primary/10 p-3">
              <Text className="text-sm font-medium text-primary">
                You've been invited! Create your account to get started.
              </Text>
            </View>
          )}

          {/* Google Sign-In */}
          <Button variant="outline" onPress={handleGoogleSignUp} disabled={loading}>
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
              editable={!isInvite}
              className={isInvite ? "opacity-60" : undefined}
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
