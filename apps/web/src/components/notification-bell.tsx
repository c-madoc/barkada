"use client";

import { Bell, Shield, UserCog, Radio, Users, LifeBuoy, ArrowRight } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { useNotifications } from "@/features/notifications/use-notifications";
import { useRouter } from "next/navigation";
import type { NotificationType } from "@procraft/shared";

const typeConfig: Record<
  NotificationType,
  { icon: typeof Bell; bg: string; iconColor: string; border: string }
> = {
  security: {
    icon: Shield,
    bg: "bg-red-100 dark:bg-red-950",
    iconColor: "text-red-600 dark:text-red-400",
    border: "border-l-red-500",
  },
  admin: {
    icon: UserCog,
    bg: "bg-blue-100 dark:bg-blue-950",
    iconColor: "text-blue-600 dark:text-blue-400",
    border: "border-l-blue-500",
  },
  system: {
    icon: Radio,
    bg: "bg-gray-100 dark:bg-gray-800",
    iconColor: "text-gray-600 dark:text-gray-400",
    border: "border-l-gray-400",
  },
  social: {
    icon: Users,
    bg: "bg-green-100 dark:bg-green-950",
    iconColor: "text-green-600 dark:text-green-400",
    border: "border-l-green-500",
  },
  feedback: {
    icon: LifeBuoy,
    bg: "bg-purple-100 dark:bg-purple-950",
    iconColor: "text-purple-600 dark:text-purple-400",
    border: "border-l-purple-500",
  },
};

const defaultConfig = typeConfig.system;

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

export function NotificationBell({ userId }: { userId: string }) {
  const { notifications, unreadCount, loading, markAsRead, markAllAsRead } =
    useNotifications(userId);
  const router = useRouter();

  function handleMarkAsRead(notificationId: string, isRead: boolean) {
    if (!isRead) {
      markAsRead(notificationId);
    }
  }

  function handleNavigate(actionUrl: string) {
    router.push(actionUrl);
  }

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button className="relative flex h-10 w-10 items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-accent transition-colors">
          <Bell className="h-5 w-5" />
          {unreadCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-medium text-white">
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-80 p-0" align="end" collisionPadding={12}>
        <div className="flex items-center justify-between border-b px-4 py-3">
          <h4 className="text-sm font-semibold">Notifications</h4>
          {unreadCount > 0 && (
            <Button
              variant="ghost"
              size="sm"
              className="h-auto px-2 py-1 text-xs text-muted-foreground"
              onClick={() => markAllAsRead()}
            >
              Mark all as read
            </Button>
          )}
        </div>
        <div className="max-h-80 overflow-y-auto">
          {loading ? (
            <div className="px-4 py-8 text-center text-sm text-muted-foreground">
              Loading...
            </div>
          ) : notifications.length === 0 ? (
            <div className="px-4 py-8 text-center text-sm text-muted-foreground">
              No notifications yet
            </div>
          ) : (
            notifications.map((notification) => {
              const config = typeConfig[notification.type] ?? defaultConfig;
              const Icon = config.icon;
              return (
                <div
                  key={notification.id}
                  role="button"
                  className={`flex w-full items-start gap-3 border-l-2 px-4 py-3 text-left transition-colors ${!notification.is_read ? `${config.border} hover:bg-accent cursor-pointer` : "border-l-transparent opacity-60"}`}
                  onClick={() => handleMarkAsRead(notification.id, notification.is_read)}
                >
                  <div className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${config.bg}`}>
                    <Icon className={`h-4 w-4 ${config.iconColor}`} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className={`text-sm leading-tight ${!notification.is_read ? "font-semibold" : ""}`}>
                        {notification.title}
                      </p>
                      {!notification.is_read && (
                        <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-destructive" />
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground line-clamp-2">
                      {notification.body}
                    </p>
                    <div className="mt-1 flex items-center justify-between gap-2">
                      <p className="text-xs text-muted-foreground/70">
                        {timeAgo(notification.created_at)}
                      </p>
                      {notification.action_url && (
                        <button
                          className="flex items-center gap-1 text-xs text-primary hover:underline"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleNavigate(notification.action_url!);
                          }}
                        >
                          View
                          <ArrowRight className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
