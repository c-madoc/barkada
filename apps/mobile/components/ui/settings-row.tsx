import { Pressable, View, Text } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useThemeColor } from "@/hooks/use-theme-color";

type SettingsRowProps = {
  icon?: keyof typeof Feather.glyphMap;
  label: string;
  value?: string;
  badge?: boolean;
  onPress?: () => void;
  destructive?: boolean;
  showChevron?: boolean;
};

export function SettingsRow({
  icon,
  label,
  value,
  badge = false,
  onPress,
  destructive = false,
  showChevron = true,
}: SettingsRowProps) {
  const mutedFg = useThemeColor("muted-foreground");
  const destructiveColor = useThemeColor("destructive");

  return (
    <Pressable
      onPress={onPress}
      className="flex-row items-center px-4 py-4 active:opacity-80"
    >
      {icon && (
        <View className="mr-3">
          <Feather
            name={icon}
            size={20}
            color={destructive ? destructiveColor : mutedFg}
          />
        </View>
      )}
      <Text
        className={`flex-1 text-base font-medium ${
          destructive ? "text-destructive" : "text-foreground"
        }`}
      >
        {label}
      </Text>
      {badge && (
        <View className="mr-2 h-2.5 w-2.5 rounded-full bg-primary" />
      )}
      {value && (
        <Text className="mr-2 text-sm text-muted-foreground">{value}</Text>
      )}
      {showChevron && !destructive && (
        <Feather name="chevron-right" size={18} color={mutedFg} />
      )}
    </Pressable>
  );
}
