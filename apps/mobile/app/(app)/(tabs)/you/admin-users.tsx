import { useState, useEffect, useRef, useCallback } from "react";
import {
  View,
  Text,
  ActivityIndicator,
  FlatList,
  Pressable,
  TextInput,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import BottomSheet from "@gorhom/bottom-sheet";
import { ScreenLayout } from "@/components/ui/screen-layout";
import { ScreenHeader } from "@/components/ui/screen-header";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { UserDetailSheet } from "@/components/user-detail-sheet";
import { useThemeColor } from "@/hooks/use-theme-color";
import { useAuth } from "@/providers/auth-provider";
import { useAdminGuard } from "@/hooks/use-admin-guard";
import { supabase, resolveLocalUrl } from "@/lib/supabase";

type AdminUser = {
  id: string;
  first_name: string | null;
  last_name: string | null;
  email: string;
  avatar_url: string | null;
  role: string;
  status: string;
  created_at: string;
};

export default function AdminUsersScreen() {
  useAdminGuard();
  const { user, profile } = useAuth();
  const mutedFg = useThemeColor("muted-foreground");
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const searchTimeout = useRef<ReturnType<typeof setTimeout>>(undefined);
  const bottomSheetRef = useRef<BottomSheet>(null);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);

  const fetchUsers = useCallback(async (query?: string) => {
    setLoading(true);
    const { data, error } = await supabase.rpc("admin_get_users", {
      search_query: query || null,
      role_filter: null,
      status_filter: null,
      joined_after: null,
      joined_before: null,
      sort_column: "created_at",
      sort_order: "desc",
      page_number: 1,
      page_size: 50,
      inactive_threshold_days: 30,
    });
    if (!error && data) setUsers(data);
    setLoading(false);
  }, []);

  useEffect(() => {
    if (profile?.role === "admin") fetchUsers();
  }, [profile?.role, fetchUsers]);

  function handleSearch(text: string) {
    setSearch(text);
    clearTimeout(searchTimeout.current);
    searchTimeout.current = setTimeout(() => fetchUsers(text), 300);
  }

  function handleUserPress(targetUser: AdminUser) {
    setSelectedUserId(targetUser.id);
    bottomSheetRef.current?.snapToIndex(0);
  }

  function renderUser({ item }: { item: AdminUser }) {
    const isSelf = item.id === user?.id;
    return (
      <Pressable
        onPress={() => handleUserPress(item)}
        className="flex-row items-center px-4 py-3 bg-card border-b border-border active:opacity-80"
      >
        <Avatar firstName={item.first_name} lastName={item.last_name} imageUrl={item.avatar_url ? resolveLocalUrl(item.avatar_url) : null} size="sm" />
        <View className="flex-1 ml-3">
          <Text className="text-sm font-medium text-foreground">
            {[item.first_name, item.last_name].filter(Boolean).join(" ") || "No name"}
            {isSelf && " (you)"}
          </Text>
          <Text className="text-xs text-muted-foreground">{item.email}</Text>
        </View>
        <View className="items-end gap-1">
          <Badge variant={item.role === "admin" ? "default" : "secondary"}>
            {item.role}
          </Badge>
          {item.status === "suspended" && (
            <Badge variant="destructive">suspended</Badge>
          )}
        </View>
      </Pressable>
    );
  }

  return (
    <ScreenLayout scroll={false}>
      <ScreenHeader title="Users" />
      <View className="px-4 py-2">
        <View className="flex-row items-center rounded-lg border border-input bg-transparent px-3 py-2.5">
          <Feather name="search" size={18} color={mutedFg} />
          <TextInput
            className="flex-1 ml-2 text-base text-foreground"
            placeholder="Search users..."
            placeholderTextColor={mutedFg}
            value={search}
            onChangeText={handleSearch}
            autoCapitalize="none"
          />
        </View>
      </View>
      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color={mutedFg} />
        </View>
      ) : (
        <FlatList
          data={users}
          renderItem={renderUser}
          keyExtractor={(item) => item.id}
          ListEmptyComponent={
            <EmptyState icon="users" title="No users found" />
          }
        />
      )}
      <UserDetailSheet
        ref={bottomSheetRef}
        userId={selectedUserId}
        currentUserId={user?.id || ""}
        onChanged={() => fetchUsers(search)}
      />
    </ScreenLayout>
  );
}
