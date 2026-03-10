import { useState, useEffect, useCallback } from "react";
import {
  View,
  Text,
  Alert,
  ActivityIndicator,
  TextInput,
} from "react-native";
import { useLocalSearchParams } from "expo-router";
import { ScreenLayout } from "@/components/ui/screen-layout";
import { ScreenHeader } from "@/components/ui/screen-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useThemeColor } from "@/hooks/use-theme-color";
import { useAuth } from "@/providers/auth-provider";
import { supabase } from "@/lib/supabase";
import type {
  FeedbackTicket,
  FeedbackMessage,
  FeedbackCategory,
  FeedbackPriority,
  FeedbackStatus,
} from "@procraft/shared";

const categoryLabels: Record<FeedbackCategory, string> = {
  bug_report: "Bug Report",
  feature_request: "Feature Request",
  question: "Question",
  account_issue: "Account Issue",
};

const categoryVariants: Record<FeedbackCategory, "destructive" | "default" | "secondary" | "warning"> = {
  bug_report: "destructive",
  feature_request: "default",
  question: "secondary",
  account_issue: "warning",
};

const priorityLabels: Record<FeedbackPriority, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
  urgent: "Urgent",
};

const priorityVariants: Record<FeedbackPriority, "secondary" | "default" | "warning" | "destructive"> = {
  low: "secondary",
  medium: "default",
  high: "warning",
  urgent: "destructive",
};

const statusLabels: Record<FeedbackStatus, string> = {
  open: "Open",
  in_progress: "In Progress",
  resolved: "Resolved",
  closed: "Closed",
};

const statusVariants: Record<FeedbackStatus, "default" | "warning" | "success" | "secondary"> = {
  open: "default",
  in_progress: "warning",
  resolved: "success",
  closed: "secondary",
};

function relativeTime(dateStr: string): string {
  const now = new Date();
  const date = new Date(dateStr);
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return "just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;

  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatDate(dateStr: string): string {
  const date = new Date(dateStr);
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export default function FeedbackDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const mutedFg = useThemeColor("muted-foreground");
  const [ticket, setTicket] = useState<FeedbackTicket | null>(null);
  const [messages, setMessages] = useState<FeedbackMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [replyText, setReplyText] = useState("");
  const [sending, setSending] = useState(false);
  const [reopening, setReopening] = useState(false);

  const fetchData = useCallback(async () => {
    if (!id) return;

    const [ticketResult, messagesResult] = await Promise.all([
      supabase
        .from("feedback_tickets")
        .select("*")
        .eq("id", id)
        .single(),
      supabase
        .from("feedback_messages")
        .select("*")
        .eq("ticket_id", id)
        .eq("is_internal", false)
        .order("created_at", { ascending: true }),
    ]);

    if (ticketResult.data) {
      setTicket(ticketResult.data as FeedbackTicket);
    }
    if (messagesResult.data) {
      setMessages(messagesResult.data as FeedbackMessage[]);
    }

    setLoading(false);
  }, [id]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  async function handleSendReply() {
    if (!user || !id || !replyText.trim()) return;

    setSending(true);

    const { error } = await supabase.from("feedback_messages").insert({
      ticket_id: id,
      user_id: user.id,
      body: replyText.trim(),
      is_internal: false,
    });

    setSending(false);

    if (error) {
      Alert.alert("Error", error.message);
      return;
    }

    setReplyText("");
    fetchData();
  }

  async function handleReopen() {
    if (!id) return;

    setReopening(true);

    const { error } = await supabase
      .from("feedback_tickets")
      .update({ status: "open", resolved_at: null })
      .eq("id", id);

    setReopening(false);

    if (error) {
      Alert.alert("Error", error.message);
      return;
    }

    fetchData();
  }

  if (loading) {
    return (
      <ScreenLayout>
        <ScreenHeader title="Ticket" />
        <View className="flex-1 items-center justify-center py-16">
          <ActivityIndicator size="large" color={mutedFg} />
        </View>
      </ScreenLayout>
    );
  }

  if (!ticket) {
    return (
      <ScreenLayout>
        <ScreenHeader title="Ticket" />
        <View className="flex-1 items-center justify-center py-16">
          <Text className="text-sm text-muted-foreground">
            Ticket not found.
          </Text>
        </View>
      </ScreenLayout>
    );
  }

  return (
    <ScreenLayout hasForm>
      <ScreenHeader title="Ticket" />
      <View className="px-6 py-6 gap-6">
        {/* Header Section */}
        <View className="gap-3">
          <Text className="text-xl font-bold text-foreground">
            {ticket.subject}
          </Text>

          <View className="flex-row flex-wrap gap-1.5">
            <Badge variant={categoryVariants[ticket.category]}>
              {categoryLabels[ticket.category]}
            </Badge>
            <Badge variant={priorityVariants[ticket.priority]}>
              {priorityLabels[ticket.priority]}
            </Badge>
            <Badge variant={statusVariants[ticket.status]}>
              {statusLabels[ticket.status]}
            </Badge>
          </View>

          <Text className="text-xs text-muted-foreground">
            Created {formatDate(ticket.created_at)}
          </Text>
        </View>

        {/* Reopen Button */}
        {ticket.status === "resolved" && (
          <Button
            variant="outline"
            onPress={handleReopen}
            loading={reopening}
          >
            Reopen Ticket
          </Button>
        )}

        {/* Conversation Thread */}
        <View className="gap-3">
          {/* Original ticket body as first message */}
          <Card className="bg-muted/50">
            <View className="gap-1.5">
              <View className="flex-row items-center justify-between">
                <Text className="text-sm font-semibold text-foreground">
                  You
                </Text>
                <Text className="text-xs text-muted-foreground">
                  {relativeTime(ticket.created_at)}
                </Text>
              </View>
              <Text className="text-sm text-foreground leading-relaxed">
                {ticket.body}
              </Text>
            </View>
          </Card>

          {/* Messages */}
          {messages.map((message) => {
            const isUser = message.user_id === user?.id;
            return (
              <Card
                key={message.id}
                className={isUser ? "bg-muted/50" : "bg-card"}
              >
                <View className="gap-1.5">
                  <View className="flex-row items-center justify-between">
                    <Text className="text-sm font-semibold text-foreground">
                      {isUser ? "You" : "Support"}
                    </Text>
                    <Text className="text-xs text-muted-foreground">
                      {relativeTime(message.created_at)}
                    </Text>
                  </View>
                  <Text className="text-sm text-foreground leading-relaxed">
                    {message.body}
                  </Text>
                </View>
              </Card>
            );
          })}
        </View>

        {/* Reply Input (hide when ticket is closed) */}
        {ticket.status !== "closed" && (
          <View className="gap-3">
            <TextInput
              className="rounded-lg border border-input bg-transparent px-3 py-2.5 text-base text-foreground"
              placeholder="Type a reply..."
              placeholderTextColor={mutedFg}
              value={replyText}
              onChangeText={setReplyText}
              multiline
              numberOfLines={4}
              textAlignVertical="top"
              style={{ minHeight: 100 }}
            />
            <Button
              icon="send"
              onPress={handleSendReply}
              loading={sending}
              disabled={!replyText.trim()}
            >
              Send Reply
            </Button>
          </View>
        )}
      </View>
    </ScreenLayout>
  );
}
