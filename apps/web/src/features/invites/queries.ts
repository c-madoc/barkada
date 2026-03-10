"use server";

import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/features/auth/roles";

export async function getUserInvites() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { invites: [], stats: null };

  const [invitesResult, statsResult] = await Promise.all([
    supabase
      .from("invites")
      .select("*")
      .eq("invited_by", user.id)
      .order("created_at", { ascending: false }),
    supabase.rpc("get_invite_stats"),
  ]);

  return {
    invites: invitesResult.data ?? [],
    stats: statsResult.data,
  };
}

export async function getInviteCount(): Promise<number> {
  await requireAdmin();
  const supabase = await createClient();
  const { count, error } = await supabase
    .from("invites")
    .select("*", { count: "exact", head: true });
  if (error) {
    console.error("Failed to fetch invite count:", error.message);
    return 0;
  }
  return count ?? 0;
}

export async function getAdminInvites(params: {
  q?: string;
  status?: string;
  page?: string;
  per_page?: string;
}) {
  await requireAdmin();
  const supabase = await createClient();

  const page = Math.max(1, parseInt(params.page || "1", 10));
  const perPage = Math.min(50, Math.max(1, parseInt(params.per_page || "10", 10)));

  const { data, error } = await supabase.rpc("admin_get_invites", {
    search_query: params.q || null,
    status_filter: params.status || null,
    page_number: page,
    page_size: perPage,
  });

  if (error) {
    console.error("Failed to fetch admin invites:", error.message);
    return { invites: [], totalCount: 0, page };
  }

  const invites = data ?? [];
  const totalCount = invites.length > 0 ? Number(invites[0].total_count) : 0;

  return { invites, totalCount, page };
}
