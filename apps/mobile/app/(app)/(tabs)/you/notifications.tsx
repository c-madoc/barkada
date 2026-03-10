import { useState, useEffect } from "react";
import { View, Text, Alert, ActivityIndicator } from "react-native";
import { ScreenLayout } from "@/components/ui/screen-layout";
import { ScreenHeader } from "@/components/ui/screen-header";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { useThemeColor } from "@/hooks/use-theme-color";
import { useAuth } from "@/providers/auth-provider";
import { supabase } from "@/lib/supabase";

type NotificationPrefs = {
  product_updates: boolean;
  marketing: boolean;
  security_alerts: boolean;
};

const defaults: NotificationPrefs = {
  product_updates: true,
  marketing: true,
  security_alerts: true,
};

const notificationOptions: {
  key: keyof NotificationPrefs;
  label: string;
  description: string;
  locked?: boolean;
}[] = [
  {
    key: "product_updates",
    label: "Product updates",
    description: "News about product features and improvements",
  },
  {
    key: "marketing",
    label: "Marketing",
    description: "Promotional offers and announcements",
  },
  {
    key: "security_alerts",
    label: "Security alerts",
    description: "Important security notifications (always on)",
    locked: true,
  },
];

export default function NotificationsScreen() {
  const { user } = useAuth();
  const mutedFg = useThemeColor("muted-foreground");
  const [prefs, setPrefs] = useState<NotificationPrefs>(defaults);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    supabase
      .from("profiles")
      .select("notification_preferences")
      .eq("id", user.id)
      .single()
      .then(({ data }) => {
        if (data?.notification_preferences) {
          setPrefs({ ...defaults, ...data.notification_preferences });
        }
        setLoading(false);
      });
  }, [user]);

  async function handleToggle(key: keyof NotificationPrefs) {
    if (key === "security_alerts" || !user) return;
    const prev = { ...prefs };
    const updated = { ...prefs, [key]: !prefs[key] };
    setPrefs(updated);
    setSaving(key);

    const { error } = await supabase
      .from("profiles")
      .update({ notification_preferences: updated })
      .eq("id", user.id);

    if (error) {
      setPrefs(prev);
      Alert.alert("Error", "Failed to update preferences");
    }
    setSaving(null);
  }

  return (
    <ScreenLayout>
      <ScreenHeader title="Notifications" />
      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color={mutedFg} />
        </View>
      ) : (
        <View className="px-6 pt-4">
          <Text className="text-sm text-muted-foreground mb-4">
            Choose which notifications you receive.
          </Text>
          {notificationOptions.map((option, index) => (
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
                  checked={prefs[option.key]}
                  onCheckedChange={() => handleToggle(option.key)}
                  disabled={option.locked || saving === option.key}
                />
              </View>
            </View>
          ))}
        </View>
      )}
    </ScreenLayout>
  );
}
