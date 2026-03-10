import { useState, useEffect, useCallback } from "react";
import { View, Text, FlatList, Pressable, Image, ActivityIndicator, ScrollView } from "react-native";
import { useRouter } from "expo-router";
import { ScreenLayout } from "@/components/ui/screen-layout";
import { ScreenHeader } from "@/components/ui/screen-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { useThemeColor } from "@/hooks/use-theme-color";
import { supabase } from "@/lib/supabase";
import type { BlogCategory } from "@procraft/shared";

type BlogPostItem = {
  id: string;
  title: string;
  slug: string;
  body: string | null;
  excerpt: string | null;
  cover_image_url: string | null;
  category: BlogCategory;
  published_at: string | null;
  profiles: { first_name: string | null; last_name: string | null } | null;
  author_display: string;
  author_display_name: string | null;
};

const categoryLabels: Record<BlogCategory, string> = {
  general: "General",
  product: "Product",
  technical: "Technical",
  community: "Community",
};

const categoryVariants: Record<BlogCategory, "default" | "secondary" | "success" | "destructive"> = {
  general: "default",
  product: "secondary",
  technical: "success",
  community: "default",
};

const categories: { value: string; label: string }[] = [
  { value: "all", label: "All" },
  { value: "general", label: "General" },
  { value: "product", label: "Product" },
  { value: "technical", label: "Technical" },
  { value: "community", label: "Community" },
];

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function buildAuthorName(
  profile: { first_name: string | null; last_name: string | null } | null
): string {
  if (!profile) return "Unknown";
  return [profile.first_name, profile.last_name].filter(Boolean).join(" ") || "Unknown";
}

function stripHtml(html: string): string {
  return html.replace(/<[^>]*>/g, "").trim();
}

export default function BlogScreen() {
  const router = useRouter();
  const mutedFg = useThemeColor("muted-foreground");
  const primaryColor = useThemeColor("primary");
  const primaryFgColor = useThemeColor("primary-foreground");
  const [posts, setPosts] = useState<BlogPostItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeCategory, setActiveCategory] = useState("all");

  const fetchPosts = useCallback(async () => {
    const { data } = await supabase
      .from("blog_posts")
      .select("id, title, slug, body, excerpt, cover_image_url, category, published_at, author_display, author_display_name, profiles:author_id(first_name, last_name)")
      .eq("status", "published")
      .order("published_at", { ascending: false });

    if (data) {
      setPosts(data as BlogPostItem[]);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchPosts();
  }, [fetchPosts]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchPosts();
    setRefreshing(false);
  }, [fetchPosts]);

  const filteredPosts = activeCategory === "all"
    ? posts
    : posts.filter((p) => p.category === activeCategory);

  if (loading) {
    return (
      <ScreenLayout>
        <ScreenHeader title="Blog" />
        <View className="flex-1 items-center justify-center py-16">
          <ActivityIndicator size="large" color={mutedFg} />
        </View>
      </ScreenLayout>
    );
  }

  return (
    <ScreenLayout>
      <ScreenHeader title="Blog" />

      {/* Category filter pills */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        className="px-6 pb-4"
        contentContainerStyle={{ gap: 8 }}
      >
        {categories.map((cat) => (
          <Pressable
            key={cat.value}
            onPress={() => setActiveCategory(cat.value)}
            className="active:opacity-80"
            style={{
              paddingHorizontal: 16,
              paddingVertical: 8,
              borderRadius: 999,
              backgroundColor: activeCategory === cat.value ? primaryColor : undefined,
            }}
          >
            <Text
              style={{
                fontSize: 14,
                fontWeight: "500",
                color: activeCategory === cat.value ? primaryFgColor : mutedFg,
              }}
            >
              {cat.label}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      {filteredPosts.length === 0 ? (
        <EmptyState
          icon="book-open"
          title="No blog posts yet"
          description="Check back soon for new content"
        />
      ) : (
        <FlatList
          data={filteredPosts}
          keyExtractor={(item) => item.id}
          refreshing={refreshing}
          onRefresh={handleRefresh}
          contentContainerStyle={{ paddingHorizontal: 24, gap: 16, paddingBottom: 16 }}
          renderItem={({ item }) => {
            const authorName = buildAuthorName(item.profiles);
            const displayText = item.excerpt || (item.body ? stripHtml(item.body) : "");

            return (
              <Pressable
                onPress={() =>
                  router.push({
                    pathname: "/(app)/(tabs)/you/blog-detail",
                    params: { slug: item.slug },
                  })
                }
                className="active:opacity-80"
              >
                <Card>
                  {item.cover_image_url && (
                    <Image
                      source={{ uri: item.cover_image_url }}
                      className="w-full h-40 rounded-lg mb-3"
                      resizeMode="cover"
                    />
                  )}
                  <View className="gap-2">
                    <Badge
                      variant={categoryVariants[item.category]}
                      className="self-start"
                    >
                      {categoryLabels[item.category]}
                    </Badge>
                    <Text className="text-lg font-semibold text-foreground">
                      {item.title}
                    </Text>
                    <Text className="text-sm text-muted-foreground">
                      {item.published_at ? formatDate(item.published_at) : ""}
                      {item.author_display !== "hidden" && (
                        <>
                          {item.published_at ? " · " : ""}
                          {item.author_display === "custom"
                            ? item.author_display_name
                            : authorName}
                        </>
                      )}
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
          }}
        />
      )}
    </ScreenLayout>
  );
}
