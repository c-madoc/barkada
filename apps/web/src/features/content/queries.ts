import { createClient } from "@/lib/supabase/server";

export interface ContentPage {
  slug: string;
  title: string;
  content: string;
  updated_at: string;
  updated_by: string | null;
  editor_name: string | null;
}

export async function getContentPage(
  slug: string
): Promise<ContentPage | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("content_pages")
    .select("*")
    .eq("slug", slug)
    .single();

  if (error || !data) return null;
  return data as ContentPage;
}

export async function getContentPages(): Promise<ContentPage[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("content_pages")
    .select("*, profiles:updated_by(first_name, last_name)")
    .order("slug");

  if (error) return [];
  return (data ?? []).map((row) => {
    const profile = row.profiles as { first_name: string | null; last_name: string | null } | null;
    const editorName = profile
      ? [profile.first_name, profile.last_name].filter(Boolean).join(" ") || null
      : null;
    return {
      slug: row.slug,
      title: row.title,
      content: row.content,
      updated_at: row.updated_at,
      updated_by: row.updated_by,
      editor_name: editorName,
    };
  });
}

export interface ContentPageVersion {
  id: string;
  slug: string;
  version_number: number;
  name: string;
  content: string;
  created_at: string;
  created_by: string | null;
  editor_name: string | null;
}

export async function getContentPageVersions(
  slug: string
): Promise<ContentPageVersion[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("content_page_versions")
    .select("*, profiles:created_by(first_name, last_name)")
    .eq("slug", slug)
    .order("version_number", { ascending: false });

  if (error) return [];
  return (data ?? []).map((row) => {
    const profile = row.profiles as {
      first_name: string | null;
      last_name: string | null;
    } | null;
    const editorName = profile
      ? [profile.first_name, profile.last_name].filter(Boolean).join(" ") ||
        null
      : null;
    return {
      id: row.id,
      slug: row.slug,
      version_number: row.version_number,
      name: row.name,
      content: row.content,
      created_at: row.created_at,
      created_by: row.created_by,
      editor_name: editorName,
    };
  });
}

export async function getAllContentPageVersions(): Promise<ContentPageVersion[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("content_page_versions")
    .select("*, profiles:created_by(first_name, last_name)")
    .order("version_number", { ascending: false });

  if (error) return [];
  return (data ?? []).map((row) => {
    const profile = row.profiles as {
      first_name: string | null;
      last_name: string | null;
    } | null;
    const editorName = profile
      ? [profile.first_name, profile.last_name].filter(Boolean).join(" ") || null
      : null;
    return {
      id: row.id,
      slug: row.slug,
      version_number: row.version_number,
      name: row.name,
      content: row.content,
      created_at: row.created_at,
      created_by: row.created_by,
      editor_name: editorName,
    };
  });
}
