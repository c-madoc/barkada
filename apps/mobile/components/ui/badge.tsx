import { View, Text } from "react-native";

type BadgeVariant =
  | "default"
  | "secondary"
  | "destructive"
  | "success"
  | "warning"
  | "outline";

type BadgeProps = {
  variant?: BadgeVariant;
  children: string;
  className?: string;
};

const variantStyles: Record<BadgeVariant, string> = {
  default: "bg-primary",
  secondary: "bg-muted",
  destructive: "bg-destructive",
  success: "bg-success",
  warning: "bg-warning",
  outline: "border border-border bg-transparent",
};

const variantTextStyles: Record<BadgeVariant, string> = {
  default: "text-primary-foreground",
  secondary: "text-muted-foreground",
  destructive: "text-destructive-foreground",
  success: "text-success-foreground",
  warning: "text-warning-foreground",
  outline: "text-foreground",
};

export function Badge({
  variant = "default",
  children,
  className = "",
}: BadgeProps) {
  return (
    <View
      className={`rounded-full px-2.5 py-0.5 ${variantStyles[variant]} ${className}`}
    >
      <Text className={`text-xs font-medium ${variantTextStyles[variant]}`}>
        {children}
      </Text>
    </View>
  );
}
