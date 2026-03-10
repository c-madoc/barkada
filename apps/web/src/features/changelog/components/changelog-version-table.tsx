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
import type { ChangelogVersionWithItems } from "@/features/changelog/queries";
import { ChangelogVersionPanel } from "./changelog-version-panel";

function formatDate(dateString: string): string {
  return new Date(dateString + "T00:00:00").toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

interface ChangelogVersionTableProps {
  versions: ChangelogVersionWithItems[];
  ref?: React.Ref<{ openNew: () => void }>;
}

export function ChangelogVersionTable({
  versions,
  ref,
}: ChangelogVersionTableProps) {
  const router = useRouter();
  const isMobile = useIsMobile();
  const [selectedVersionId, setSelectedVersionId] = useState<
    string | "new" | null
  >(null);
  const panelOpen = !!selectedVersionId;

  const selectedVersion =
    selectedVersionId && selectedVersionId !== "new"
      ? versions.find((v) => v.id === selectedVersionId) ?? null
      : null;

  function handleSaved(id: string) {
    setSelectedVersionId(id);
    router.refresh();
  }

  function handleDeleted() {
    setSelectedVersionId(null);
    router.refresh();
  }

  function handleClose() {
    setSelectedVersionId(null);
  }

  useImperativeHandle(ref, () => ({
    openNew: () => setSelectedVersionId("new"),
  }));

  if (versions.length === 0 && !panelOpen) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <p className="text-lg font-medium">No versions yet</p>
        <p className="text-sm text-muted-foreground mt-1">
          Create your first version to get started.
        </p>
        <Button
          className="mt-4"
          onClick={() => setSelectedVersionId("new")}
        >
          Create your first version
        </Button>
      </div>
    );
  }

  const panelVersion = selectedVersionId === "new" ? null : selectedVersion;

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
                  <TableHead>Version</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead
                    className={panelOpen ? "hidden" : "hidden sm:table-cell"}
                  >
                    Date
                  </TableHead>
                  <TableHead
                    className={panelOpen ? "hidden" : "hidden sm:table-cell"}
                  >
                    Changes
                  </TableHead>
                  <TableHead
                    className={panelOpen ? "hidden" : "hidden md:table-cell"}
                  >
                    Author
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {versions.map((version) => (
                  <TableRow
                    key={version.id}
                    className={`cursor-pointer hover:bg-muted/50 ${
                      selectedVersionId === version.id ? "bg-muted" : ""
                    }`}
                    onClick={() => setSelectedVersionId(version.id)}
                  >
                    <TableCell className="font-mono font-medium">
                      {version.version}
                      {version.tag && (
                        <Badge variant="secondary" className="ml-2 text-[10px]">
                          {version.tag}
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          version.status === "published" ? "default" : "outline"
                        }
                      >
                        {version.status === "draft" ? "Draft" : "Published"}
                      </Badge>
                    </TableCell>
                    <TableCell
                      className={
                        panelOpen
                          ? "hidden"
                          : "hidden sm:table-cell text-muted-foreground"
                      }
                    >
                      {formatDate(version.date)}
                    </TableCell>
                    <TableCell
                      className={
                        panelOpen
                          ? "hidden"
                          : "hidden sm:table-cell text-muted-foreground"
                      }
                    >
                      {version.items.length}
                    </TableCell>
                    <TableCell
                      className={
                        panelOpen
                          ? "hidden"
                          : "hidden md:table-cell text-muted-foreground"
                      }
                    >
                      {version.author_name}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Desktop inline panel */}
          {panelOpen && !isMobile && (
            <div className="hidden md:flex md:flex-col md:w-3/5 border rounded-md max-h-[calc(100vh-12rem)] sticky top-24 overflow-hidden">
              <ChangelogVersionPanel
                key={selectedVersionId}
                version={panelVersion}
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
          onOpenChange={(open) => !open && setSelectedVersionId(null)}
        >
          <DrawerContent className="h-[85vh]">
            <DrawerHeader className="sr-only">
              <DrawerTitle>
                {selectedVersionId === "new"
                  ? "New Version"
                  : "Edit Version"}
              </DrawerTitle>
            </DrawerHeader>
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
              {selectedVersionId && (
                <ChangelogVersionPanel
                  key={selectedVersionId}
                  version={panelVersion}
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
