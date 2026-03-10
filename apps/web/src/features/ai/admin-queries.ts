"use server";

import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { requireAdmin } from "@/features/auth/roles";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface AIUsageSummary {
  totalCost: number;
  totalRequests: number;
  totalInputTokens: number;
  totalOutputTokens: number;
}

export interface AIUsageDailyPoint {
  date: string; // YYYY-MM-DD
  cost: number;
  requests: number;
}

export interface AIUsageByModel {
  model: string;
  provider: string;
  requests: number;
  cost: number;
}

export interface AIUsageByUser {
  userId: string;
  firstName: string | null;
  lastName: string | null;
  avatarUrl: string | null;
  email: string;
  requests: number;
  inputTokens: number;
  outputTokens: number;
  totalCost: number;
}

export type TimeRange = "24h" | "7d" | "30d" | "all";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function getStartDate(range: TimeRange): string | null {
  if (range === "all") return null;
  const now = new Date();
  switch (range) {
    case "24h":
      now.setHours(now.getHours() - 24);
      break;
    case "7d":
      now.setDate(now.getDate() - 7);
      break;
    case "30d":
      now.setDate(now.getDate() - 30);
      break;
  }
  return now.toISOString();
}

// ---------------------------------------------------------------------------
// Main query
// ---------------------------------------------------------------------------

export async function getAIUsageData(range: TimeRange = "30d") {
  await requireAdmin();
  const supabase = await createClient();
  const startDate = getStartDate(range);

  let query = supabase
    .from("ai_usage_log")
    .select(
      "id, user_id, provider, model, input_tokens, output_tokens, estimated_cost, created_at"
    )
    .order("created_at", { ascending: true });

  if (startDate) {
    query = query.gte("created_at", startDate);
  }

  const { data: rows, error } = await query;

  if (error) throw new Error(error.message);
  const records = rows ?? [];

  // -- Summary --
  const summary: AIUsageSummary = {
    totalCost: 0,
    totalRequests: records.length,
    totalInputTokens: 0,
    totalOutputTokens: 0,
  };
  for (const r of records) {
    summary.totalCost += Number(r.estimated_cost) || 0;
    summary.totalInputTokens += r.input_tokens ?? 0;
    summary.totalOutputTokens += r.output_tokens ?? 0;
  }

  // -- Daily cost chart data --
  const dailyMap = new Map<string, { cost: number; requests: number }>();
  for (const r of records) {
    const day = r.created_at.slice(0, 10);
    const entry = dailyMap.get(day) ?? { cost: 0, requests: 0 };
    entry.cost += Number(r.estimated_cost) || 0;
    entry.requests += 1;
    dailyMap.set(day, entry);
  }
  const dailyData: AIUsageDailyPoint[] = Array.from(dailyMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, v]) => ({ date, cost: v.cost, requests: v.requests }));

  // -- By model --
  const modelMap = new Map<
    string,
    { provider: string; requests: number; cost: number }
  >();
  for (const r of records) {
    const entry = modelMap.get(r.model) ?? {
      provider: r.provider,
      requests: 0,
      cost: 0,
    };
    entry.requests += 1;
    entry.cost += Number(r.estimated_cost) || 0;
    modelMap.set(r.model, entry);
  }
  const byModel: AIUsageByModel[] = Array.from(modelMap.entries())
    .map(([model, v]) => ({ model, ...v }))
    .sort((a, b) => b.cost - a.cost);

  // -- By user --
  const userIds = [
    ...new Set(records.map((r) => r.user_id).filter(Boolean)),
  ] as string[];
  const profileMap = new Map<
    string,
    {
      first_name: string | null;
      last_name: string | null;
      avatar_url: string | null;
      email: string;
    }
  >();

  if (userIds.length > 0) {
    // Profiles for names + avatars (admin RLS allows reading all)
    const { data: profiles } = await supabase
      .from("profiles")
      .select("id, first_name, last_name, avatar_url")
      .in("id", userIds);

    // Emails live in auth.users — need service client
    const serviceClient = createServiceClient();
    const emailMap = new Map<string, string>();
    for (const uid of userIds) {
      const { data } = await serviceClient.auth.admin.getUserById(uid);
      if (data?.user?.email) emailMap.set(uid, data.user.email);
    }

    for (const p of profiles ?? []) {
      profileMap.set(p.id, {
        first_name: p.first_name,
        last_name: p.last_name,
        avatar_url: p.avatar_url,
        email: emailMap.get(p.id) ?? p.id,
      });
    }
  }

  const userMap = new Map<
    string,
    {
      requests: number;
      inputTokens: number;
      outputTokens: number;
      totalCost: number;
    }
  >();
  for (const r of records) {
    if (!r.user_id) continue;
    const entry = userMap.get(r.user_id) ?? {
      requests: 0,
      inputTokens: 0,
      outputTokens: 0,
      totalCost: 0,
    };
    entry.requests += 1;
    entry.inputTokens += r.input_tokens ?? 0;
    entry.outputTokens += r.output_tokens ?? 0;
    entry.totalCost += Number(r.estimated_cost) || 0;
    userMap.set(r.user_id, entry);
  }
  const byUser: AIUsageByUser[] = Array.from(userMap.entries())
    .map(([userId, v]) => {
      const profile = profileMap.get(userId);
      return {
        userId,
        firstName: profile?.first_name ?? null,
        lastName: profile?.last_name ?? null,
        avatarUrl: profile?.avatar_url ?? null,
        email: profile?.email ?? userId,
        ...v,
      };
    })
    .sort((a, b) => b.totalCost - a.totalCost);

  return { summary, dailyData, byModel, byUser };
}
