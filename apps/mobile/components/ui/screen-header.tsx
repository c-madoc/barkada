import { View, Text, Pressable } from "react-native";
import { useRouter } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { useThemeColor } from "@/hooks/use-theme-color";

type ScreenHeaderProps = {
  title: string;
};

export function ScreenHeader({ title }: ScreenHeaderProps) {
  const router = useRouter();
  const foreground = useThemeColor("foreground");

  return (
    <View className="flex-row items-center gap-3 px-4 py-3">
      <Pressable onPress={() => router.back()} className="p-1 active:opacity-80">
        <Feather name="arrow-left" size={24} color={foreground} />
      </Pressable>
      <Text className="text-lg font-semibold text-foreground">{title}</Text>
    </View>
  );
}
