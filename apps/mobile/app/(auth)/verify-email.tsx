import { useState } from "react";
import { View, Text } from "react-native";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/providers/auth-provider";
import { Button } from "@/components/ui/button";
import { APP_NAME } from "@procraft/shared";

export default function VerifyEmailScreen() {
  const { signOut } = useAuth();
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
    await signOut();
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
