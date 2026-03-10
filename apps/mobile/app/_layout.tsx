import "../global.css";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { Stack } from "expo-router";
import { vars, useColorScheme } from "nativewind";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { AuthProvider, useAuth } from "@/providers/auth-provider";

const themes = {
  light: vars({
    "--color-background": "255 255 255",
    "--color-foreground": "23 23 23",
    "--color-card": "255 255 255",
    "--color-card-foreground": "23 23 23",
    "--color-primary": "23 23 23",
    "--color-primary-foreground": "250 250 250",
    "--color-secondary": "245 245 245",
    "--color-secondary-foreground": "23 23 23",
    "--color-muted": "245 245 245",
    "--color-muted-foreground": "115 115 115",
    "--color-accent": "245 245 245",
    "--color-accent-foreground": "23 23 23",
    "--color-destructive": "220 38 38",
    "--color-destructive-foreground": "255 255 255",
    "--color-border": "229 229 229",
    "--color-input": "229 229 229",
    "--color-ring": "23 23 23",
  }),
  dark: vars({
    "--color-background": "23 23 23",
    "--color-foreground": "250 250 250",
    "--color-card": "30 30 30",
    "--color-card-foreground": "250 250 250",
    "--color-primary": "250 250 250",
    "--color-primary-foreground": "23 23 23",
    "--color-secondary": "40 40 40",
    "--color-secondary-foreground": "250 250 250",
    "--color-muted": "40 40 40",
    "--color-muted-foreground": "163 163 163",
    "--color-accent": "40 40 40",
    "--color-accent-foreground": "250 250 250",
    "--color-destructive": "220 38 38",
    "--color-destructive-foreground": "255 255 255",
    "--color-border": "55 55 55",
    "--color-input": "55 55 55",
    "--color-ring": "212 212 212",
  }),
};

function RootNavigator() {
  const { session, loading } = useAuth();
  const { colorScheme, setColorScheme } = useColorScheme();
  const [themeLoaded, setThemeLoaded] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem("theme").then((stored) => {
      if (stored === "light" || stored === "dark") {
        setColorScheme(stored);
      }
      setThemeLoaded(true);
    });
  }, []);

  if (loading || !themeLoaded) {
    return null;
  }

  return (
    <View style={themes[colorScheme ?? "light"]} className="flex-1">
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Protected guard={!session}>
          <Stack.Screen name="index" />
          <Stack.Screen name="(auth)" />
        </Stack.Protected>

        <Stack.Protected guard={!!session}>
          <Stack.Screen name="(app)" />
        </Stack.Protected>
      </Stack>
    </View>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <AuthProvider>
        <RootNavigator />
      </AuthProvider>
    </GestureHandlerRootView>
  );
}
