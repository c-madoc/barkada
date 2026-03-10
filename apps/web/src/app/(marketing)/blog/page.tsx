import { Metadata } from "next";
import { notFound } from "next/navigation";
import { APP_NAME } from "@/lib/config";
import { MarketingHeader } from "@/components/marketing-header";
import { getPublishedBlogPosts } from "@/features/blog/queries";
import { BlogList } from "@/features/blog/components/blog-list";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: `Blog | ${APP_NAME}`,
  description: `Latest news, updates, and insights from ${APP_NAME}.`,
};

export default async function BlogPage() {
  const supabase = await createClient();
  const { data: blogSetting } = await supabase
    .from("app_settings")
    .select("value")
    .eq("key", "blog_enabled")
    .single();

  if (blogSetting?.value === false) notFound();

  const posts = await getPublishedBlogPosts();

  return (
    <div className="min-h-screen">
      <MarketingHeader />

      <main className="container mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="mb-12 text-center">
          <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
            Blog
          </h1>
          <p className="mt-4 text-lg text-muted-foreground">
            Latest news, updates, and insights.
          </p>
        </div>

        <BlogList initialPosts={posts} />
      </main>
    </div>
  );
}
