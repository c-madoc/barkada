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
import { Feather } from "@expo/vector-icons";
import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { APP_NAME } from "@procraft/shared";
import { useThemeColor } from "@/hooks/use-theme-color";

export function WaitlistForm() {
  const router = useRouter();
  const primaryFg = useThemeColor("primary-foreground");

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);

  async function handleJoinWaitlist() {
    if (!firstName.trim() || !lastName.trim() || !email.trim()) {
      setError("Please fill in all fields.");
      return;
    }

    setError(null);
    setLoading(true);

    const { error: insertError } = await supabase.from("waitlist").insert({
      email: email.toLowerCase().trim(),
      first_name: firstName.trim(),
      last_name: lastName.trim(),
    });

    setLoading(false);

    if (insertError) {
      // Handle unique constraint violation (email already on waitlist)
      if (
        insertError.code === "23505" ||
        insertError.message?.includes("duplicate") ||
        insertError.message?.includes("unique")
      ) {
        setError("You're already on the waitlist.");
      } else {
        setError(insertError.message ?? "Something went wrong. Please try again.");
      }
    } else {
      setSuccess(true);
    }
  }

  if (success) {
    return (
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        className="flex-1 bg-background"
      >
        <ScrollView
          contentContainerClassName="flex-1 justify-center px-6 py-12"
          keyboardShouldPersistTaps="handled"
        >
          <View className="items-center gap-4">
            <View className="h-12 w-12 items-center justify-center rounded-full bg-primary">
              <Feather name="check" size={24} color={primaryFg} />
            </View>
            <Text className="text-2xl font-bold text-foreground">
              You're on the list!
            </Text>
            <Text className="text-center text-sm text-muted-foreground">
              We'll send you an email when your spot is ready. Thanks for your
              interest in {APP_NAME}!
            </Text>
            <Pressable
              onPress={() => router.replace("/(auth)/sign-in")}
              className="mt-4"
            >
              <Text className="text-sm font-semibold text-primary">
                Back to sign in
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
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
              Join the Waitlist
            </Text>
            <Text className="text-center text-sm text-muted-foreground">
              {APP_NAME} is currently invite-only. Join the waitlist and we'll
              let you know when a spot opens up.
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
                  placeholder="Jane"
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
          </View>

          <Button onPress={handleJoinWaitlist} loading={loading}>
            Join Waitlist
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
