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

function generateSlug(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100);
}

export async function createBlogPost(input: {
  title: string;
  slug?: string;
  body?: string;
  excerpt?: string;
  category?: string;
  cover_image_url?: string | null;
  meta_title?: string | null;
  meta_description?: string | null;
  author_display?: string;
  author_display_name?: string | null;
}) {
  await requireAdmin();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated" };

  const slug = input.slug || generateSlug(input.title);

  const { data, error } = await supabase
    .from("blog_posts")
    .insert({
      title: input.title,
      slug,
      body: input.body ?? "",
      excerpt: input.excerpt ?? null,
      category: input.category ?? "general",
      cover_image_url: input.cover_image_url ?? null,
      meta_title: input.meta_title ?? null,
      meta_description: input.meta_description ?? null,
      author_display: input.author_display ?? "profile",
      author_display_name: input.author_display === "custom" ? (input.author_display_name ?? null) : null,
      author_id: user.id,
    })
    .select("id")
    .single();

  if (error) {
    if (error.code === "23505" && error.message.includes("slug")) {
      return { error: "A post with this URL slug already exists. Please use a different slug." };
    }
    return { error: error.message };
  }

  await logActivity(supabase, {
    userId: user.id,
    actorId: user.id,
    category: "admin",
    action: "blog_post_created",
    description: `Created blog post "${input.title}"`,
    targetType: "blog_post",
    metadata: { blog_post_id: data.id, title: input.title },
  });

  revalidatePath("/admin/updates");
  return { error: null, id: data.id };
}

export async function updateBlogPost(
  id: string,
  input: {
    title?: string;
    slug?: string;
    body?: string;
    excerpt?: string;
    category?: string;
    cover_image_url?: string | null;
    meta_title?: string | null;
    meta_description?: string | null;
    author_display?: string;
    author_display_name?: string | null;
  }
) {
  await requireAdmin();
  const supabase = await createClient();

  const updateData = { ...input };
  if (updateData.author_display && updateData.author_display !== "custom") {
    updateData.author_display_name = null;
  }

  const { error } = await supabase
    .from("blog_posts")
    .update(updateData)
    .eq("id", id);

  if (error) {
    if (error.code === "23505" && error.message.includes("slug")) {
      return { error: "A post with this URL slug already exists." };
    }
    return { error: error.message };
  }

  revalidatePath("/admin/updates");
  revalidatePath("/blog");
  return { error: null };
}

export async function publishBlogPost(id: string) {
  await requireAdmin();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated" };

  const { data, error } = await supabase
    .from("blog_posts")
    .update({ status: "published", published_at: new Date().toISOString() })
    .eq("id", id)
    .select("title, body, excerpt, slug")
    .single();

  if (error) return { error: error.message };

  await logActivity(supabase, {
    userId: user.id,
    actorId: user.id,
    category: "admin",
    action: "blog_post_published",
    description: `Published blog post "${data.title}"`,
    targetType: "blog_post",
    metadata: { blog_post_id: id },
  });

  revalidatePath("/admin/updates");
  revalidatePath("/blog");
  revalidatePath(`/blog/${data.slug}`);

  // Fire-and-forget notifications
  sendBlogNotification(data.title, data.excerpt || data.body || "", data.slug).catch(console.error);

  return { error: null };
}

export async function unpublishBlogPost(id: string) {
  await requireAdmin();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated" };

  const { data: post } = await supabase
    .from("blog_posts")
    .select("title, slug")
    .eq("id", id)
    .single();

  const { error } = await supabase
    .from("blog_posts")
    .update({ status: "draft", published_at: null })
    .eq("id", id);

  if (error) return { error: error.message };

  await logActivity(supabase, {
    userId: user.id,
    actorId: user.id,
    category: "admin",
    action: "blog_post_unpublished",
    description: `Unpublished blog post "${post?.title ?? id}"`,
    targetType: "blog_post",
    metadata: { blog_post_id: id },
  });

  revalidatePath("/admin/updates");
  revalidatePath("/blog");
  if (post?.slug) revalidatePath(`/blog/${post.slug}`);
  return { error: null };
}

export async function deleteBlogPost(id: string) {
  await requireAdmin();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated" };

  const { data: post } = await supabase
    .from("blog_posts")
    .select("title, slug")
    .eq("id", id)
    .single();

  const { error } = await supabase
    .from("blog_posts")
    .delete()
    .eq("id", id);

  if (error) return { error: error.message };

  await logActivity(supabase, {
    userId: user.id,
    actorId: user.id,
    category: "admin",
    action: "blog_post_deleted",
    description: `Deleted blog post "${post?.title ?? id}"`,
    targetType: "blog_post",
    metadata: { blog_post_id: id, title: post?.title },
  });

  revalidatePath("/admin/updates");
  revalidatePath("/blog");
  if (post?.slug) revalidatePath(`/blog/${post.slug}`);
  return { error: null };
}

async function sendBlogNotification(title: string, body: string, slug: string) {
  const serviceClient = createServiceClient();

  const { data: users, error } = await serviceClient
    .from("profiles")
    .select("id, notification_preferences")
    .eq("status", "active");

  if (error || !users) {
    console.error("Failed to fetch users for blog notification:", error?.message);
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
      title: `New blog post: ${title}`,
      body: truncatedBody || "A new blog post has been published",
      actionUrl: `/blog/${slug}`,
    })
  );

  await Promise.all(notificationPromises);
}
