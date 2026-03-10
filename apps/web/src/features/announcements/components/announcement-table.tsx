"use client";

import { useState, useImperativeHandle } from "react";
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useIsMobile } from "@/hooks/use-mobile";
import type { AnnouncementWithAuthor } from "@/features/announcements/queries";
import { AnnouncementPanel } from "./announcement-panel";

const categoryBadgeColors: Record<string, string> = {
  general: "bg-purple-500/10 text-purple-400 border-purple-500/20",
  maintenance: "bg-orange-500/10 text-orange-400 border-orange-500/20",
  community: "bg-teal-500/10 text-teal-400 border-teal-500/20",
  event: "bg-pink-500/10 text-pink-400 border-pink-500/20",
};

function formatDate(dateString: string): string {
  return new Date(dateString).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

interface AnnouncementTableProps {
  announcements: AnnouncementWithAuthor[];
  ref?: React.Ref<{ openNew: () => void }>;
}

export function AnnouncementTable({ announcements, ref }: AnnouncementTableProps) {
  const router = useRouter();
  const isMobile = useIsMobile();
  const [selectedId, setSelectedId] = useState<string | "new" | null>(null);
  const panelOpen = !!selectedId;

  const selectedAnnouncement =
    selectedId && selectedId !== "new"
      ? announcements.find((a) => a.id === selectedId) ?? null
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

  useImperativeHandle(ref, () => ({
    openNew: () => setSelectedId("new"),
  }));

  if (announcements.length === 0 && !panelOpen) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <p className="text-lg font-medium">No announcements yet</p>
        <p className="text-sm text-muted-foreground mt-1">
          Create your first announcement to get started.
        </p>
        <Button
          className="mt-4"
          onClick={() => setSelectedId("new")}
        >
          Create your first announcement
        </Button>
      </div>
    );
  }

  const panelAnnouncement = selectedId === "new" ? null : selectedAnnouncement;

  return (
    <>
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
                {announcements.map((announcement) => (
                  <TableRow
                    key={announcement.id}
                    className={`cursor-pointer hover:bg-muted/50 ${
                      selectedId === announcement.id ? "bg-muted" : ""
                    }`}
                    onClick={() => setSelectedId(announcement.id)}
                  >
                    <TableCell className="font-medium">
                      {announcement.title}
                    </TableCell>
                    <TableCell
                      className={
                        panelOpen ? "hidden" : "hidden sm:table-cell"
                      }
                    >
                      {announcement.category ? (
                        <span
                          className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-medium ${
                            categoryBadgeColors[announcement.category] ?? ""
                          }`}
                        >
                          {announcement.category.charAt(0).toUpperCase() +
                            announcement.category.slice(1)}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">--</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          announcement.status === "published"
                            ? "default"
                            : "outline"
                        }
                      >
                        {announcement.status === "draft"
                          ? "Draft"
                          : "Published"}
                      </Badge>
                    </TableCell>
                    <TableCell
                      className={
                        panelOpen
                          ? "hidden"
                          : "hidden sm:table-cell text-muted-foreground"
                      }
                    >
                      {formatDate(announcement.created_at)}
                    </TableCell>
                    <TableCell
                      className={
                        panelOpen
                          ? "hidden"
                          : "hidden md:table-cell text-muted-foreground"
                      }
                    >
                      {announcement.author_name}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Desktop inline panel */}
          {panelOpen && !isMobile && (
            <div className="hidden md:flex md:flex-col md:w-3/5 border rounded-md max-h-[calc(100vh-12rem)] sticky top-24 overflow-hidden">
              <AnnouncementPanel
                key={selectedId}
                announcement={panelAnnouncement}
                onClose={handleClose}
                onSaved={handleSaved}
                onDeleted={handleDeleted}
              />
            </div>
          )}
        </div>

      {/* Mobile drawer */}
      {isMobile && (
        <Drawer
          open={panelOpen}
          onOpenChange={(open) => !open && setSelectedId(null)}
        >
          <DrawerContent className="h-[85vh]">
            <DrawerHeader className="sr-only">
              <DrawerTitle>
                {selectedId === "new"
                  ? "New Announcement"
                  : "Edit Announcement"}
              </DrawerTitle>
            </DrawerHeader>
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
              {selectedId && (
                <AnnouncementPanel
                  key={selectedId}
                  announcement={panelAnnouncement}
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
