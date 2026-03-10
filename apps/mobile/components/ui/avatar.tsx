import { View, Text, Image } from "react-native";
import { resolveLocalUrl } from "@/lib/supabase";

type AvatarProps = {
  firstName?: string | null;
  lastName?: string | null;
  imageUrl?: string | null;
  size?: "sm" | "default" | "lg" | "xl";
};

const sizeStyles = {
  sm: "h-8 w-8",
  default: "h-12 w-12",
  lg: "h-20 w-20",
  xl: "h-24 w-24",
};

const textSizeStyles = {
  sm: "text-xs",
  default: "text-lg",
  lg: "text-2xl",
  xl: "text-3xl",
};

export function Avatar({ firstName, lastName, imageUrl, size = "default" }: AvatarProps) {
  const initials = [firstName?.[0], lastName?.[0]]
    .filter(Boolean)
    .join("")
    .toUpperCase() || "?";

  if (imageUrl) {
    // Resolve 127.0.0.1 to emulator-reachable host in dev
    const resolvedUrl = resolveLocalUrl(imageUrl);
    return (
      <Image
        source={{ uri: resolvedUrl }}
        className={`rounded-full ${sizeStyles[size]}`}
      />
    );
  }

  return (
    <View
      className={`items-center justify-center rounded-full bg-primary ${sizeStyles[size]}`}
    >
      <Text
        className={`font-semibold text-primary-foreground ${textSizeStyles[size]}`}
      >
        {initials}
      </Text>
    </View>
  );
}
