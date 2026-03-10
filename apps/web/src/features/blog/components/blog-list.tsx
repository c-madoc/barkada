"use client";

import { useState, useMemo } from "react";
import type { BlogPostWithAuthor } from "@/features/blog/queries";
import { BlogPostCard } from "./blog-post-card";

const categories = [
  { value: "all", label: "All" },
  { value: "general", label: "General" },
  { value: "product", label: "Product" },
  { value: "technical", label: "Technical" },
  { value: "community", label: "Community" },
] as const;

interface BlogListProps {
  initialPosts: BlogPostWithAuthor[];
}

export function BlogList({ initialPosts }: BlogListProps) {
  const [activeCategory, setActiveCategory] = useState("all");

  const filteredPosts = useMemo(() => {
    if (activeCategory === "all") return initialPosts;
    return initialPosts.filter((post) => post.category === activeCategory);
  }, [initialPosts, activeCategory]);

  return (
    <div className="space-y-8">
      {/* Category filter pills */}
      <div className="flex flex-wrap justify-center gap-2">
        {categories.map((cat) => (
          <button
            key={cat.value}
            onClick={() => setActiveCategory(cat.value)}
            className={`rounded-full px-4 py-2 text-sm font-medium transition-colors ${
              activeCategory === cat.value
                ? "bg-primary text-primary-foreground"
                : "bg-muted text-muted-foreground hover:bg-accent hover:text-accent-foreground"
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* Post grid */}
      {filteredPosts.length > 0 ? (
        <div className="grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-3">
          {filteredPosts.map((post) => (
            <BlogPostCard key={post.id} post={post} />
          ))}
        </div>
      ) : (
        <div className="py-16 text-center">
          <p className="text-lg font-medium">No posts yet</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Check back soon for new content.
          </p>
        </div>
      )}
    </div>
  );
}
