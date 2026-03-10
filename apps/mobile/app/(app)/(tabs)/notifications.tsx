import { Text, SectionList, Pressable, RefreshControl, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useNotificationContext } from "@/providers/notification-provider";
import { useThemeColor, type ThemeColor } from "@/hooks/use-theme-color";
import { ScreenLayout } from "@/components/ui/screen-layout";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { SectionHeader } from "@/components/ui/section-header";
import { Separator } from "@/components/ui/separator";
import type { Notification, NotificationType } from "@procraft/shared";

const typeIcons: Record<NotificationType, keyof typeof Feather.glyphMap> = {
  security: "shield",
  admin: "user-check",
  system: "radio",
  social: "users",
};

function timeAgo(dateStr: string): string {
  const seconds = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

type NotificationSection = {
  title: string;
  data: Notification[];
};

function groupByDate(notifications: Notification[]): NotificationSection[] {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterday = new Date(today.getTime() - 86_400_000);

  const groups: Record<string, Notification[]> = {
    Today: [],
    Yesterday: [],
    Earlier: [],
  };

  for (const n of notifications) {
    const created = new Date(n.created_at);
    if (created >= today) groups.Today.push(n);
    else if (created >= yesterday) groups.Yesterday.push(n);
    else groups.Earlier.push(n);
  }

  return Object.entries(groups)
    .filter(([, items]) => items.length > 0)
    .map(([title, data]) => ({ title, data }));
}

const typeColors: Record<
  NotificationType,
  { bg: string; iconColor: string; borderColor: string }
> = {
  security: { bg: "bg-destructive/8", iconColor: "destructive", borderColor: "border-destructive" },
  admin: { bg: "bg-info/8", iconColor: "info", borderColor: "border-info" },
  system: { bg: "bg-muted/80", iconColor: "muted-foreground", borderColor: "border-muted-foreground" },
  social: { bg: "bg-success/8", iconColor: "success", borderColor: "border-success" },
};

function NotificationRow({
  notification,
  onPress,
}: {
  notification: Notification;
  onPress: () => void;
}) {
  const colors = typeColors[notification.type] ?? typeColors.system;
  const iconColor = useThemeColor(colors.iconColor as ThemeColor);
  const iconName = typeIcons[notification.type] ?? "bell";

  const isUnread = !notification.is_read;

  return (
    <Pressable
      className={`flex-row items-start gap-3 px-4 py-3 active:opacity-80 ${
        isUnread ? `border-l-2 ${colors.borderColor}` : "border-l-2 border-transparent opacity-60"
      }`}
      onPress={onPress}
    >
      <View
        className={`mt-0.5 h-8 w-8 items-center justify-center rounded-full ${colors.bg}`}
      >
        <Feather name={iconName} size={16} color={iconColor} />
      </View>
      <View className="flex-1">
        <View className="flex-row items-start justify-between gap-2">
          <Text
            className={`flex-1 text-sm leading-tight text-foreground ${
              isUnread ? "font-semibold" : ""
            }`}
            numberOfLines={1}
          >
            {notification.title}
          </Text>
          <Text className="text-xs text-muted-foreground/70">
            {timeAgo(notification.created_at)}
          </Text>
        </View>
        <Text className="mt-0.5 text-xs text-muted-foreground" numberOfLines={2}>
          {notification.body}
        </Text>
      </View>
    </Pressable>
  );
}

export default function NotificationsScreen() {
  const { notifications, unreadCount, loading, markAsRead, markAllAsRead, refetch } =
    useNotificationContext();

  function handlePress(notification: Notification) {
    markAsRead(notification.id);
  }

  const rightAction = unreadCount > 0 ? (
    <Pressable onPress={() => markAllAsRead()} className="active:opacity-80">
      <Text className="text-sm font-medium text-primary">Mark all read</Text>
    </Pressable>
  ) : undefined;

  const sections = groupByDate(notifications);

  return (
    <ScreenLayout scroll={false} variant="grouped">
      <PageHeader title="Notifications" rightAction={rightAction} />
      <SectionList
        sections={sections}
        keyExtractor={(item) => item.id}
        renderSectionHeader={({ section: { title } }) => (
          <SectionHeader title={title} />
        )}
        renderItem={({ item, index, section }) => {
          const isFirst = index === 0;
          const isLast = index === section.data.length - 1;

          return (
            <View
              className={`mx-5 overflow-hidden bg-card ${isFirst ? "rounded-t-xl" : ""} ${isLast ? "rounded-b-xl" : ""}`}
            >
              {index > 0 && <Separator inset />}
              <NotificationRow
                notification={item}
                onPress={() => handlePress(item)}
              />
            </View>
          );
        }}
        refreshControl={
          <RefreshControl refreshing={loading} onRefresh={refetch} />
        }
        ListEmptyComponent={
          !loading ? (
            <EmptyState
              icon="bell"
              title="You're all caught up"
              description="No notifications right now"
            />
          ) : null
        }
        stickySectionHeadersEnabled={false}
        contentContainerStyle={{ paddingBottom: 32 }}
      />
    </ScreenLayout>
  );
}
