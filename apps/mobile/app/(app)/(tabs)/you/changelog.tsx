import { useState, useEffect, useCallback, useMemo } from "react";
import {
  View,
  Text,
  FlatList,
  Pressable,
  Image,
  ActivityIndicator,
  ScrollView,
} from "react-native";
import { useRouter } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { ScreenLayout } from "@/components/ui/screen-layout";
import { ScreenHeader } from "@/components/ui/screen-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { useThemeColor } from "@/hooks/use-theme-color";
import { useAuth } from "@/providers/auth-provider";
import { supabase } from "@/lib/supabase";
import type { ChangelogItemType, BlogCategory } from "@procraft/shared";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type AuthorProfile = {
  first_name: string | null;
  last_name: string | null;
} | null;

type ChangelogItem = {
  id: string;
  type: ChangelogItemType;
  title: string;
  description: string | null;
  sort_order: number;
};

type ChangelogVersion = {
  id: string;
  version: string;
  date: string;
  tag: string | null;
  published_at: string | null;
  profiles: AuthorProfile;
  items: ChangelogItem[];
};

type AnnouncementItem = {
  id: string;
  title: string;
  body: string;
  category: string | null;
  image_url: string | null;
  published_at: string | null;
  profiles: AuthorProfile;
};

type BlogPostItem = {
  id: string;
  title: string;
  slug: string;
  body: string | null;
  excerpt: string | null;
  cover_image_url: string | null;
  category: BlogCategory;
  published_at: string | null;
  profiles: AuthorProfile;
};

type FeedItem =
  | { kind: "changelog"; data: ChangelogVersion }
  | { kind: "announcement"; data: AnnouncementItem }
  | { kind: "blog"; data: BlogPostItem };

type FilterValue = "all" | "changes" | "announcements" | "blog";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const filterOptions: { value: FilterValue; label: string }[] = [
  { value: "all", label: "All" },
  { value: "changes", label: "Changes" },
  { value: "announcements", label: "Announcements" },
  { value: "blog", label: "Blog" },
];

const itemTypeLabels: Record<ChangelogItemType, string> = {
  new_feature: "New",
  improvement: "Improved",
  bug_fix: "Fixed",
  deprecated: "Deprecated",
};

const itemTypeVariants: Record<
  ChangelogItemType,
  "success" | "default" | "destructive" | "secondary"
> = {
  new_feature: "success",
  improvement: "default",
  bug_fix: "destructive",
  deprecated: "secondary",
};

const announcementCategoryLabels: Record<string, string> = {
  general: "General",
  maintenance: "Maintenance",
  community: "Community",
  event: "Event",
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function buildAuthorName(profile: AuthorProfile): string {
  if (!profile) return "Unknown";
  return (
    [profile.first_name, profile.last_name].filter(Boolean).join(" ") ||
    "Unknown"
  );
}

function stripHtml(html: string): string {
  return html.replace(/<[^>]*>/g, "").trim();
}

// ---------------------------------------------------------------------------
// Main screen
// ---------------------------------------------------------------------------

export default function ChangelogScreen() {
  const { session } = useAuth();
  const router = useRouter();
  const mutedFg = useThemeColor("muted-foreground");
  const primaryColor = useThemeColor("primary");
  const primaryFgColor = useThemeColor("primary-foreground");

  const [versions, setVersions] = useState<ChangelogVersion[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [blogPosts, setBlogPosts] = useState<BlogPostItem[]>([]);
  const [blogEnabled, setBlogEnabled] = useState(true);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeFilter, setActiveFilter] = useState<FilterValue>("all");

  const fetchAll = useCallback(async () => {
    const [versionsRes, announcementsRes, blogRes, blogSettingRes] = await Promise.all([
      supabase
        .from("changelog_versions")
        .select(
          "id, version, date, tag, published_at, profiles:author_id(first_name, last_name), items:changelog_items(id, type, title, description, sort_order)"
        )
        .eq("status", "published")
        .order("published_at", { ascending: false }),
      supabase
        .from("announcements")
        .select(
          "id, title, body, category, image_url, published_at, profiles:author_id(first_name, last_name)"
        )
        .eq("status", "published")
        .order("published_at", { ascending: false }),
      supabase
        .from("blog_posts")
        .select(
          "id, title, slug, body, excerpt, cover_image_url, category, published_at, profiles:author_id(first_name, last_name)"
        )
        .eq("status", "published")
        .order("published_at", { ascending: false }),
      supabase
        .from("app_settings")
        .select("value")
        .eq("key", "blog_enabled")
        .single(),
    ]);

    const isBlogEnabled = blogSettingRes.data?.value !== false;
    setBlogEnabled(isBlogEnabled);

    if (versionsRes.data) {
      const sorted = (versionsRes.data as ChangelogVersion[]).map((v) => ({
        ...v,
        items: [...v.items].sort((a, b) => a.sort_order - b.sort_order),
      }));
      setVersions(sorted);
    }
    if (announcementsRes.data)
      setAnnouncements(announcementsRes.data as AnnouncementItem[]);
    if (isBlogEnabled && blogRes.data)
      setBlogPosts(blogRes.data as BlogPostItem[]);
    else
      setBlogPosts([]);
    setLoading(false);
  }, []);

  const markAsSeen = useCallback(async () => {
    if (!session?.user?.id) return;
    await supabase
      .from("profiles")
      .update({ updates_last_seen_at: new Date().toISOString() })
      .eq("id", session.user.id);
  }, [session?.user?.id]);

  useEffect(() => {
    fetchAll();
    markAsSeen();
  }, [fetchAll, markAsSeen]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchAll();
    setRefreshing(false);
  }, [fetchAll]);

  // Build unified feed sorted by published_at DESC
  const feed = useMemo<FeedItem[]>(() => {
    const items: FeedItem[] = [
      ...versions.map((v) => ({ kind: "changelog" as const, data: v })),
      ...announcements.map((a) => ({
        kind: "announcement" as const,
        data: a,
      })),
      ...blogPosts.map((b) => ({ kind: "blog" as const, data: b })),
    ];
    return items.sort((a, b) => {
      const dateA = new Date(a.data.published_at ?? 0).getTime();
      const dateB = new Date(b.data.published_at ?? 0).getTime();
      return dateB - dateA;
    });
  }, [versions, announcements, blogPosts]);

  const filteredFeed = useMemo<FeedItem[]>(() => {
    if (activeFilter === "all") return feed;
    if (activeFilter === "changes")
      return feed.filter((i) => i.kind === "changelog");
    if (activeFilter === "announcements")
      return feed.filter((i) => i.kind === "announcement");
    return feed.filter((i) => i.kind === "blog");
  }, [feed, activeFilter]);

  if (loading) {
    return (
      <ScreenLayout>
        <ScreenHeader title="What's New" />
        <View className="flex-1 items-center justify-center py-16">
          <ActivityIndicator size="large" color={mutedFg} />
        </View>
      </ScreenLayout>
    );
  }

  return (
    <ScreenLayout>
      <ScreenHeader title="What's New" />

      {/* Filter pills */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        className="px-6 pb-4"
        contentContainerStyle={{ gap: 8 }}
      >
        {filterOptions.filter((opt) => blogEnabled || opt.value !== "blog").map((opt) => (
          <Pressable
            key={opt.value}
            onPress={() => setActiveFilter(opt.value)}
            className="active:opacity-80"
            style={{
              paddingHorizontal: 16,
              paddingVertical: 8,
              borderRadius: 999,
              backgroundColor:
                activeFilter === opt.value ? primaryColor : undefined,
            }}
          >
            <Text
              style={{
                fontSize: 14,
                fontWeight: "500",
                color:
                  activeFilter === opt.value ? primaryFgColor : mutedFg,
              }}
            >
              {opt.label}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      {filteredFeed.length === 0 ? (
        <EmptyState
          icon="gift"
          title="No updates yet"
          description="Check back later for the latest changes and improvements"
        />
      ) : (
        <FlatList
          data={filteredFeed}
          keyExtractor={(item) => `${item.kind}-${item.data.id}`}
          refreshing={refreshing}
          onRefresh={handleRefresh}
          contentContainerStyle={{
            paddingHorizontal: 24,
            gap: 16,
            paddingBottom: 16,
          }}
          renderItem={({ item }) => {
            if (item.kind === "changelog")
              return <ChangelogCard version={item.data} />;
            if (item.kind === "announcement")
              return <AnnouncementCard announcement={item.data} />;
            return (
              <BlogCard
                post={item.data}
                onPress={() =>
                  router.push({
                    pathname: "/(app)/(tabs)/you/blog-detail",
                    params: { slug: item.data.slug },
                  })
                }
              />
            );
          }}
        />
      )}
    </ScreenLayout>
  );
}

// ---------------------------------------------------------------------------
// Changelog version card
// ---------------------------------------------------------------------------

function ChangelogCard({ version }: { version: ChangelogVersion }) {
  return (
    <Card>
      <View className="gap-3">
        {/* Version header */}
        <View className="flex-row items-center gap-2 flex-wrap">
          <Text className="text-lg font-semibold text-foreground">
            {version.version}
          </Text>
          {version.tag && (
            <Badge
              variant={
                version.tag === "Major" ? "destructive" : "secondary"
              }
            >
              {version.tag}
            </Badge>
          )}
        </View>
        <Text className="text-sm text-muted-foreground">
          {version.date
            ? formatDate(version.date + "T00:00:00")
            : ""}
        </Text>

        {/* Items */}
        {version.items.map((item) => (
          <View key={item.id} className="flex-row items-start gap-2">
            <Badge
              variant={itemTypeVariants[item.type]}
              className="mt-0.5"
            >
              {itemTypeLabels[item.type]}
            </Badge>
            <View className="flex-1">
              <Text className="text-sm font-medium text-foreground">
                {item.title}
              </Text>
              {item.description ? (
                <Text
                  className="text-sm text-muted-foreground leading-relaxed"
                  numberOfLines={3}
                >
                  {item.description}
                </Text>
              ) : null}
            </View>
          </View>
        ))}
      </View>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Announcement card
// ---------------------------------------------------------------------------

function AnnouncementCard({
  announcement,
}: {
  announcement: AnnouncementItem;
}) {
  const plainText = stripHtml(announcement.body);
  const authorName = buildAuthorName(announcement.profiles);

  return (
    <Card>
      <View className="gap-2">
        <View className="flex-row items-center gap-2">
          <Badge variant="warning" className="self-start">
            Announcement
          </Badge>
          {announcement.category && (
            <Text className="text-xs text-muted-foreground">
              {announcementCategoryLabels[announcement.category] ??
                announcement.category}
            </Text>
          )}
        </View>
        <Text className="text-lg font-semibold text-foreground">
          {announcement.title}
        </Text>
        <Text className="text-sm text-muted-foreground">
          {announcement.published_at
            ? formatDate(announcement.published_at)
            : ""}
          {announcement.published_at && authorName ? " · " : ""}
          {authorName}
        </Text>
        {announcement.image_url && (
          <Image
            source={{ uri: announcement.image_url }}
            className="w-full h-40 rounded-lg"
            resizeMode="cover"
          />
        )}
        {plainText.length > 0 && (
          <Text
            className="text-sm text-foreground leading-relaxed"
            numberOfLines={6}
          >
            {plainText}
          </Text>
        )}
      </View>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Blog post card
// ---------------------------------------------------------------------------

function BlogCard({
  post,
  onPress,
}: {
  post: BlogPostItem;
  onPress: () => void;
}) {
  const mutedFg = useThemeColor("muted-foreground");
  const displayText =
    post.excerpt || (post.body ? stripHtml(post.body) : "");
  const authorName = buildAuthorName(post.profiles);

  return (
    <Pressable onPress={onPress} className="active:opacity-80">
      <Card>
        {post.cover_image_url && (
          <Image
            source={{ uri: post.cover_image_url }}
            className="w-full h-40 rounded-lg mb-3"
            resizeMode="cover"
          />
        )}
        <View className="gap-2">
          <View className="flex-row items-center gap-2">
            <Feather name="edit-3" size={14} color={mutedFg} />
            <Badge variant="outline" className="self-start">
              Blog
            </Badge>
          </View>
          <Text className="text-lg font-semibold text-foreground">
            {post.title}
          </Text>
          <Text className="text-sm text-muted-foreground">
            {post.published_at ? formatDate(post.published_at) : ""}
            {post.published_at && authorName ? " · " : ""}
            {authorName}
          </Text>
          {displayText.length > 0 && (
            <Text
              className="text-sm text-foreground leading-relaxed"
              numberOfLines={3}
            >
              {displayText}
            </Text>
          )}
        </View>
      </Card>
    </Pressable>
  );
}
