import { View, Text, TextInput, type TextInputProps } from "react-native";
import { useState } from "react";
import { useThemeColor } from "@/hooks/use-theme-color";

type InputProps = TextInputProps & {
  label?: string;
  error?: string;
};

export function Input({ label, error, className = "", ...props }: InputProps) {
  const [focused, setFocused] = useState(false);
  const placeholderColor = useThemeColor("muted-foreground");

  return (
    <View className="gap-1.5">
      {label && (
        <Text className="text-sm font-medium text-foreground">{label}</Text>
      )}
      <TextInput
        className={`rounded-lg border bg-transparent px-3 py-2.5 text-base text-foreground ${
          error
            ? "border-destructive"
            : focused
              ? "border-ring"
              : "border-input"
        } ${className}`}
        placeholderTextColor={placeholderColor}
        onFocus={(e) => {
          setFocused(true);
          props.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          props.onBlur?.(e);
        }}
        {...props}
      />
      {error && (
        <Text className="text-sm text-destructive">{error}</Text>
      )}
    </View>
  );
}
