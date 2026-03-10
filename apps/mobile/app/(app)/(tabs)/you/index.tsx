import { useState, useEffect, useCallback } from "react";
import { View, Text, Pressable } from "react-native";
import { useRouter } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { useAuth } from "@/providers/auth-provider";
import { supabase } from "@/lib/supabase";
import { useThemeColor } from "@/hooks/use-theme-color";
import { ScreenLayout } from "@/components/ui/screen-layout";
import { PageHeader } from "@/components/ui/page-header";
import { Avatar } from "@/components/ui/avatar";
import { SectionHeader } from "@/components/ui/section-header";
import { SettingsRow } from "@/components/ui/settings-row";
import { SettingsGroup } from "@/components/ui/settings-group";
import { Badge } from "@/components/ui/badge";

export default function YouScreen() {
  const { user, profile, signOut } = useAuth();
  const router = useRouter();
  const mutedFg = useThemeColor("muted-foreground");
  const destructiveColor = useThemeColor("destructive");
  const bgColor = useThemeColor("background");
  const fullName =
    [profile?.first_name, profile?.last_name].filter(Boolean).join(" ") ||
    "User";

  const [hasUnreadChangelog, setHasUnreadChangelog] = useState(false);

  const checkUnreadChangelog = useCallback(async () => {
    if (!user) return;

    const [{ data: profileData }, { data: blogSetting }] = await Promise.all([
      supabase
        .from("profiles")
        .select("updates_last_seen_at")
        .eq("id", user.id)
        .single(),
      supabase
        .from("app_settings")
        .select("value")
        .eq("key", "blog_enabled")
        .single(),
    ]);

    const lastSeen = profileData?.updates_last_seen_at;
    const isBlogEnabled = blogSetting?.value !== false;

    let changelogQuery = supabase
      .from("changelog_versions")
      .select("id", { count: "exact", head: true })
      .eq("status", "published");
    let announcementsQuery = supabase
      .from("announcements")
      .select("id", { count: "exact", head: true })
      .eq("status", "published");

    if (lastSeen) {
      changelogQuery = changelogQuery.gt("published_at", lastSeen);
      announcementsQuery = announcementsQuery.gt("published_at", lastSeen);
    }

    const queries: Promise<{ count: number | null }>[] = [
      changelogQuery,
      announcementsQuery,
    ];

    if (isBlogEnabled) {
      let blogQuery = supabase
        .from("blog_posts")
        .select("id", { count: "exact", head: true })
        .eq("status", "published");
      if (lastSeen) {
        blogQuery = blogQuery.gt("published_at", lastSeen);
      }
      queries.push(blogQuery);
    }

    const results = await Promise.all(queries);
    const total = results.reduce((sum, r) => sum + (r.count ?? 0), 0);
    setHasUnreadChangelog(total > 0);
  }, [user]);

  useEffect(() => {
    checkUnreadChangelog();
  }, [checkUnreadChangelog]);

  return (
    <ScreenLayout variant="grouped">
      <PageHeader title="You" />

      {/* Profile Header */}
      <View className="items-center px-6 pb-4 pt-2">
        {/* Avatar with edit button */}
        <Pressable
          onPress={() => router.push("/(app)/(tabs)/you/edit-profile")}
          className="active:opacity-80"
        >
          <Avatar
            firstName={profile?.first_name}
            lastName={profile?.last_name}
            imageUrl={profile?.avatar_url}
            size="xl"
          />
          <View className="absolute bottom-0 right-0 h-7 w-7 items-center justify-center rounded-full bg-foreground">
            <Feather name="edit-2" size={14} color={bgColor} />
          </View>
        </Pressable>

        {/* Name */}
        <Text className="mt-3 text-xl font-semibold text-foreground">
          {fullName}
        </Text>

        {/* Email + Role */}
        <View className="mt-1 flex-row items-center gap-2">
          <Text className="text-sm text-muted-foreground">{user?.email}</Text>
          {profile?.role === "admin" && <Badge>ADMIN</Badge>}
        </View>
      </View>

      {/* Account Section */}
      <SectionHeader title="Account" />
      <SettingsGroup>
        <SettingsRow
          icon="lock"
          label="Password"
          onPress={() => router.push("/(app)/(tabs)/you/password")}
        />
        <SettingsRow
          icon="shield"
          label="Security"
          onPress={() => router.push("/(app)/(tabs)/you/security")}
        />
        <SettingsRow
          icon="mail"
          label="Email"
          value={user?.email}
          onPress={() => router.push("/(app)/(tabs)/you/email")}
        />
        <SettingsRow
          icon="send"
          label="Invites"
          onPress={() => router.push("/(app)/(tabs)/you/invites")}
        />
      </SettingsGroup>

      {/* Preferences Section */}
      <SectionHeader title="Preferences" />
      <SettingsGroup>
        <SettingsRow
          icon="sun"
          label="Appearance"
          onPress={() => router.push("/(app)/(tabs)/you/appearance")}
        />
        <SettingsRow
          icon="bell"
          label="Notifications"
          onPress={() => router.push("/(app)/(tabs)/you/notifications")}
        />
      </SettingsGroup>

      {/* App Section */}
      <SectionHeader title="App" />
      <SettingsGroup>
        <SettingsRow
          icon="gift"
          label="What's New"
          badge={hasUnreadChangelog}
          onPress={() => {
            setHasUnreadChangelog(false);
            router.push("/(app)/(tabs)/you/changelog");
          }}
        />
        <SettingsRow
          icon="life-buoy"
          label="Support"
          onPress={() => router.push("/(app)/(tabs)/you/feedback")}
        />
      </SettingsGroup>

      {/* Admin Section (role-gated) */}
      {profile?.role === "admin" && (
        <>
          <SectionHeader title="Admin" />
          <SettingsGroup>
            <SettingsRow
              icon="shield"
              label="Dashboard"
              onPress={() =>
                router.push("/(app)/(tabs)/you/admin-dashboard")
              }
            />
            <SettingsRow
              icon="users"
              label="Users"
              onPress={() => router.push("/(app)/(tabs)/you/admin-users")}
            />
            <SettingsRow
              icon="settings"
              label="Settings"
              onPress={() => router.push("/(app)/(tabs)/you/admin-settings")}
            />
          </SettingsGroup>
        </>
      )}

      {/* Sign Out */}
      <Pressable
        onPress={signOut}
        className="mt-8 flex-row items-center justify-center gap-2 active:opacity-80"
      >
        <Feather name="log-out" size={20} color={destructiveColor} />
        <Text className="text-base font-medium text-destructive">Sign Out</Text>
      </Pressable>
    </ScreenLayout>
  );
}
