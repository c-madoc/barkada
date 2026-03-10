"use server";

import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { requireAdmin } from "@/features/auth/roles";
import { logActivity } from "@/features/activity/helpers";
import { createNotification } from "@/features/notifications/actions";
import { revalidatePath } from "next/cache";

function stripHtml(html: string): string {
  return html.replace(/<[^>]*>/g, "").trim();
}

export async function createAnnouncement(input: {
  title: string;
  body?: string;
  category?: string | null;
}) {
  await requireAdmin();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated" };

  const { data, error } = await supabase
    .from("announcements")
    .insert({
      title: input.title,
      body: input.body ?? "",
      category: input.category ?? null,
      author_id: user.id,
    })
    .select("id")
    .single();

  if (error) return { error: error.message };

  await logActivity(supabase, {
    userId: user.id,
    actorId: user.id,
    category: "admin",
    action: "announcement_created",
    description: `Created announcement "${input.title}"`,
    targetType: "announcement",
    metadata: { announcement_id: data.id, title: input.title },
  });

  revalidatePath("/admin/updates");
  return { error: null, id: data.id };
}

export async function updateAnnouncement(
  id: string,
  input: {
    title?: string;
    body?: string;
    category?: string | null;
    image_url?: string | null;
  }
) {
  await requireAdmin();
  const supabase = await createClient();

  const { error } = await supabase
    .from("announcements")
    .update(input)
    .eq("id", id);

  if (error) return { error: error.message };

  revalidatePath("/admin/updates");
  revalidatePath("/dashboard/updates");
  return { error: null };
}

export async function publishAnnouncement(id: string) {
  await requireAdmin();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated" };

  const { data, error } = await supabase
    .from("announcements")
    .update({ status: "published", published_at: new Date().toISOString() })
    .eq("id", id)
    .select("title, body")
    .single();

  if (error) return { error: error.message };

  await logActivity(supabase, {
    userId: user.id,
    actorId: user.id,
    category: "admin",
    action: "announcement_published",
    description: `Published announcement "${data.title}"`,
    targetType: "announcement",
    metadata: { announcement_id: id },
  });

  revalidatePath("/admin/updates");
  revalidatePath("/dashboard/updates");

  // Fire-and-forget notifications
  sendAnnouncementNotification(data.title, data.body, id).catch(console.error);

  return { error: null };
}

export async function unpublishAnnouncement(id: string) {
  await requireAdmin();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated" };

  const { data: announcement } = await supabase
    .from("announcements")
    .select("title")
    .eq("id", id)
    .single();

  const { error } = await supabase
    .from("announcements")
    .update({ status: "draft", published_at: null })
    .eq("id", id);

  if (error) return { error: error.message };

  await logActivity(supabase, {
    userId: user.id,
    actorId: user.id,
    category: "admin",
    action: "announcement_unpublished",
    description: `Unpublished announcement "${announcement?.title ?? id}"`,
    targetType: "announcement",
    metadata: { announcement_id: id },
  });

  revalidatePath("/admin/updates");
  revalidatePath("/dashboard/updates");
  return { error: null };
}

export async function deleteAnnouncement(id: string) {
  await requireAdmin();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated" };

  const { data: announcement } = await supabase
    .from("announcements")
    .select("title")
    .eq("id", id)
    .single();

  const { error } = await supabase
    .from("announcements")
    .delete()
    .eq("id", id);

  if (error) return { error: error.message };

  await logActivity(supabase, {
    userId: user.id,
    actorId: user.id,
    category: "admin",
    action: "announcement_deleted",
    description: `Deleted announcement "${announcement?.title ?? id}"`,
    targetType: "announcement",
    metadata: { announcement_id: id, title: announcement?.title },
  });

  revalidatePath("/admin/updates");
  revalidatePath("/dashboard/updates");
  return { error: null };
}

async function sendAnnouncementNotification(
  title: string,
  body: string,
  announcementId: string
) {
  const serviceClient = createServiceClient();

  const { data: users, error } = await serviceClient
    .from("profiles")
    .select("id, notification_preferences")
    .eq("status", "active");

  if (error || !users) {
    console.error(
      "Failed to fetch users for announcement notification:",
      error?.message
    );
    return;
  }

  const subscribedUsers = users.filter((user) => {
    const prefs = user.notification_preferences as Record<string, unknown> | null;
    if (!prefs) return true;
    return prefs.product_updates !== false;
  });

  const plainBody = stripHtml(body);
  const truncatedBody =
    plainBody.length > 100 ? plainBody.slice(0, 100) + "..." : plainBody;

  const notificationPromises = subscribedUsers.map((user) =>
    createNotification({
      userId: user.id,
      type: "system",
      title,
      body: truncatedBody || "New announcement published",
      actionUrl: "/dashboard/updates",
    })
  );

  await Promise.all(notificationPromises);
}
