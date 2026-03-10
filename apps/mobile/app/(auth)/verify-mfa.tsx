import { useState } from "react";
import {
  View,
  Text,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Pressable,
  Alert,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useThemeColor } from "@/hooks/use-theme-color";
import { APP_NAME } from "@procraft/shared";

export default function VerifyMfaScreen() {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [recoveryMode, setRecoveryMode] = useState(false);

  const iconColor = useThemeColor("muted-foreground");

  async function handleVerify() {
    setError(null);
    setLoading(true);

    try {
      const { data: factors, error: factorsError } =
        await supabase.auth.mfa.listFactors();

      if (factorsError) {
        setError(factorsError.message);
        setLoading(false);
        return;
      }

      const totpFactor = factors?.totp?.find((f) => f.status === "verified");

      if (!totpFactor) {
        setError("No verified TOTP factor found.");
        setLoading(false);
        return;
      }

      const { data: challenge, error: challengeError } =
        await supabase.auth.mfa.challenge({ factorId: totpFactor.id });

      if (challengeError) {
        setError(challengeError.message);
        setLoading(false);
        return;
      }

      const { error: verifyError } = await supabase.auth.mfa.verify({
        factorId: totpFactor.id,
        challengeId: challenge.id,
        code,
      });

      if (verifyError) {
        setError(verifyError.message);
        setLoading(false);
        return;
      }

      setLoading(false);
      // AuthProvider will detect the session state change and navigate automatically
    } catch (err) {
      setError("An unexpected error occurred. Please try again.");
      setLoading(false);
    }
  }

  function handleRecoveryToggle() {
    if (!recoveryMode) {
      Alert.alert(
        "Recovery Codes",
        "To use a recovery code, please sign in via the web app. Mobile recovery code support coming soon.",
        [{ text: "OK" }]
      );
    }
    setRecoveryMode(!recoveryMode);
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
            <View className="mb-2 h-16 w-16 items-center justify-center rounded-full bg-muted">
              <Feather name="shield" size={28} color={iconColor} />
            </View>
            <Text className="text-lg font-bold text-foreground">
              {APP_NAME}
            </Text>
            <Text className="text-2xl font-bold text-foreground">
              Verification required
            </Text>
            <Text className="text-center text-sm text-muted-foreground">
              Enter the 6-digit code from your authenticator app
            </Text>
          </View>

          {error && (
            <View className="rounded-lg bg-destructive/10 p-3">
              <Text className="text-sm text-destructive">{error}</Text>
            </View>
          )}

          <View className="gap-4">
            <Input
              label="Verification code"
              placeholder="000000"
              value={code}
              onChangeText={setCode}
              keyboardType="number-pad"
              maxLength={6}
              autoFocus
              textContentType="oneTimeCode"
              autoComplete="one-time-code"
            />
          </View>

          <Button onPress={handleVerify} loading={loading} disabled={code.length !== 6}>
            Verify
          </Button>

          <Pressable onPress={handleRecoveryToggle}>
            <Text className="text-center text-sm text-muted-foreground">
              Use a recovery code instead
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
