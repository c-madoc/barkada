import { useState } from "react";
import { View, Alert } from "react-native";
import { useRouter } from "expo-router";
import { ScreenLayout } from "@/components/ui/screen-layout";
import { ScreenHeader } from "@/components/ui/screen-header";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { supabase } from "@/lib/supabase";

export default function PasswordScreen() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [saving, setSaving] = useState(false);

  const tooShort = password.length > 0 && password.length < 8;
  const mismatch = confirmPassword.length > 0 && password !== confirmPassword;
  const isValid = password.length >= 8 && password === confirmPassword;

  async function handleUpdate() {
    setSaving(true);

    const { error } = await supabase.auth.updateUser({ password });

    setSaving(false);

    if (error) {
      Alert.alert("Error", error.message);
      return;
    }

    setPassword("");
    setConfirmPassword("");
    Alert.alert("Success", "Password updated");
    router.back();
  }

  return (
    <ScreenLayout hasForm>
      <ScreenHeader title="Password" />
      <View className="px-6 py-6 gap-4">
        <Input
          label="New password"
          placeholder="Minimum 8 characters"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          textContentType="newPassword"
          autoComplete="new-password"
          error={tooShort ? "Password must be at least 8 characters" : undefined}
        />
        <Input
          label="Confirm password"
          placeholder="Confirm your new password"
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          secureTextEntry
          textContentType="newPassword"
          autoComplete="new-password"
          error={mismatch ? "Passwords do not match" : undefined}
        />
        <Button
          className="mt-6"
          onPress={handleUpdate}
          loading={saving}
          disabled={!isValid}
        >
          Update password
        </Button>
      </View>
    </ScreenLayout>
  );
}
