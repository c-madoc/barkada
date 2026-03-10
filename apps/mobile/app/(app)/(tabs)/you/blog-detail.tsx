import { useState, useEffect, useCallback } from "react";
import { View, Text, ActivityIndicator, Image, useWindowDimensions } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { ScreenLayout } from "@/components/ui/screen-layout";
import { ScreenHeader } from "@/components/ui/screen-header";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { useThemeColor } from "@/hooks/use-theme-color";
import { supabase } from "@/lib/supabase";
import type { BlogCategory } from "@procraft/shared";

type BlogPostDetail = {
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

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString(undefined, {
    month: "long",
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

export default function BlogDetailScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const mutedFg = useThemeColor("muted-foreground");
  const { width } = useWindowDimensions();
  const [post, setPost] = useState<BlogPostDetail | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchPost = useCallback(async () => {
    if (!slug) return;
    const { data } = await supabase
      .from("blog_posts")
      .select("id, title, slug, body, excerpt, cover_image_url, category, published_at, author_display, author_display_name, profiles:author_id(first_name, last_name)")
      .eq("slug", slug)
      .eq("status", "published")
      .single();

    if (data) {
      setPost(data as BlogPostDetail);
    }
    setLoading(false);
  }, [slug]);

  useEffect(() => {
    fetchPost();
  }, [fetchPost]);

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

  if (!post) {
    return (
      <ScreenLayout>
        <ScreenHeader title="Blog" />
        <EmptyState
          icon="alert-circle"
          title="Post not found"
          description="This blog post may have been removed or unpublished"
        />
      </ScreenLayout>
    );
  }

  const authorName = buildAuthorName(post.profiles);
  const plainBody = post.body ? stripHtml(post.body) : "";

  return (
    <ScreenLayout>
      <ScreenHeader title="Blog" />

      {/* Cover image */}
      {post.cover_image_url && (
        <Image
          source={{ uri: post.cover_image_url }}
          style={{ width, height: width * 0.56 }}
          resizeMode="cover"
        />
      )}

      <View className="px-6 py-6 gap-4">
        {/* Category + date */}
        <View className="flex-row items-center gap-2">
          <Badge variant={categoryVariants[post.category]} className="self-start">
            {categoryLabels[post.category]}
          </Badge>
          {post.published_at && (
            <Text className="text-sm text-muted-foreground">
              {formatDate(post.published_at)}
            </Text>
          )}
        </View>

        {/* Title */}
        <Text className="text-2xl font-bold text-foreground">
          {post.title}
        </Text>

        {/* Author */}
        {post.author_display === "profile" && (
          <Text className="text-sm text-muted-foreground">{authorName}</Text>
        )}
        {post.author_display === "custom" && post.author_display_name && (
          <Text className="text-sm text-muted-foreground">{post.author_display_name}</Text>
        )}

        {/* Body */}
        {plainBody.length > 0 && (
          <Text className="text-base text-foreground leading-relaxed">
            {plainBody}
          </Text>
        )}
      </View>
    </ScreenLayout>
  );
}
