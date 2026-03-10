import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/features/auth/roles";
import { APP_SETTINGS_DEFAULTS } from "./settings-defaults";
import type { AdminUser, AdminUserDetail, UserActivity, UserSearchParams, PaginationInfo } from "./types";

export async function getAppSettings(
  keys?: string[]
): Promise<Record<string, unknown>> {
  await requireAdmin();
  const supabase = await createClient();

  let query = supabase.from("app_settings").select("key, value");
  if (keys) {
    query = query.in("key", keys);
  }

  const { data, error } = await query;

  if (error) {
    console.error("Failed to fetch app settings:", error.message);
    return keys
      ? Object.fromEntries(keys.map((k) => [k, APP_SETTINGS_DEFAULTS[k]]))
      : { ...APP_SETTINGS_DEFAULTS };
  }

  const dbValues = Object.fromEntries(
    (data ?? []).map((row) => [row.key, row.value])
  );

  const relevantDefaults = keys
    ? Object.fromEntries(keys.map((k) => [k, APP_SETTINGS_DEFAULTS[k]]))
    : { ...APP_SETTINGS_DEFAULTS };

  return { ...relevantDefaults, ...dbValues };
}

// Helper to compute date range from preset
function getDateRange(joined: string): { after: string | null; before: string | null } {
  if (!joined || joined === "all") return { after: null, before: null };
  const now = new Date();
  switch (joined) {
    case "7d":
      return { after: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString(), before: null };
    case "30d":
      return { after: new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString(), before: null };
    case "90d":
      return { after: new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000).toISOString(), before: null };
    default:
      return { after: null, before: null };
  }
}

export async function getUsers(params: UserSearchParams): Promise<{
  users: AdminUser[];
  pagination: PaginationInfo;
}> {
  await requireAdmin();
  const supabase = await createClient();

  const page = Math.max(1, parseInt(params.page || "1", 10));
  const perPage = Math.min(50, Math.max(1, parseInt(params.per_page || "10", 10)));
  const sortColumn = params.sort || "created_at";
  const sortOrder = params.order || "asc";

  const dateRange = params.joined === "custom"
    ? { after: params.joined_after || null, before: params.joined_before || null }
    : getDateRange(params.joined || "all");

  const { data, error } = await supabase.rpc("admin_get_users", {
    search_query: params.q || null,
    role_filter: params.role || null,
    status_filter: params.status || null,
    joined_after: dateRange.after,
    joined_before: dateRange.before,
    sort_column: sortColumn,
    sort_order: sortOrder,
    page_number: page,
    page_size: perPage,
    inactive_threshold_days: 30,
  });

  if (error) {
    console.error("Failed to fetch users:", error.message);
    return { users: [], pagination: { page, perPage, totalCount: 0, totalPages: 0 } };
  }

  const users = (data ?? []) as AdminUser[];
  const totalCount = users.length > 0 ? Number(users[0].total_count) : 0;

  return {
    users,
    pagination: {
      page,
      perPage,
      totalCount,
      totalPages: Math.ceil(totalCount / perPage),
    },
  };
}

export async function getUserCount(): Promise<number> {
  await requireAdmin();
  const supabase = await createClient();
  const { count, error } = await supabase
    .from("profiles")
    .select("*", { count: "exact", head: true });
  if (error) {
    console.error("Failed to fetch user count:", error.message);
    return 0;
  }
  return count ?? 0;
}

export async function getUserDetail(userId: string): Promise<AdminUserDetail | null> {
  await requireAdmin();
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("admin_get_user_detail", {
    user_id: userId,
  });

  if (error || !data || data.length === 0) {
    return null;
  }

  return data[0] as AdminUserDetail;
}

export async function getUserActivity(userId: string, offset = 0): Promise<UserActivity[]> {
  await requireAdmin();
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("admin_get_user_activity", {
    target_user_id: userId,
    activity_limit: 20,
    activity_offset: offset,
  });

  if (error) {
    console.error("Failed to fetch user activity:", error.message);
    return [];
  }

  return (data ?? []) as UserActivity[];
}
