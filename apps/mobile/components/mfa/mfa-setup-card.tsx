import { useState, useEffect, useCallback } from "react";
import { View, Text, Alert, Platform, Pressable, ActivityIndicator } from "react-native";
import QRCode from "react-native-qrcode-svg";
import * as Clipboard from "expo-clipboard";
import { Feather } from "@expo/vector-icons";
import { useAuth } from "@/providers/auth-provider";
import { supabase } from "@/lib/supabase";
import { useThemeColor } from "@/hooks/use-theme-color";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type MfaState = "loading" | "disabled" | "enrolling" | "enabled";

type EnrollmentData = {
  factorId: string;
  qrUri: string;
  secret: string;
};

export function MfaSetupCard() {
  const { user } = useAuth();
  const mutedFg = useThemeColor("muted-foreground");

  const [state, setState] = useState<MfaState>("loading");
  const [enrollment, setEnrollment] = useState<EnrollmentData | null>(null);
  const [verifyCode, setVerifyCode] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [disabling, setDisabling] = useState(false);
  const [recoveryCount, setRecoveryCount] = useState(0);
  const [factorId, setFactorId] = useState<string | null>(null);

  const checkMfaStatus = useCallback(async () => {
    if (!user) return;

    setState("loading");

    try {
      const { data, error } = await supabase.auth.mfa.listFactors();
      if (error) {
        console.warn("Failed to list MFA factors:", error.message);
        setState("disabled");
        return;
      }

      const verifiedTotpFactor = data.totp.find(
        (f) => f.status === "verified"
      );

      if (verifiedTotpFactor) {
        setFactorId(verifiedTotpFactor.id);

        // Fetch recovery code count
        const { count } = await supabase
          .from("mfa_recovery_codes")
          .select("id", { count: "exact", head: true })
          .eq("user_id", user.id)
          .is("used_at", null);

        setRecoveryCount(count ?? 0);
        setState("enabled");
      } else {
        setState("disabled");
      }
    } catch {
      setState("disabled");
    }
  }, [user]);

  useEffect(() => {
    checkMfaStatus();
  }, [checkMfaStatus]);

  const handleEnroll = async () => {
    try {
      const { data, error } = await supabase.auth.mfa.enroll({
        factorType: "totp",
        friendlyName: "Authenticator App",
      });

      if (error) {
        Alert.alert("Error", error.message);
        return;
      }

      setEnrollment({
        factorId: data.id,
        qrUri: data.totp.uri,
        secret: data.totp.secret,
      });
      setVerifyCode("");
      setState("enrolling");
    } catch {
      Alert.alert("Error", "Failed to start 2FA enrollment.");
    }
  };

  const handleVerify = async () => {
    if (!enrollment || verifyCode.length !== 6) return;

    setVerifying(true);

    try {
      const { data: challengeData, error: challengeError } =
        await supabase.auth.mfa.challenge({
          factorId: enrollment.factorId,
        });

      if (challengeError) {
        Alert.alert("Error", challengeError.message);
        setVerifying(false);
        return;
      }

      const { error: verifyError } = await supabase.auth.mfa.verify({
        factorId: enrollment.factorId,
        challengeId: challengeData.id,
        code: verifyCode,
      });

      if (verifyError) {
        Alert.alert("Error", verifyError.message);
        setVerifying(false);
        return;
      }

      Alert.alert(
        "2FA Enabled",
        "Two-factor authentication is now active. Save your recovery codes in a safe place."
      );
      setEnrollment(null);
      setVerifyCode("");
      await checkMfaStatus();
    } catch {
      Alert.alert("Error", "Verification failed. Please try again.");
    } finally {
      setVerifying(false);
    }
  };

  const handleCancelEnroll = async () => {
    if (enrollment) {
      // Unenroll the pending factor
      await supabase.auth.mfa.unenroll({ factorId: enrollment.factorId });
    }
    setEnrollment(null);
    setVerifyCode("");
    setState("disabled");
  };

  const handleDisable = () => {
    if (Platform.OS === "ios") {
      Alert.prompt(
        "Disable 2FA",
        "Enter your authenticator code to confirm:",
        async (code) => {
          if (!code || code.length !== 6 || !factorId) return;
          await performDisable(code);
        },
        "plain-text",
        "",
        "number-pad"
      );
    } else {
      // Android: simple confirmation (no text input in Alert)
      Alert.alert(
        "Disable 2FA",
        "Are you sure you want to disable two-factor authentication?",
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Disable",
            style: "destructive",
            onPress: async () => {
              if (!factorId) return;
              await performDisableWithoutCode();
            },
          },
        ]
      );
    }
  };

  const performDisable = async (code: string) => {
    if (!factorId) return;

    setDisabling(true);

    try {
      const { data: challengeData, error: challengeError } =
        await supabase.auth.mfa.challenge({ factorId });

      if (challengeError) {
        Alert.alert("Error", challengeError.message);
        setDisabling(false);
        return;
      }

      const { error: verifyError } = await supabase.auth.mfa.verify({
        factorId,
        challengeId: challengeData.id,
        code,
      });

      if (verifyError) {
        Alert.alert("Error", verifyError.message);
        setDisabling(false);
        return;
      }

      const { error: unenrollError } = await supabase.auth.mfa.unenroll({
        factorId,
      });

      if (unenrollError) {
        Alert.alert("Error", unenrollError.message);
        setDisabling(false);
        return;
      }

      Alert.alert("2FA Disabled", "Two-factor authentication has been removed.");
      setFactorId(null);
      await checkMfaStatus();
    } catch {
      Alert.alert("Error", "Failed to disable 2FA.");
    } finally {
      setDisabling(false);
    }
  };

  const performDisableWithoutCode = async () => {
    if (!factorId) return;

    setDisabling(true);

    try {
      const { error: unenrollError } = await supabase.auth.mfa.unenroll({
        factorId,
      });

      if (unenrollError) {
        Alert.alert("Error", unenrollError.message);
        setDisabling(false);
        return;
      }

      Alert.alert("2FA Disabled", "Two-factor authentication has been removed.");
      setFactorId(null);
      await checkMfaStatus();
    } catch {
      Alert.alert("Error", "Failed to disable 2FA.");
    } finally {
      setDisabling(false);
    }
  };

  const handleCopySecret = async () => {
    if (!enrollment) return;
    await Clipboard.setStringAsync(enrollment.secret);
    Alert.alert("Copied", "Secret key copied to clipboard.");
  };

  // Loading state
  if (state === "loading") {
    return (
      <View className="px-6 pt-4">
        <Card>
          <CardContent className="items-center py-8">
            <ActivityIndicator color={mutedFg} />
          </CardContent>
        </Card>
      </View>
    );
  }

  // Enrolling state (QR code + verify)
  if (state === "enrolling" && enrollment) {
    return (
      <View className="px-6 pt-4">
        <Card>
          <CardContent className="gap-5">
            <Text className="text-base font-medium text-card-foreground">
              Set Up Two-Factor Authentication
            </Text>
            <Text className="text-sm text-muted-foreground">
              Scan the QR code below with your authenticator app (e.g. Google
              Authenticator, Authy), then enter the 6-digit code to verify.
            </Text>

            {/* QR Code */}
            <View className="items-center py-2">
              <QRCode value={enrollment.qrUri} size={200} />
            </View>

            {/* Secret key */}
            <View className="gap-1.5">
              <Text className="text-sm font-medium text-muted-foreground">
                Or enter this key manually:
              </Text>
              <Pressable
                onPress={handleCopySecret}
                className="flex-row items-center gap-2 rounded-lg border border-border bg-muted px-3 py-2.5 active:opacity-80"
              >
                <Text
                  className="flex-1 font-mono text-sm text-foreground"
                  selectable
                >
                  {enrollment.secret}
                </Text>
                <Feather name="copy" size={16} color={mutedFg} />
              </Pressable>
            </View>

            {/* Verify code input */}
            <Input
              label="Verification code"
              placeholder="Enter 6-digit code"
              value={verifyCode}
              onChangeText={(text) =>
                setVerifyCode(text.replace(/[^0-9]/g, "").slice(0, 6))
              }
              keyboardType="number-pad"
              maxLength={6}
            />

            {/* Actions */}
            <View className="gap-3">
              <Button
                onPress={handleVerify}
                loading={verifying}
                disabled={verifyCode.length !== 6}
              >
                Verify & Enable
              </Button>
              <Button variant="ghost" onPress={handleCancelEnroll}>
                Cancel
              </Button>
            </View>
          </CardContent>
        </Card>
      </View>
    );
  }

  // Enabled state
  if (state === "enabled") {
    return (
      <View className="px-6 pt-4">
        <Card>
          <CardContent className="gap-4">
            <View className="flex-row items-center justify-between">
              <Text className="text-base font-medium text-card-foreground">
                Two-Factor Authentication
              </Text>
              <Badge variant="success">Enabled</Badge>
            </View>

            <Text className="text-sm text-muted-foreground">
              Your account is protected with an authenticator app.
            </Text>

            {/* Recovery codes info */}
            <View className="flex-row items-center gap-3 rounded-lg border border-border px-3 py-3">
              <Feather name="key" size={18} color={mutedFg} />
              <View className="flex-1">
                <Text className="text-sm font-medium text-foreground">
                  Recovery Codes
                </Text>
                <Text className="text-xs text-muted-foreground">
                  {recoveryCount} of 10 remaining
                </Text>
              </View>
            </View>

            <Button
              variant="destructive"
              onPress={handleDisable}
              loading={disabling}
            >
              Disable 2FA
            </Button>
          </CardContent>
        </Card>
      </View>
    );
  }

  // Disabled state (default)
  return (
    <View className="px-6 pt-4">
      <Card>
        <CardContent className="gap-4">
          <Text className="text-base font-medium text-card-foreground">
            Two-Factor Authentication
          </Text>
          <Text className="text-sm text-muted-foreground">
            Add an extra layer of security to your account by requiring a code
            from your authenticator app when you sign in.
          </Text>
          <Button onPress={handleEnroll}>Enable 2FA</Button>
        </CardContent>
      </Card>
    </View>
  );
}
