import { View, Text } from "react-native";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { Button } from "@/components/ui/button";
import { APP_NAME } from "@procraft/shared";

export default function LandingScreen() {
  const router = useRouter();

  return (
    <View className="flex-1 bg-background px-6">
      <StatusBar style="auto" />
      <View className="flex-1 items-center justify-center gap-4">
        <Text className="text-4xl font-bold text-foreground">{APP_NAME}</Text>
        <Text className="text-base text-muted-foreground text-center">
          Your tagline goes here
        </Text>
      </View>
      <View className="gap-3 pb-12">
        <Button onPress={() => router.push("/(auth)/sign-up")}>
          Get Started
        </Button>
        <Button variant="outline" onPress={() => router.push("/(auth)/sign-in")}>
          Sign In
        </Button>
      </View>
    </View>
  );
}
