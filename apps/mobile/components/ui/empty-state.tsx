import { View, Text } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useThemeColor } from "@/hooks/use-theme-color";
import { Button } from "@/components/ui/button";

type EmptyStateProps = {
  icon: keyof typeof Feather.glyphMap;
  title: string;
  description?: string;
  action?: {
    label: string;
    onPress: () => void;
  };
  className?: string;
};

export function EmptyState({
  icon,
  title,
  description,
  action,
  className = "",
}: EmptyStateProps) {
  const mutedFg = useThemeColor("muted-foreground");

  return (
    <View className={`items-center justify-center gap-3 py-16 ${className}`}>
      <Feather name={icon} size={48} color={mutedFg} />
      <Text className="text-base font-medium text-foreground">{title}</Text>
      {description && (
        <Text className="text-sm text-muted-foreground text-center px-8">
          {description}
        </Text>
      )}
      {action && (
        <Button variant="outline" size="sm" onPress={action.onPress}>
          {action.label}
        </Button>
      )}
    </View>
  );
}
