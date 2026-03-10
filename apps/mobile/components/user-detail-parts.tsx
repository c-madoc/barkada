import { useCallback, useState } from "react";
import { View, Text, Pressable } from "react-native";
import * as Clipboard from "expo-clipboard";
import { Feather } from "@expo/vector-icons";
import { Badge } from "@/components/ui/badge";
import { useThemeColor } from "@/hooks/use-theme-color";
import type { UserActivity } from "@/components/user-detail-types";
import { relativeTime, getCategoryIcon } from "@/components/user-detail-types";

// ---------------------------------------------------------------------------
// Badges
// ---------------------------------------------------------------------------

export function RoleBadge({ role }: { role: string }) {
  return (
    <Badge variant={role === "admin" ? "default" : "secondary"}>
      {role}
    </Badge>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const variant =
    status === "suspended"
      ? "destructive"
      : status === "inactive"
        ? "warning"
        : "success";
  return <Badge variant={variant}>{status}</Badge>;
}

// ---------------------------------------------------------------------------
// Info row (with optional copy)
// ---------------------------------------------------------------------------

export function InfoRow({
  label,
  value,
  copyable,
}: {
  label: string;
  value: string;
  copyable?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const mutedFg = useThemeColor("muted-foreground");
  const successColor = useThemeColor("success");

  const handleCopy = useCallback(async () => {
    await Clipboard.setStringAsync(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }, [value]);

  return (
    <View className="flex-row items-center justify-between py-2">
      <Text className="text-sm text-muted-foreground">{label}</Text>
      <View className="flex-row items-center gap-1.5">
        <Text
          className="text-sm text-foreground"
          numberOfLines={1}
          style={{ maxWidth: 200 }}
        >
          {value}
        </Text>
        {copyable && (
          <Pressable onPress={handleCopy} hitSlop={8} className="active:opacity-80">
            <Feather
              name={copied ? "check" : "copy"}
              size={14}
              color={copied ? successColor : mutedFg}
            />
          </Pressable>
        )}
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Activity item
// ---------------------------------------------------------------------------

export function ActivityItem({ item }: { item: UserActivity }) {
  const mutedFg = useThemeColor("muted-foreground");

  return (
    <View className="flex-row items-start gap-3 py-2">
      <Feather
        name={getCategoryIcon(item.category)}
        size={16}
        color={mutedFg}
        style={{ marginTop: 2 }}
      />
      <View className="flex-1">
        <Text className="text-sm text-foreground" numberOfLines={2}>
          {item.description || item.action}
        </Text>
        <View className="flex-row items-center gap-2 mt-0.5">
          <Text className="text-xs text-muted-foreground">
            {relativeTime(item.created_at)}
          </Text>
          {item.actor_name && (
            <Text className="text-xs text-muted-foreground">
              by {item.actor_name}
            </Text>
          )}
          {item.ip_address && (
            <Text className="text-xs text-muted-foreground">
              {item.ip_address}
            </Text>
          )}
        </View>
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Action button
// ---------------------------------------------------------------------------

export function ActionButton({
  icon,
  label,
  onPress,
  disabled,
  destructive,
}: {
  icon: React.ComponentProps<typeof Feather>["name"];
  label: string;
  onPress: () => void;
  disabled?: boolean;
  destructive?: boolean;
}) {
  const foreground = useThemeColor("foreground");
  const destructiveColor = useThemeColor("destructive");

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      className="flex-row items-center p-3 rounded-lg bg-card border border-border active:opacity-80"
      style={disabled ? { opacity: 0.4 } : undefined}
    >
      <Feather
        name={icon}
        size={18}
        color={destructive ? destructiveColor : foreground}
      />
      <Text
        className={`ml-3 text-base ${destructive ? "text-destructive" : "text-foreground"}`}
      >
        {label}
      </Text>
    </Pressable>
  );
}
