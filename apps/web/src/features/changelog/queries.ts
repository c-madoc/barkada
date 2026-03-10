import { createClient } from "@/lib/supabase/server";
import type { ChangelogItemType, ChangelogStatus } from "@procraft/shared";

export interface ChangelogItemRow {
  id: string;
  version_id: string;
  type: ChangelogItemType;
  title: string;
  description: string;
  sort_order: number;
  created_at: string;
}

export interface ChangelogVersionWithItems {
  id: string;
  version: string;
  date: string;
  tag: string | null;
  status: ChangelogStatus;
  published_at: string | null;
  author_id: string;
  created_at: string;
  updated_at: string;
  author_name: string;
  items: ChangelogItemRow[];
}

function buildAuthorName(
  profile: { first_name: string | null; last_name: string | null } | null
): string {
  if (!profile) return "Unknown";
  return (
    [profile.first_name, profile.last_name].filter(Boolean).join(" ") ||
    "Unknown"
  );
}

function mapVersionRow(row: Record<string, unknown>): ChangelogVersionWithItems {
  const profile = row.profiles as {
    first_name: string | null;
    last_name: string | null;
  } | null;

  const rawItems = (row.changelog_items as Record<string, unknown>[] | null) ?? [];
  const items: ChangelogItemRow[] = rawItems
    .map((item) => ({
      id: item.id as string,
      version_id: item.version_id as string,
      type: item.type as ChangelogItemType,
      title: item.title as string,
      description: (item.description as string) ?? "",
      sort_order: (item.sort_order as number) ?? 0,
      created_at: item.created_at as string,
    }))
    .sort((a, b) => a.sort_order - b.sort_order);

  return {
    id: row.id as string,
    version: row.version as string,
    date: row.date as string,
    tag: row.tag as string | null,
    status: row.status as ChangelogStatus,
    published_at: row.published_at as string | null,
    author_id: row.author_id as string,
    created_at: row.created_at as string,
    updated_at: row.updated_at as string,
    author_name: buildAuthorName(profile),
    items,
  };
}

/** Fetch all versions with items and author (admin view, includes drafts). */
export async function getAllChangelogVersions(): Promise<
  ChangelogVersionWithItems[]
> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("changelog_versions")
    .select(
      "*, profiles:author_id(first_name, last_name), changelog_items(*)"
    )
    .order("created_at", { ascending: false });

  if (error) return [];
  return (data ?? []).map(mapVersionRow);
}

/** Fetch published versions with items and author (user view). */
export async function getPublishedChangelogVersions(): Promise<
  ChangelogVersionWithItems[]
> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("changelog_versions")
    .select(
      "*, profiles:author_id(first_name, last_name), changelog_items(*)"
    )
    .eq("status", "published")
    .order("published_at", { ascending: false });

  if (error) return [];
  return (data ?? []).map(mapVersionRow);
}

/** Fetch a single version by ID with items and author. */
export async function getChangelogVersion(
  id: string
): Promise<ChangelogVersionWithItems | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("changelog_versions")
    .select(
      "*, profiles:author_id(first_name, last_name), changelog_items(*)"
    )
    .eq("id", id)
    .single();

  if (error || !data) return null;
  return mapVersionRow(data);
}

/** Check if user has unread changelog versions, announcements, or blog posts. */
export async function hasUnreadUpdates(userId: string): Promise<boolean> {
  const supabase = await createClient();

  const [{ data: profile }, { data: blogSetting }] = await Promise.all([
    supabase
      .from("profiles")
      .select("updates_last_seen_at")
      .eq("id", userId)
      .single(),
    supabase
      .from("app_settings")
      .select("value")
      .eq("key", "blog_enabled")
      .single(),
  ]);

  if (!profile) return false;

  const lastSeen = profile.updates_last_seen_at;
  const blogEnabled = blogSetting?.value !== false;

  // If never seen, check if any published content exists
  if (!lastSeen) {
    const queries = [
      supabase
        .from("changelog_versions")
        .select("id", { count: "exact", head: true })
        .eq("status", "published"),
      supabase
        .from("announcements")
        .select("id", { count: "exact", head: true })
        .eq("status", "published"),
    ];

    if (blogEnabled) {
      queries.push(
        supabase
          .from("blog_posts")
          .select("id", { count: "exact", head: true })
          .eq("status", "published")
      );
    }

    const results = await Promise.all(queries);
    return results.some((r) => (r.count ?? 0) > 0);
  }

  // Check if any published content is newer than last seen
  const queries = [
    supabase
      .from("changelog_versions")
      .select("id", { count: "exact", head: true })
      .eq("status", "published")
      .gt("published_at", lastSeen),
    supabase
      .from("announcements")
      .select("id", { count: "exact", head: true })
      .eq("status", "published")
      .gt("published_at", lastSeen),
  ];

  if (blogEnabled) {
    queries.push(
      supabase
        .from("blog_posts")
        .select("id", { count: "exact", head: true })
        .eq("status", "published")
        .gt("published_at", lastSeen)
    );
  }

  const results = await Promise.all(queries);
  return results.some((r) => (r.count ?? 0) > 0);
}
