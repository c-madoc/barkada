import { Metadata } from "next";
import { notFound } from "next/navigation";
import { APP_NAME } from "@/lib/config";
import { MarketingHeader } from "@/components/marketing-header";
import { getPublishedBlogPostBySlug } from "@/features/blog/queries";
import { BlogPostContent } from "@/features/blog/components/blog-post-content";
import { createClient } from "@/lib/supabase/server";

interface Props {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPublishedBlogPostBySlug(slug);
  if (!post) return { title: "Post Not Found" };

  const title = post.meta_title || post.title;
  const description = post.meta_description || post.excerpt || "";

  return {
    title: `${title} | ${APP_NAME}`,
    description,
    openGraph: {
      title,
      description,
      type: "article",
      publishedTime: post.published_at ?? undefined,
      authors: [post.author_name],
      images: post.cover_image_url ? [{ url: post.cover_image_url }] : [],
    },
  };
}

export default async function BlogPostPage({ params }: Props) {
  const supabase = await createClient();
  const { data: blogSetting } = await supabase
    .from("app_settings")
    .select("value")
    .eq("key", "blog_enabled")
    .single();

  if (blogSetting?.value === false) notFound();

  const { slug } = await params;
  const post = await getPublishedBlogPostBySlug(slug);
  if (!post) notFound();

  return (
    <div className="min-h-screen">
      <MarketingHeader />
      <BlogPostContent post={post} />
    </div>
  );
}
