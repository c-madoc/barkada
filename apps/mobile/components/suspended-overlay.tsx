import { View, Text, Pressable } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useThemeColor } from "@/hooks/use-theme-color";
import { useAuth } from "@/providers/auth-provider";
import { APP_NAME } from "@procraft/shared";

interface SuspendedOverlayProps {
  reason?: string | null;
}

export function SuspendedOverlay({ reason }: SuspendedOverlayProps) {
  const { signOut } = useAuth();
  const destructiveColor = useThemeColor("destructive");
  const mutedForegroundColor = useThemeColor("muted-foreground");

  return (
    <View className="absolute inset-0 z-50 flex-1 items-center justify-center bg-background px-6">
      <View className="w-full max-w-sm items-center gap-6">
        <View className="size-16 items-center justify-center rounded-full bg-destructive/10">
          <Feather name="shield-off" size={32} color={destructiveColor} />
        </View>

        <View className="items-center gap-2">
          <Text className="text-3xl font-bold text-foreground">
            Account Suspended
          </Text>
          <Text className="text-center text-sm text-muted-foreground">
            Your {APP_NAME} account has been suspended. You won't be able to
            access any features until your account is reactivated.
          </Text>
        </View>

        {reason ? (
          <View className="w-full rounded-lg border border-border bg-muted/50 p-4">
            <Text className="mb-1 text-sm font-medium text-muted-foreground">
              Reason
            </Text>
            <Text className="text-sm text-foreground">{reason}</Text>
          </View>
        ) : null}

        <Text className="text-center text-sm text-muted-foreground">
          If you believe this is a mistake, please contact an administrator.
        </Text>

        <Pressable
          onPress={signOut}
          className="flex-row items-center justify-center gap-2 rounded-lg border border-border px-6 py-3 active:opacity-80"
        >
          <Feather name="log-out" size={18} color={mutedForegroundColor} />
          <Text className="text-sm font-medium text-foreground">Sign Out</Text>
        </Pressable>
      </View>
    </View>
  );
}
