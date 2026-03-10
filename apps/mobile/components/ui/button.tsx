import { Pressable, Text, View, ActivityIndicator } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useThemeColor, type ThemeColor } from "@/hooks/use-theme-color";
import type { ReactNode } from "react";

type ButtonVariant = "default" | "outline" | "ghost" | "destructive";
type ButtonSize = "default" | "sm" | "lg";

type ButtonProps = {
  onPress?: () => void;
  disabled?: boolean;
  loading?: boolean;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: keyof typeof Feather.glyphMap;
  children: ReactNode;
  className?: string;
};

const variantStyles: Record<ButtonVariant, string> = {
  default: "bg-primary",
  outline: "border border-border bg-transparent",
  ghost: "bg-transparent",
  destructive: "bg-destructive",
};

const variantTextStyles: Record<ButtonVariant, string> = {
  default: "text-primary-foreground",
  outline: "text-foreground",
  ghost: "text-foreground",
  destructive: "text-destructive-foreground",
};

const sizeStyles: Record<ButtonSize, string> = {
  sm: "py-2 px-3",
  default: "py-3 px-4",
  lg: "py-4 px-6",
};

const sizeTextStyles: Record<ButtonSize, string> = {
  sm: "text-sm",
  default: "text-base",
  lg: "text-lg",
};

const iconSizes: Record<ButtonSize, number> = {
  sm: 16,
  default: 18,
  lg: 20,
};

// Maps variant to the theme color token for spinner/icon
const variantColorTokens: Record<ButtonVariant, ThemeColor> = {
  default: "primary-foreground",
  outline: "foreground",
  ghost: "foreground",
  destructive: "destructive-foreground",
};

export function Button({
  onPress,
  disabled,
  loading,
  variant = "default",
  size = "default",
  icon,
  children,
  className = "",
}: ButtonProps) {
  const iconColor = useThemeColor(variantColorTokens[variant]);

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      className={`flex-row items-center justify-center gap-2 rounded-lg active:opacity-80 ${variantStyles[variant]} ${sizeStyles[size]} ${
        disabled || loading ? "opacity-50" : ""
      } ${className}`}
    >
      {loading ? (
        <ActivityIndicator color={iconColor} size="small" />
      ) : (
        <>
          {icon && (
            <Feather name={icon} size={iconSizes[size]} color={iconColor} />
          )}
          {typeof children === "string" ? (
            <Text
              className={`font-semibold ${variantTextStyles[variant]} ${sizeTextStyles[size]}`}
            >
              {children}
            </Text>
          ) : (
            children
          )}
        </>
      )}
    </Pressable>
  );
}
