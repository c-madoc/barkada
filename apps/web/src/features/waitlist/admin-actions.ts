"use server";

import { revalidatePath } from "next/cache";
import { tasks } from "@trigger.dev/sdk";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/features/auth/roles";
import { logActivity } from "@/features/activity/helpers";
import type { WaitlistEntry } from "@procraft/shared";

// ---------------------------------------------------------------------------
// 1. getWaitlistCount
// ---------------------------------------------------------------------------

export async function getWaitlistCount(): Promise<number> {
  await requireAdmin();
  const supabase = await createClient();
  const { count, error } = await supabase
    .from("waitlist")
    .select("*", { count: "exact", head: true });
  if (error) {
    console.error("Failed to fetch waitlist count:", error.message);
    return 0;
  }
  return count ?? 0;
}

// ---------------------------------------------------------------------------
// 2. getWaitlistEntries
// ---------------------------------------------------------------------------

export async function getWaitlistEntries(filters?: {
  status?: string;
  q?: string;
  page?: string;
  per_page?: string;
}) {
  await requireAdmin();
  const supabase = await createClient();

  const page = Math.max(1, parseInt(filters?.page || "1", 10));
  const perPage = Math.min(50, Math.max(1, parseInt(filters?.per_page || "10", 10)));
  const offset = (page - 1) * perPage;

  let query = supabase
    .from("waitlist")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(offset, offset + perPage - 1);

  if (filters?.status && filters.status !== "all") {
    query = query.eq("status", filters.status);
  }

  if (filters?.q) {
    // Escape PostgREST special characters in search query
    const escaped = filters.q.replace(/[%_\\]/g, "\\$&");
    query = query.or(
      `email.ilike.%${escaped}%,first_name.ilike.%${escaped}%,last_name.ilike.%${escaped}%`
    );
  }

  const { data, count, error } = await query;

  if (error) {
    console.error("Failed to fetch waitlist:", error.message);
    return { entries: [] as WaitlistEntry[], totalCount: 0, page };
  }

  return {
    entries: (data ?? []) as WaitlistEntry[],
    totalCount: count ?? 0,
    page,
  };
}

// ---------------------------------------------------------------------------
// 2. approveWaitlistEntry
// ---------------------------------------------------------------------------

export async function approveWaitlistEntry(id: string) {
  await requireAdmin();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: "Not authenticated" };

  // Generate a unique token
  const token = crypto.randomUUID();

  const { data: entry, error } = await supabase
    .from("waitlist")
    .update({
      status: "approved",
      token,
      approved_by: user.id,
      approved_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("status", "pending")
    .select()
    .single();

  if (error || !entry) {
    console.error("Failed to approve waitlist entry:", error?.message);
    return { error: "Failed to approve. Entry may already be processed." };
  }

  // Log activity
  await logActivity(supabase, {
    userId: user.id,
    actorId: user.id,
    category: "admin",
    action: "waitlist_approved",
    description: `Approved waitlist entry for ${entry.email}`,
    targetType: "waitlist",
    metadata: { waitlist_id: id, email: entry.email },
  });

  // Trigger approval email
  try {
    await tasks.trigger("send-waitlist-approval-email", {
      recipientEmail: entry.email,
      firstName: entry.first_name,
      token: entry.token,
    });
  } catch (triggerError) {
    console.error("Failed to trigger approval email:", triggerError);
  }

  revalidatePath("/admin/waitlist");
  return { success: true };
}

// ---------------------------------------------------------------------------
// 3. rejectWaitlistEntry
// ---------------------------------------------------------------------------

export async function rejectWaitlistEntry(id: string) {
  await requireAdmin();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: "Not authenticated" };

  const { data: entry, error } = await supabase
    .from("waitlist")
    .update({ status: "rejected" })
    .eq("id", id)
    .eq("status", "pending")
    .select()
    .single();

  if (error || !entry) {
    console.error("Failed to reject waitlist entry:", error?.message);
    return { error: "Failed to reject. Entry may already be processed." };
  }

  await logActivity(supabase, {
    userId: user.id,
    actorId: user.id,
    category: "admin",
    action: "waitlist_rejected",
    description: `Rejected waitlist entry for ${entry.email}`,
    targetType: "waitlist",
    metadata: { waitlist_id: id, email: entry.email },
  });

  revalidatePath("/admin/waitlist");
  return { success: true };
}

// ---------------------------------------------------------------------------
// 4. bulkApproveWaitlist
// ---------------------------------------------------------------------------

export async function bulkApproveWaitlist(ids: string[]) {
  await requireAdmin();
  const results = await Promise.allSettled(
    ids.map((id) => approveWaitlistEntry(id))
  );

  const succeeded = results.filter(
    (r) => r.status === "fulfilled" && "success" in (r.value ?? {})
  ).length;
  const failed = results.length - succeeded;

  revalidatePath("/admin/waitlist");
  return { succeeded, failed };
}
