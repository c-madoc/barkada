import { View, Text } from "react-native";
import type { ReactNode } from "react";

type CardProps = {
  children: ReactNode;
  className?: string;
};

export function Card({ children, className = "" }: CardProps) {
  return (
    <View
      className={`rounded-xl border border-border bg-card p-4 ${className}`}
    >
      {children}
    </View>
  );
}

type CardHeaderProps = {
  title: string;
  description?: string;
  className?: string;
};

export function CardHeader({
  title,
  description,
  className = "",
}: CardHeaderProps) {
  return (
    <View className={`pb-3 ${className}`}>
      <Text className="text-base font-medium text-card-foreground">
        {title}
      </Text>
      {description && (
        <Text className="mt-0.5 text-sm text-muted-foreground">
          {description}
        </Text>
      )}
    </View>
  );
}

type CardContentProps = {
  children: ReactNode;
  className?: string;
};

export function CardContent({ children, className = "" }: CardContentProps) {
  return <View className={className}>{children}</View>;
}
