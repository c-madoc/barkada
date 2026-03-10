import { createClient } from "@/lib/supabase/server";
import type { BlogCategory, BlogStatus, BlogAuthorDisplay } from "@procraft/shared";

export interface BlogPostWithAuthor {
  id: string;
  title: string;
  slug: string;
  body: string | null;
  excerpt: string | null;
  cover_image_url: string | null;
  category: BlogCategory;
  status: BlogStatus;
  meta_title: string | null;
  meta_description: string | null;
  author_id: string;
  author_display: BlogAuthorDisplay;
  author_display_name: string | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
  author_name: string;
  author_avatar_url: string | null;
}

function mapRow(row: any): BlogPostWithAuthor {
  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    body: row.body,
    excerpt: row.excerpt,
    cover_image_url: row.cover_image_url,
    category: row.category as BlogCategory,
    status: row.status as BlogStatus,
    meta_title: row.meta_title,
    meta_description: row.meta_description,
    author_id: row.author_id,
    author_display: row.author_display ?? "profile",
    author_display_name: row.author_display_name ?? null,
    published_at: row.published_at,
    created_at: row.created_at,
    updated_at: row.updated_at,
    author_name: row.profiles
      ? `${row.profiles.first_name ?? ""} ${row.profiles.last_name ?? ""}`.trim()
      : "Unknown",
    author_avatar_url: row.profiles?.avatar_url ?? null,
  };
}

export async function getAllBlogPosts(): Promise<BlogPostWithAuthor[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("blog_posts")
    .select("*, profiles!author_id(first_name, last_name, avatar_url)")
    .order("created_at", { ascending: false });

  if (error) throw error;
  return (data ?? []).map(mapRow);
}

export async function getPublishedBlogPosts(category?: BlogCategory): Promise<BlogPostWithAuthor[]> {
  const supabase = await createClient();
  let query = supabase
    .from("blog_posts")
    .select("*, profiles!author_id(first_name, last_name, avatar_url)")
    .eq("status", "published")
    .order("published_at", { ascending: false });

  if (category) {
    query = query.eq("category", category);
  }

  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []).map(mapRow);
}

export async function getPublishedBlogPostBySlug(slug: string): Promise<BlogPostWithAuthor | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("blog_posts")
    .select("*, profiles!author_id(first_name, last_name, avatar_url)")
    .eq("slug", slug)
    .eq("status", "published")
    .single();

  if (error) {
    if (error.code === "PGRST116") return null;
    throw error;
  }

  return mapRow(data);
}
