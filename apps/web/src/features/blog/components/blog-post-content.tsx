import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { APP_NAME } from "@/lib/config";
import type { BlogPostWithAuthor } from "@/features/blog/queries";

const categoryBadgeColors: Record<string, string> = {
  general: "bg-blue-500/10 text-blue-500 border-blue-500/20",
  product: "bg-purple-500/10 text-purple-500 border-purple-500/20",
  technical: "bg-amber-500/10 text-amber-500 border-amber-500/20",
  community: "bg-teal-500/10 text-teal-500 border-teal-500/20",
};

function formatDate(dateString: string): string {
  return new Date(dateString).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

function estimateReadingTime(html: string): number {
  const text = html.replace(/<[^>]*>/g, "");
  const wordCount = text.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(wordCount / 200));
}

interface BlogPostContentProps {
  post: BlogPostWithAuthor;
}

export function BlogPostContent({ post }: BlogPostContentProps) {
  const initials = post.author_display === "profile"
    ? post.author_name
        .split(" ")
        .map((n) => n[0])
        .join("")
        .toUpperCase()
        .slice(0, 2)
    : "";

  const readingTime = estimateReadingTime(post.body ?? "");

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    description: post.meta_description || post.excerpt || "",
    datePublished: post.published_at,
    dateModified: post.updated_at,
    ...(post.author_display !== "hidden" && {
      author: {
        "@type": "Person",
        name: post.author_display === "custom"
          ? post.author_display_name
          : post.author_name,
      },
    }),
    publisher: {
      "@type": "Organization",
      name: APP_NAME,
    },
    ...(post.cover_image_url && {
      image: post.cover_image_url,
    }),
  };

  return (
    <>
      <article className="container mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
        {/* Back link */}
        <Link
          href="/blog"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors mb-8"
        >
          <ArrowLeft className="size-4" />
          All Posts
        </Link>
        {/* Cover image */}
        {post.cover_image_url && (
          <div className="mb-10 overflow-hidden rounded-xl">
            <img
              src={post.cover_image_url}
              alt={post.title}
              className="w-full max-h-[480px] object-cover"
            />
          </div>
        )}

        {/* Content column */}
        <div className="mx-auto max-w-3xl">
          {/* Meta */}
          <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
            <span
              className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-medium ${
                categoryBadgeColors[post.category] ?? ""
              }`}
            >
              {post.category.charAt(0).toUpperCase() + post.category.slice(1)}
            </span>
            <span>{formatDate(post.published_at ?? post.created_at)}</span>
            <span>·</span>
            <span>{readingTime} min read</span>
          </div>

          {/* Title */}
          <h1 className="mt-6 text-3xl font-bold tracking-tight sm:text-4xl">
            {post.title}
          </h1>

          {/* Author */}
          {post.author_display === "profile" && (
            <div className="mt-6 flex items-center gap-3">
              <Avatar className="h-10 w-10">
                {post.author_avatar_url && (
                  <AvatarImage
                    src={post.author_avatar_url}
                    alt={post.author_name}
                  />
                )}
                <AvatarFallback>{initials}</AvatarFallback>
              </Avatar>
              <span className="font-medium">{post.author_name}</span>
            </div>
          )}
          {post.author_display === "custom" && post.author_display_name && (
            <p className="mt-6 font-medium">{post.author_display_name}</p>
          )}

          {/* Body */}
          <div
            className="prose prose-lg dark:prose-invert mt-10 max-w-none"
            dangerouslySetInnerHTML={{ __html: post.body ?? "" }}
          />
        </div>
      </article>

      {/* Structured data */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
    </>
  );
}
