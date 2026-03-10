import { View, Text } from "react-native";
import type { ReactNode } from "react";

type PageHeaderProps = {
  title: string;
  subtitle?: string;
  rightAction?: ReactNode;
  className?: string;
};

export function PageHeader({
  title,
  subtitle,
  rightAction,
  className = "",
}: PageHeaderProps) {
  return (
    <View className={`px-6 pt-4 pb-2 ${className}`}>
      <View className="flex-row items-center justify-between">
        <Text className="text-3xl font-bold text-foreground">{title}</Text>
        {rightAction}
      </View>
      {subtitle && (
        <Text className="mt-1 text-sm text-muted-foreground">{subtitle}</Text>
      )}
    </View>
  );
}
