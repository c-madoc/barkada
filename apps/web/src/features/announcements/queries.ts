import { createClient } from "@/lib/supabase/server";
import type { Announcement, AnnouncementCategory, AnnouncementStatus } from "@procraft/shared";

export interface AnnouncementWithAuthor extends Announcement {
  author_name: string;
}

export async function getAllAnnouncements(): Promise<AnnouncementWithAuthor[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("announcements")
    .select("*, profiles!author_id(first_name, last_name)")
    .order("created_at", { ascending: false });

  if (error) throw error;

  return (data ?? []).map((row: any) => ({
    id: row.id,
    title: row.title,
    body: row.body,
    category: row.category as AnnouncementCategory | null,
    image_url: row.image_url,
    status: row.status as AnnouncementStatus,
    published_at: row.published_at,
    author_id: row.author_id,
    created_at: row.created_at,
    updated_at: row.updated_at,
    author_name: row.profiles
      ? `${row.profiles.first_name ?? ""} ${row.profiles.last_name ?? ""}`.trim()
      : "Unknown",
  }));
}

export async function getPublishedAnnouncements(): Promise<AnnouncementWithAuthor[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("announcements")
    .select("*, profiles!author_id(first_name, last_name)")
    .eq("status", "published")
    .order("published_at", { ascending: false });

  if (error) throw error;

  return (data ?? []).map((row: any) => ({
    id: row.id,
    title: row.title,
    body: row.body,
    category: row.category as AnnouncementCategory | null,
    image_url: row.image_url,
    status: row.status as AnnouncementStatus,
    published_at: row.published_at,
    author_id: row.author_id,
    created_at: row.created_at,
    updated_at: row.updated_at,
    author_name: row.profiles
      ? `${row.profiles.first_name ?? ""} ${row.profiles.last_name ?? ""}`.trim()
      : "Unknown",
  }));
}
