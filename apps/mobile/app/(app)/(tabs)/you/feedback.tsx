import { useState, useEffect, useCallback } from "react";
import { View, Text, Pressable, ActivityIndicator, RefreshControl, ScrollView } from "react-native";
import { useRouter } from "expo-router";
import { ScreenLayout } from "@/components/ui/screen-layout";
import { ScreenHeader } from "@/components/ui/screen-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { useThemeColor } from "@/hooks/use-theme-color";
import { useAuth } from "@/providers/auth-provider";
import { supabase } from "@/lib/supabase";
import type {
  FeedbackTicket,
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

export default function FeedbackScreen() {
  const { user } = useAuth();
  const router = useRouter();
  const mutedFg = useThemeColor("muted-foreground");
  const [tickets, setTickets] = useState<FeedbackTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchTickets = useCallback(async () => {
    if (!user) return;

    const { data } = await supabase
      .from("feedback_tickets")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });

    if (data) {
      setTickets(data as FeedbackTicket[]);
    }

    setLoading(false);
    setRefreshing(false);
  }, [user]);

  useEffect(() => {
    fetchTickets();
  }, [fetchTickets]);

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    fetchTickets();
  }, [fetchTickets]);

  if (loading) {
    return (
      <ScreenLayout>
        <ScreenHeader title="Support" />
        <View className="flex-1 items-center justify-center py-16">
          <ActivityIndicator size="large" color={mutedFg} />
        </View>
      </ScreenLayout>
    );
  }

  return (
    <ScreenLayout scroll={false}>
      <ScreenHeader title="Support" />
      <ScrollView
        className="flex-1"
        contentContainerClassName="pb-8"
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />
        }
      >
        <View className="px-6 pb-4">
          <Button
            icon="plus"
            onPress={() => router.push("/(app)/(tabs)/you/feedback-new")}
          >
            New Ticket
          </Button>
        </View>

        {tickets.length === 0 ? (
          <EmptyState
            icon="life-buoy"
            title="No tickets yet"
            description="Submit a ticket to get help from our support team."
            action={{
              label: "New Ticket",
              onPress: () => router.push("/(app)/(tabs)/you/feedback-new"),
            }}
          />
        ) : (
          <View className="px-6 gap-3 pb-4">
            {tickets.map((ticket) => (
              <Pressable
                key={ticket.id}
                onPress={() =>
                  router.push(`/(app)/(tabs)/you/feedback-detail?id=${ticket.id}`)
                }
                className="active:opacity-80"
              >
                <Card>
                  <View className="gap-2">
                    <Text
                      className="text-base font-medium text-foreground"
                      numberOfLines={1}
                    >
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

                    {ticket.body ? (
                      <Text
                        className="text-sm text-muted-foreground"
                        numberOfLines={2}
                      >
                        {ticket.body}
                      </Text>
                    ) : null}

                    <Text className="text-xs text-muted-foreground">
                      {relativeTime(ticket.created_at)}
                    </Text>
                  </View>
                </Card>
              </Pressable>
            ))}
          </View>
        )}
      </ScrollView>
    </ScreenLayout>
  );
}
