import { useState, useEffect } from "react";
import { View, Text, ActivityIndicator } from "react-native";
import { Feather } from "@expo/vector-icons";
import { ScreenLayout } from "@/components/ui/screen-layout";
import { ScreenHeader } from "@/components/ui/screen-header";
import { SectionHeader } from "@/components/ui/section-header";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useThemeColor } from "@/hooks/use-theme-color";
import { useAuth } from "@/providers/auth-provider";
import { useAdminGuard } from "@/hooks/use-admin-guard";
import { supabase } from "@/lib/supabase";

type Stats = {
  totalUsers: number;
  new7d: number;
  new30d: number;
  new90d: number;
};

type AppStatus = Record<string, boolean>;

function StatCard({
  label,
  value,
  icon,
}: {
  label: string;
  value: number;
  icon: keyof typeof Feather.glyphMap;
}) {
  const mutedFg = useThemeColor("muted-foreground");
  return (
    <Card className="flex-1">
      <CardContent>
        <Feather name={icon} size={18} color={mutedFg} />
        <Text className="text-2xl font-bold text-foreground mt-2">{value}</Text>
        <Text className="text-sm text-muted-foreground">{label}</Text>
      </CardContent>
    </Card>
  );
}

export default function AdminDashboardScreen() {
  useAdminGuard();
  const { profile } = useAuth();
  const mutedFg = useThemeColor("muted-foreground");
  const [stats, setStats] = useState<Stats | null>(null);
  const [appStatus, setAppStatus] = useState<AppStatus | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (profile?.role !== "admin") return;

    const now = Date.now();
    Promise.all([
      supabase.from("profiles").select("*", { count: "exact", head: true }),
      supabase
        .from("profiles")
        .select("*", { count: "exact", head: true })
        .gte("created_at", new Date(now - 7 * 86400000).toISOString()),
      supabase
        .from("profiles")
        .select("*", { count: "exact", head: true })
        .gte("created_at", new Date(now - 30 * 86400000).toISOString()),
      supabase
        .from("profiles")
        .select("*", { count: "exact", head: true })
        .gte("created_at", new Date(now - 90 * 86400000).toISOString()),
      supabase
        .from("app_settings")
        .select("key, value")
        .in("key", [
          "maintenance_mode",
          "allow_signups",
          "require_email_verification",
          "enable_notifications",
        ]),
    ]).then(([total, d7, d30, d90, settings]) => {
      setStats({
        totalUsers: total.count ?? 0,
        new7d: d7.count ?? 0,
        new30d: d30.count ?? 0,
        new90d: d90.count ?? 0,
      });
      const map: AppStatus = {};
      (settings.data ?? []).forEach((r) => {
        map[r.key] = r.value as boolean;
      });
      setAppStatus(map);
      setLoading(false);
    });
  }, [profile?.role]);

  return (
    <ScreenLayout>
      <ScreenHeader title="Admin Dashboard" />
      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color={mutedFg} />
        </View>
      ) : (
        <>
          <SectionHeader title="Users" />
          <View className="px-4 gap-3">
            <View className="flex-row gap-3">
              <StatCard label="Total Users" value={stats?.totalUsers ?? 0} icon="users" />
              <StatCard label="New (7 days)" value={stats?.new7d ?? 0} icon="trending-up" />
            </View>
            <View className="flex-row gap-3">
              <StatCard label="New (30 days)" value={stats?.new30d ?? 0} icon="trending-up" />
              <StatCard label="New (90 days)" value={stats?.new90d ?? 0} icon="trending-up" />
            </View>
          </View>

          <SectionHeader title="App Status" />
          <View className="border-y border-border">
            {[
              { key: "maintenance_mode", label: "Maintenance Mode", fallback: false },
              { key: "allow_signups", label: "Signups", fallback: true },
              { key: "require_email_verification", label: "Email Verification", fallback: true },
              { key: "enable_notifications", label: "Notifications", fallback: true },
            ].map((item, index) => {
              const enabled = appStatus?.[item.key] ?? item.fallback;
              return (
                <View
                  key={item.key}
                  className={`flex-row items-center justify-between px-4 py-3.5 bg-card ${
                    index > 0 ? "border-t border-border" : ""
                  }`}
                >
                  <Text className="text-base font-medium text-foreground">{item.label}</Text>
                  <Badge variant={enabled ? "default" : "secondary"}>
                    {enabled ? "On" : "Off"}
                  </Badge>
                </View>
              );
            })}
          </View>
        </>
      )}
    </ScreenLayout>
  );
}
