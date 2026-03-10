import { task, logger } from "@trigger.dev/sdk";
import { Expo, type ExpoPushMessage } from "expo-server-sdk";
import { createClient } from "@supabase/supabase-js";

const expo = new Expo();

// Use service role key for server-side operations
const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

interface PushNotificationPayload {
  notification_id: string;
  user_id: string;
}

export const sendPushNotificationTask = task({
  id: "send-push-notification",
  retry: {
    maxAttempts: 3,
    factor: 2,
    minTimeoutInMs: 1000,
    maxTimeoutInMs: 10000,
  },
  run: async (payload: PushNotificationPayload) => {
    // 1. Fetch the notification
    const { data: notification, error: notifError } = await supabase
      .from("notifications")
      .select("*")
      .eq("id", payload.notification_id)
      .single();

    if (notifError || !notification) {
      logger.error("Notification not found", { id: payload.notification_id });
      return { sent: 0 };
    }

    // 2. Check user preferences
    const { data: profile } = await supabase
      .from("profiles")
      .select("notification_preferences")
      .eq("id", payload.user_id)
      .single();

    const prefs = profile?.notification_preferences as Record<string, boolean> | null;

    // Map notification type to preference key
    const prefMap: Record<string, string> = {
      security: "security_alerts",
      admin: "product_updates",
      system: "product_updates",
    };

    const prefKey = prefMap[notification.type];
    if (prefKey && prefs && prefs[prefKey] === false) {
      logger.info("User opted out of this notification type", {
        type: notification.type,
        prefKey,
      });
      return { sent: 0, reason: "opted_out" };
    }

    // 3. Fetch push tokens
    const { data: tokens } = await supabase
      .from("push_tokens")
      .select("expo_push_token")
      .eq("user_id", payload.user_id);

    if (!tokens || tokens.length === 0) {
      logger.info("No push tokens for user", { userId: payload.user_id });
      return { sent: 0, reason: "no_tokens" };
    }

    // 4. Build and send push messages
    const messages: ExpoPushMessage[] = tokens
      .filter((t) => Expo.isExpoPushToken(t.expo_push_token))
      .map((t) => ({
        to: t.expo_push_token,
        title: notification.title,
        body: notification.body,
        data: {
          notification_id: notification.id,
          action_url: notification.action_url,
          type: notification.type,
        },
        sound: "default" as const,
      }));

    if (messages.length === 0) {
      logger.warn("No valid Expo push tokens");
      return { sent: 0, reason: "no_valid_tokens" };
    }

    const chunks = expo.chunkPushNotifications(messages);
    let sent = 0;

    for (const chunk of chunks) {
      const ticketChunk = await expo.sendPushNotificationsAsync(chunk);

      for (let i = 0; i < ticketChunk.length; i++) {
        const ticket = ticketChunk[i];
        if (ticket.status === "ok") {
          sent++;
        } else if (ticket.status === "error" && ticket.details?.error === "DeviceNotRegistered") {
          // Clean up invalid token
          const invalidToken = (chunk[i] as ExpoPushMessage).to as string;
          logger.info("Removing invalid push token", { token: invalidToken });
          await supabase
            .from("push_tokens")
            .delete()
            .eq("expo_push_token", invalidToken);
        }
      }
    }

    logger.info("Push notifications sent", { sent, total: messages.length });
    return { sent };
  },
});
