import { useState, useEffect, useCallback } from "react";
import { View, Text, Alert, Pressable, ActivityIndicator } from "react-native";
import { ScreenLayout } from "@/components/ui/screen-layout";
import { ScreenHeader } from "@/components/ui/screen-header";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { SectionHeader } from "@/components/ui/section-header";
import { useThemeColor } from "@/hooks/use-theme-color";
import { useAuth } from "@/providers/auth-provider";
import { supabase } from "@/lib/supabase";

type Invite = {
  id: string;
  email: string;
  status: "pending" | "accepted" | "expired" | "revoked";
  created_at: string;
};

type InviteStats = {
  used: number;
  limit: number;
  remaining: number;
  period_days: number;
  accepted_total: number;
};

const STATUS_VARIANTS: Record<Invite["status"], "warning" | "success" | "secondary" | "destructive"> = {
  pending: "warning",
  accepted: "success",
  expired: "secondary",
  revoked: "destructive",
};

function formatDate(dateStr: string): string {
  const date = new Date(dateStr);
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export default function InvitesScreen() {
  const { user } = useAuth();
  const mutedFg = useThemeColor("muted-foreground");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [stats, setStats] = useState<InviteStats | null>(null);

  const fetchData = useCallback(async () => {
    if (!user) return;

    const [invitesResult, statsResult] = await Promise.all([
      supabase
        .from("invites")
        .select("*")
        .eq("invited_by", user.id)
        .order("created_at", { ascending: false }),
      supabase.rpc("get_invite_stats"),
    ]);

    if (invitesResult.data) {
      setInvites(invitesResult.data as Invite[]);
    }
    if (statsResult.data) {
      setStats(statsResult.data as InviteStats);
    }

    setLoading(false);
  }, [user]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  async function handleSend() {
    if (!email.trim()) return;
    setSending(true);

    const { data, error } = await supabase.rpc("create_invite", {
      p_email: email.trim().toLowerCase(),
      p_first_name: firstName.trim() || null,
      p_last_name: lastName.trim() || null,
    });

    if (error) {
      Alert.alert("Error", error.message);
      setSending(false);
      return;
    }

    const result = data as {
      error?: string;
      id?: string;
      token?: string;
      email?: string;
      expires_at?: string;
    };
    if (result.error) {
      Alert.alert("Error", result.error);
      setSending(false);
      return;
    }

    setSending(false);
    Alert.alert("Invite Sent", `An invite has been sent to ${email.trim()}.`);
    setFirstName("");
    setLastName("");
    setEmail("");
    fetchData();
  }

  function handleRevoke(invite: Invite) {
    Alert.alert(
      "Revoke Invite",
      `Revoke the invite sent to ${invite.email}?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Revoke",
          style: "destructive",
          onPress: async () => {
            const { error } = await supabase
              .from("invites")
              .update({ status: "revoked" })
              .eq("id", invite.id)
              .eq("status", "pending");

            if (error) {
              Alert.alert("Error", error.message);
              return;
            }

            fetchData();
          },
        },
      ]
    );
  }

  if (loading) {
    return (
      <ScreenLayout>
        <ScreenHeader title="Invites" />
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color={mutedFg} />
        </View>
      </ScreenLayout>
    );
  }

  return (
    <ScreenLayout hasForm>
      <ScreenHeader title="Invites" />
      <View className="px-6 py-6 gap-6">
        {/* Send Invite Form */}
        <View className="gap-4">
          <View className="flex-row gap-3">
            <View className="flex-1">
              <Input
                label="First name (optional)"
                placeholder="First name"
                value={firstName}
                onChangeText={setFirstName}
                textContentType="givenName"
              />
            </View>
            <View className="flex-1">
              <Input
                label="Last name (optional)"
                placeholder="Last name"
                value={lastName}
                onChangeText={setLastName}
                textContentType="familyName"
              />
            </View>
          </View>
          <Input
            label="Email address"
            placeholder="friend@example.com"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            textContentType="emailAddress"
          />
          <Button icon="send" onPress={handleSend} loading={sending} disabled={!email.trim()}>
            Send Invite
          </Button>
        </View>

        {/* Stats */}
        {stats && (
          <Card>
            <CardContent className="gap-2">
              <Text className="text-sm text-muted-foreground">
                {stats.remaining} of {stats.limit} invites remaining
              </Text>
              <Text className="text-sm text-muted-foreground">
                {stats.accepted_total}{" "}
                {stats.accepted_total === 1 ? "person" : "people"} joined from
                your invites
              </Text>
            </CardContent>
          </Card>
        )}

        {/* Sent Invites */}
        {invites.length > 0 && (
          <View>
            <SectionHeader title="Sent Invites" />
            <Card className="p-0 overflow-hidden">
              <CardContent>
                {invites.map((invite, index) => (
                  <Pressable
                    key={invite.id}
                    onLongPress={
                      invite.status === "pending"
                        ? () => handleRevoke(invite)
                        : undefined
                    }
                    className={`px-4 py-3 active:opacity-80 ${
                      index > 0 ? "border-t border-border" : ""
                    }`}
                  >
                    <View className="flex-row items-center justify-between">
                      <View className="flex-1 mr-3">
                        <Text
                          className="text-sm font-medium text-foreground"
                          numberOfLines={1}
                        >
                          {invite.email}
                        </Text>
                        <Text className="text-xs text-muted-foreground mt-0.5">
                          {formatDate(invite.created_at)}
                        </Text>
                      </View>
                      <View className="flex-row items-center gap-2">
                        <Badge variant={STATUS_VARIANTS[invite.status]}>
                          {invite.status}
                        </Badge>
                        {invite.status === "pending" && (
                          <Pressable
                            onPress={() => handleRevoke(invite)}
                            hitSlop={8}
                            className="active:opacity-80"
                          >
                            <Text className="text-xs text-destructive font-medium">
                              Revoke
                            </Text>
                          </Pressable>
                        )}
                      </View>
                    </View>
                  </Pressable>
                ))}
              </CardContent>
            </Card>
          </View>
        )}

        {invites.length === 0 && (
          <EmptyState
            icon="send"
            title="No invites sent yet"
            description="Invite friends to join the app"
          />
        )}
      </View>
    </ScreenLayout>
  );
}
