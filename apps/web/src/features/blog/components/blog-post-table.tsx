"use client";

import { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Plus, Search } from "lucide-react";
import { useIsMobile } from "@/hooks/use-mobile";
import type { BlogPostWithAuthor } from "@/features/blog/queries";
import { BlogPostPanel } from "./blog-post-panel";

const categoryBadgeColors: Record<string, string> = {
  general: "bg-blue-500/10 text-blue-400 border-blue-500/20",
  product: "bg-purple-500/10 text-purple-400 border-purple-500/20",
  technical: "bg-amber-500/10 text-amber-400 border-amber-500/20",
  community: "bg-teal-500/10 text-teal-400 border-teal-500/20",
};

function formatDate(dateString: string): string {
  return new Date(dateString).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

interface BlogPostTableProps {
  initialPosts: BlogPostWithAuthor[];
}

export function BlogPostTable({ initialPosts }: BlogPostTableProps) {
  const router = useRouter();
  const isMobile = useIsMobile();
  const [selectedId, setSelectedId] = useState<string | "new" | null>(null);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const panelOpen = !!selectedId;

  const filteredPosts = useMemo(() => {
    return initialPosts.filter((post) => {
      if (categoryFilter !== "all" && post.category !== categoryFilter)
        return false;
      if (statusFilter !== "all" && post.status !== statusFilter) return false;
      if (
        search.trim() &&
        !post.title.toLowerCase().includes(search.toLowerCase())
      )
        return false;
      return true;
    });
  }, [initialPosts, categoryFilter, statusFilter, search]);

  const selectedPost =
    selectedId && selectedId !== "new"
      ? initialPosts.find((p) => p.id === selectedId) ?? null
      : null;

  function handleSaved(id: string) {
    setSelectedId(id);
    router.refresh();
  }

  function handleDeleted() {
    setSelectedId(null);
    router.refresh();
  }

  function handleClose() {
    setSelectedId(null);
  }

  return (
    <>
      {/* Filters */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
          <Input
            placeholder="Search posts..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select value={categoryFilter} onValueChange={setCategoryFilter}>
          <SelectTrigger className="w-full sm:w-[140px]">
            <SelectValue placeholder="Category" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All categories</SelectItem>
            <SelectItem value="general">General</SelectItem>
            <SelectItem value="product">Product</SelectItem>
            <SelectItem value="technical">Technical</SelectItem>
            <SelectItem value="community">Community</SelectItem>
          </SelectContent>
        </Select>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-full sm:w-[130px]">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            <SelectItem value="draft">Draft</SelectItem>
            <SelectItem value="published">Published</SelectItem>
          </SelectContent>
        </Select>
        <Button onClick={() => setSelectedId("new")} className="shrink-0">
          <Plus className="size-4 mr-1" />
          New Post
        </Button>
      </div>

      {filteredPosts.length === 0 && !panelOpen ? (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <p className="text-lg font-medium">
            {initialPosts.length === 0
              ? "No blog posts yet"
              : "No matching posts"}
          </p>
          <p className="text-sm text-muted-foreground mt-1">
            {initialPosts.length === 0
              ? "Create your first blog post to get started."
              : "Try adjusting your filters."}
          </p>
          {initialPosts.length === 0 && (
            <Button className="mt-4" onClick={() => setSelectedId("new")}>
              Create your first post
            </Button>
          )}
        </div>
      ) : (
        <div className="flex gap-4">
          {/* Table */}
          <div
            className={`rounded-md border transition-all duration-300 min-w-0 ${
              panelOpen ? "w-full md:w-2/5" : "w-full"
            }`}
          >
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Title</TableHead>
                  <TableHead
                    className={panelOpen ? "hidden" : "hidden sm:table-cell"}
                  >
                    Category
                  </TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead
                    className={panelOpen ? "hidden" : "hidden sm:table-cell"}
                  >
                    Date
                  </TableHead>
                  <TableHead
                    className={panelOpen ? "hidden" : "hidden md:table-cell"}
                  >
                    Author
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredPosts.map((post) => (
                  <TableRow
                    key={post.id}
                    className={`cursor-pointer hover:bg-muted/50 ${
                      selectedId === post.id ? "bg-muted" : ""
                    }`}
                    onClick={() => setSelectedId(post.id)}
                  >
                    <TableCell className="font-medium">{post.title}</TableCell>
                    <TableCell
                      className={
                        panelOpen ? "hidden" : "hidden sm:table-cell"
                      }
                    >
                      <span
                        className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-medium ${
                          categoryBadgeColors[post.category] ?? ""
                        }`}
                      >
                        {post.category.charAt(0).toUpperCase() +
                          post.category.slice(1)}
                      </span>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          post.status === "published" ? "default" : "outline"
                        }
                      >
                        {post.status === "draft" ? "Draft" : "Published"}
                      </Badge>
                    </TableCell>
                    <TableCell
                      className={
                        panelOpen
                          ? "hidden"
                          : "hidden sm:table-cell text-muted-foreground"
                      }
                    >
                      {formatDate(post.created_at)}
                    </TableCell>
                    <TableCell
                      className={
                        panelOpen
                          ? "hidden"
                          : "hidden md:table-cell text-muted-foreground"
                      }
                    >
                      {post.author_name}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Desktop inline panel */}
          {panelOpen && !isMobile && (
            <div className="hidden md:flex md:flex-col md:w-3/5 border rounded-md max-h-[calc(100vh-12rem)] sticky top-24 overflow-hidden">
              <BlogPostPanel
                key={selectedId}
                post={selectedId === "new" ? null : selectedPost}
                onClose={handleClose}
                onSaved={handleSaved}
                onDeleted={handleDeleted}
              />
            </div>
          )}
        </div>
      )}

      {/* Mobile drawer */}
      {isMobile && (
        <Drawer
          open={panelOpen}
          onOpenChange={(open) => !open && setSelectedId(null)}
        >
          <DrawerContent className="h-[85vh]">
            <DrawerHeader className="sr-only">
              <DrawerTitle>
                {selectedId === "new" ? "New Blog Post" : "Edit Blog Post"}
              </DrawerTitle>
            </DrawerHeader>
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
              {selectedId && (
                <BlogPostPanel
                  key={selectedId}
                  post={selectedId === "new" ? null : selectedPost}
                  onClose={handleClose}
                  onSaved={handleSaved}
                  onDeleted={handleDeleted}
                />
              )}
            </div>
          </DrawerContent>
        </Drawer>
      )}
    </>
  );
}
