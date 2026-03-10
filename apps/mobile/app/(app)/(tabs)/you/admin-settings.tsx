import { useState, useEffect } from "react";
import {
  View,
  Text,
  Alert,
  ActivityIndicator,
  Pressable,
} from "react-native";
import { ScreenLayout } from "@/components/ui/screen-layout";
import { ScreenHeader } from "@/components/ui/screen-header";
import { SectionHeader } from "@/components/ui/section-header";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { useThemeColor } from "@/hooks/use-theme-color";
import { useAuth } from "@/providers/auth-provider";
import { useAdminGuard } from "@/hooks/use-admin-guard";
import { supabase } from "@/lib/supabase";

type Settings = {
  app_name: string;
  app_tagline: string;
  default_user_role: string;
  maintenance_mode: boolean;
  allow_signups: boolean;
  enable_notifications: boolean;
  enable_avatars: boolean;
  require_email_verification: boolean;
  enable_cookie_consent: boolean;
};

const defaults: Settings = {
  app_name: "",
  app_tagline: "",
  default_user_role: "user",
  maintenance_mode: false,
  allow_signups: true,
  enable_notifications: true,
  enable_avatars: true,
  require_email_verification: true,
  enable_cookie_consent: false,
};

const featureOptions: {
  key: keyof Settings;
  label: string;
  description: string;
}[] = [
  { key: "allow_signups", label: "Allow signups", description: "Allow new users to create accounts" },
  { key: "enable_notifications", label: "Notifications", description: "Send email notifications to users" },
  { key: "enable_avatars", label: "User avatars", description: "Allow users to upload profile pictures" },
  { key: "require_email_verification", label: "Email verification", description: "Require users to verify their email" },
  { key: "enable_cookie_consent", label: "Cookie consent", description: "Show cookie consent banner" },
];

export default function AdminSettingsScreen() {
  useAdminGuard();
  const { user, profile } = useAuth();
  const mutedFg = useThemeColor("muted-foreground");
  const [settings, setSettings] = useState<Settings>(defaults);
  const [loading, setLoading] = useState(true);
  const [savingGeneral, setSavingGeneral] = useState(false);
  const [savingFeature, setSavingFeature] = useState<string | null>(null);

  useEffect(() => {
    if (profile?.role !== "admin") return;
    supabase
      .from("app_settings")
      .select("key, value")
      .then(({ data }) => {
        if (data) {
          const map = Object.fromEntries(data.map((r) => [r.key, r.value]));
          setSettings((prev) => ({ ...prev, ...map }));
        }
        setLoading(false);
      });
  }, [profile?.role]);

  async function handleSaveGeneral() {
    if (!user) return;
    setSavingGeneral(true);

    const entries = [
      { key: "app_name", value: settings.app_name },
      { key: "app_tagline", value: settings.app_tagline },
      { key: "default_user_role", value: settings.default_user_role },
      { key: "maintenance_mode", value: settings.maintenance_mode },
    ].map((e) => ({ ...e, updated_by: user.id }));

    const { error } = await supabase
      .from("app_settings")
      .upsert(entries, { onConflict: "key" });

    setSavingGeneral(false);
    if (error) Alert.alert("Error", error.message);
    else Alert.alert("Success", "Settings saved");
  }

  async function handleFeatureToggle(key: keyof Settings) {
    if (!user) return;
    const prev = { ...settings };
    const updated = { ...settings, [key]: !settings[key] };
    setSettings(updated);
    setSavingFeature(key);

    const { error } = await supabase
      .from("app_settings")
      .upsert(
        { key, value: updated[key], updated_by: user.id },
        { onConflict: "key" }
      );

    if (error) {
      setSettings(prev);
      Alert.alert("Error", "Failed to update setting");
    }
    setSavingFeature(null);
  }

  if (loading) {
    return (
      <ScreenLayout>
        <ScreenHeader title="Admin Settings" />
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color={mutedFg} />
        </View>
      </ScreenLayout>
    );
  }

  return (
    <ScreenLayout hasForm>
      <ScreenHeader title="Admin Settings" />

      {/* General Section */}
      <SectionHeader title="General" />
      <View className="px-6 gap-4">
        <Input
          label="App name"
          placeholder="Your app name"
          value={settings.app_name}
          onChangeText={(text) =>
            setSettings((prev) => ({ ...prev, app_name: text }))
          }
        />
        <Input
          label="Tagline"
          placeholder="A short description"
          value={settings.app_tagline}
          onChangeText={(text) =>
            setSettings((prev) => ({ ...prev, app_tagline: text }))
          }
        />

        <View className="gap-1.5">
          <Text className="text-sm font-medium text-foreground">
            Default user role
          </Text>
          <View className="flex-row rounded-lg border border-border overflow-hidden">
            {["user", "admin"].map((role) => (
              <Pressable
                key={role}
                onPress={() =>
                  setSettings((prev) => ({
                    ...prev,
                    default_user_role: role,
                  }))
                }
                className={`flex-1 py-2.5 items-center active:opacity-80 ${
                  settings.default_user_role === role
                    ? "bg-primary"
                    : "bg-transparent"
                }`}
              >
                <Text
                  className={`text-sm font-medium capitalize ${
                    settings.default_user_role === role
                      ? "text-primary-foreground"
                      : "text-foreground"
                  }`}
                >
                  {role}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        <View className="flex-row items-center justify-between py-2">
          <View className="flex-1 mr-4">
            <Text className="text-sm font-medium text-foreground">
              Maintenance mode
            </Text>
            <Text className="text-sm text-muted-foreground">
              Temporarily disable access for non-admin users
            </Text>
          </View>
          <Switch
            checked={settings.maintenance_mode}
            onCheckedChange={(val) =>
              setSettings((prev) => ({ ...prev, maintenance_mode: val }))
            }
          />
        </View>

        <Button onPress={handleSaveGeneral} loading={savingGeneral}>
          Save general settings
        </Button>
      </View>

      {/* Features Section */}
      <SectionHeader title="Features" />
      <View className="px-6">
        {featureOptions.map((option, index) => (
          <View key={option.key}>
            {index > 0 && <Separator />}
            <View className="flex-row items-center justify-between py-4">
              <View className="flex-1 mr-4">
                <Text className="text-base font-medium text-foreground">
                  {option.label}
                </Text>
                <Text className="text-sm text-muted-foreground">
                  {option.description}
                </Text>
              </View>
              <Switch
                checked={settings[option.key] as boolean}
                onCheckedChange={() => handleFeatureToggle(option.key)}
                disabled={savingFeature === option.key}
              />
            </View>
          </View>
        ))}
      </View>
    </ScreenLayout>
  );
}
