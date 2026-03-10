"use server";

import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { requireAdmin } from "@/features/auth/roles";
import { createNotification } from "@/features/notifications/actions";
import { logActivity } from "@/features/activity/helpers";
import { revalidatePath } from "next/cache";
import type { ChangelogItemType } from "@procraft/shared";

// --- Version CRUD ---

interface CreateVersionInput {
  version: string;
  date: string;
  tag: string | null;
}

export async function createChangelogVersion(input: CreateVersionInput) {
  await requireAdmin();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated" };

  const { data, error } = await supabase
    .from("changelog_versions")
    .insert({
      version: input.version,
      date: input.date,
      tag: input.tag || null,
      author_id: user.id,
    })
    .select("id")
    .single();

  if (error) return { error: error.message };

  await logActivity(supabase, {
    userId: user.id,
    actorId: user.id,
    category: "admin",
    action: "changelog_version_created",
    description: `Created changelog version "${input.version}"`,
    targetType: "changelog",
    metadata: { version_id: data.id, version: input.version },
  });

  revalidatePath("/admin/updates");
  revalidatePath("/dashboard/updates");
  return { error: null, id: data.id };
}

interface UpdateVersionInput {
  version: string;
  date: string;
  tag: string | null;
}

export async function updateChangelogVersion(
  id: string,
  input: UpdateVersionInput
) {
  await requireAdmin();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated" };

  const { error } = await supabase
    .from("changelog_versions")
    .update({
      version: input.version,
      date: input.date,
      tag: input.tag || null,
    })
    .eq("id", id);

  if (error) return { error: error.message };

  await logActivity(supabase, {
    userId: user.id,
    actorId: user.id,
    category: "admin",
    action: "changelog_version_updated",
    description: `Updated changelog version "${input.version}"`,
    targetType: "changelog",
    metadata: { version_id: id, version: input.version },
  });

  revalidatePath("/admin/updates");
  revalidatePath("/dashboard/updates");
  return { error: null };
}

export async function publishChangelogVersion(id: string) {
  await requireAdmin();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated" };

  // Fetch version with items for notification content
  const { data: version, error: fetchError } = await supabase
    .from("changelog_versions")
    .select("version, changelog_items(title, type, sort_order)")
    .eq("id", id)
    .single();

  if (fetchError || !version) return { error: "Version not found" };

  const { error } = await supabase
    .from("changelog_versions")
    .update({
      status: "published",
      published_at: new Date().toISOString(),
    })
    .eq("id", id);

  if (error) return { error: error.message };

  await logActivity(supabase, {
    userId: user.id,
    actorId: user.id,
    category: "admin",
    action: "changelog_version_published",
    description: `Published changelog version "${version.version}"`,
    targetType: "changelog",
    metadata: { version_id: id },
  });

  // Notify subscribed users
  const items = (version.changelog_items as { title: string; type: string; sort_order: number }[]) ?? [];
  const sortedItems = items.sort((a, b) => a.sort_order - b.sort_order);
  await sendChangelogNotifications(version.version, sortedItems, id);

  revalidatePath("/admin/updates");
  revalidatePath("/dashboard/updates");
  return { error: null };
}

export async function unpublishChangelogVersion(id: string) {
  await requireAdmin();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated" };

  const { data: version } = await supabase
    .from("changelog_versions")
    .select("version")
    .eq("id", id)
    .single();

  const { error } = await supabase
    .from("changelog_versions")
    .update({
      status: "draft",
      published_at: null,
    })
    .eq("id", id);

  if (error) return { error: error.message };

  await logActivity(supabase, {
    userId: user.id,
    actorId: user.id,
    category: "admin",
    action: "changelog_version_unpublished",
    description: `Unpublished changelog version "${version?.version ?? id}"`,
    targetType: "changelog",
    metadata: { version_id: id },
  });

  revalidatePath("/admin/updates");
  revalidatePath("/dashboard/updates");
  return { error: null };
}

export async function deleteChangelogVersion(id: string) {
  await requireAdmin();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated" };

  const { data: version } = await supabase
    .from("changelog_versions")
    .select("version")
    .eq("id", id)
    .single();

  // Items cascade-delete automatically
  const { error } = await supabase
    .from("changelog_versions")
    .delete()
    .eq("id", id);

  if (error) return { error: error.message };

  await logActivity(supabase, {
    userId: user.id,
    actorId: user.id,
    category: "admin",
    action: "changelog_version_deleted",
    description: `Deleted changelog version "${version?.version ?? id}"`,
    targetType: "changelog",
    metadata: { version_id: id, version: version?.version },
  });

  revalidatePath("/admin/updates");
  revalidatePath("/dashboard/updates");
  return { error: null };
}

// --- Item CRUD ---

interface CreateItemInput {
  versionId: string;
  type: ChangelogItemType;
  title: string;
  description: string;
}

export async function createChangelogItem(input: CreateItemInput) {
  await requireAdmin();
  const supabase = await createClient();

  // Get the next sort_order
  const { count } = await supabase
    .from("changelog_items")
    .select("id", { count: "exact", head: true })
    .eq("version_id", input.versionId);

  const { data, error } = await supabase
    .from("changelog_items")
    .insert({
      version_id: input.versionId,
      type: input.type,
      title: input.title,
      description: input.description,
      sort_order: count ?? 0,
    })
    .select("id")
    .single();

  if (error) return { error: error.message };

  revalidatePath("/admin/updates");
  revalidatePath("/dashboard/updates");
  return { error: null, id: data.id };
}

interface UpdateItemInput {
  type: ChangelogItemType;
  title: string;
  description: string;
}

export async function updateChangelogItem(id: string, input: UpdateItemInput) {
  await requireAdmin();
  const supabase = await createClient();

  const { error } = await supabase
    .from("changelog_items")
    .update({
      type: input.type,
      title: input.title,
      description: input.description,
    })
    .eq("id", id);

  if (error) return { error: error.message };

  revalidatePath("/admin/updates");
  revalidatePath("/dashboard/updates");
  return { error: null };
}

export async function deleteChangelogItem(id: string) {
  await requireAdmin();
  const supabase = await createClient();

  const { error } = await supabase
    .from("changelog_items")
    .delete()
    .eq("id", id);

  if (error) return { error: error.message };

  revalidatePath("/admin/updates");
  revalidatePath("/dashboard/updates");
  return { error: null };
}

export async function reorderChangelogItems(
  items: { id: string; sort_order: number }[]
) {
  await requireAdmin();
  const supabase = await createClient();

  const promises = items.map((item) =>
    supabase
      .from("changelog_items")
      .update({ sort_order: item.sort_order })
      .eq("id", item.id)
  );

  await Promise.all(promises);

  revalidatePath("/admin/updates");
  revalidatePath("/dashboard/updates");
  return { error: null };
}

// --- Unread tracking ---

export async function markUpdatesSeen() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated" };

  const { error } = await supabase
    .from("profiles")
    .update({ updates_last_seen_at: new Date().toISOString() })
    .eq("id", user.id);

  if (error) return { error: error.message };
  return { error: null };
}

// --- Private helper ---

async function sendChangelogNotifications(
  versionLabel: string,
  items: { title: string; type: string }[],
  versionId: string
) {
  const serviceClient = createServiceClient();

  // Fetch active users who are subscribed to product_updates
  // Default is subscribed (null or missing key = subscribed, explicitly false = unsubscribed)
  const { data: users, error } = await serviceClient
    .from("profiles")
    .select("id, notification_preferences")
    .eq("status", "active");

  if (error || !users) {
    console.error(
      "Failed to fetch users for changelog notification:",
      error?.message
    );
    return;
  }

  // Filter to users who haven't explicitly unsubscribed
  const subscribedUsers = users.filter((user) => {
    const prefs = user.notification_preferences as Record<string, unknown> | null;
    if (!prefs) return true;
    return prefs.product_updates !== false;
  });

  // Build notification body from item titles
  const itemSummary = items
    .slice(0, 3)
    .map((i) => i.title)
    .join(", ");
  const body =
    items.length > 3
      ? `${itemSummary}, and ${items.length - 3} more`
      : itemSummary || "Check out the latest updates";

  const notificationPromises = subscribedUsers.map((user) =>
    createNotification({
      userId: user.id,
      type: "system",
      title: `Version ${versionLabel} released`,
      body,
      actionUrl: "/dashboard/updates",
    })
  );

  await Promise.all(notificationPromises);
}
