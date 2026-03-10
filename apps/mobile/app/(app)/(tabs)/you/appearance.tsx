import { View, Text, Pressable } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useColorScheme } from "nativewind";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { ScreenLayout } from "@/components/ui/screen-layout";
import { ScreenHeader } from "@/components/ui/screen-header";
import { useThemeColor } from "@/hooks/use-theme-color";
import { useState, useEffect } from "react";

type ThemeOption = "light" | "dark" | "system";

const options: { value: ThemeOption; label: string; description: string; icon: keyof typeof Feather.glyphMap }[] = [
  { value: "light", label: "Light", description: "Always use light theme", icon: "sun" },
  { value: "dark", label: "Dark", description: "Always use dark theme", icon: "moon" },
  { value: "system", label: "System", description: "Match your device settings", icon: "smartphone" },
];

export default function AppearanceScreen() {
  const { setColorScheme } = useColorScheme();
  const [selected, setSelected] = useState<ThemeOption>("system");
  const foreground = useThemeColor("foreground");

  useEffect(() => {
    AsyncStorage.getItem("theme").then((stored) => {
      if (stored === "light" || stored === "dark" || stored === "system") {
        setSelected(stored);
      }
    });
  }, []);

  function handleSelect(value: ThemeOption) {
    setSelected(value);
    if (value === "light" || value === "dark") {
      setColorScheme(value);
    } else {
      const { Appearance } = require("react-native");
      setColorScheme(Appearance.getColorScheme() ?? "light");
    }
    AsyncStorage.setItem("theme", value);
  }

  return (
    <ScreenLayout>
      <ScreenHeader title="Appearance" />
      <View className="px-6 pt-4 gap-3">
        <Text className="text-sm text-muted-foreground mb-1">
          Choose how the app looks.
        </Text>

        {options.map((option) => {
          const isActive = selected === option.value;
          return (
            <Pressable
              key={option.value}
              onPress={() => handleSelect(option.value)}
              className={`flex-row items-center gap-4 rounded-lg border-2 p-4 active:opacity-80 ${
                isActive ? "border-primary bg-secondary" : "border-border"
              }`}
            >
              <Feather name={option.icon} size={22} color={foreground} />
              <View className="flex-1">
                <Text className="text-base font-medium text-foreground">
                  {option.label}
                </Text>
                <Text className="text-sm text-muted-foreground">
                  {option.description}
                </Text>
              </View>
              <View
                className={`h-5 w-5 rounded-full border-2 items-center justify-center ${
                  isActive ? "border-primary" : "border-border"
                }`}
              >
                {isActive && (
                  <View className="h-2.5 w-2.5 rounded-full bg-primary" />
                )}
              </View>
            </Pressable>
          );
        })}
      </View>
    </ScreenLayout>
  );
}
