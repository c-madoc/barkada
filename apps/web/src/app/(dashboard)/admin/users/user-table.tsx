"use client";

import { useRef, useState, useTransition } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ArrowUp, ArrowDown, ArrowUpDown, ChevronLeft, ChevronRight } from "lucide-react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { toast } from "sonner";
import { useIsMobile } from "@/hooks/use-mobile";
import type { AdminUser, PaginationInfo, UserActivity } from "@/features/admin/types";
import { UserDetailContent } from "./user-detail-panel";
import { StatusBadge, RelativeTime } from "./shared";
import { useAdminUsers } from "./use-admin-users";
import {
  suspendUser,
  unsuspendUser,
  deleteUser,
  resetUserPassword,
  updateUserProfile,
} from "@/features/admin/actions";

interface SortableHeaderProps {
  column: string;
  label: string;
  currentSort: string;
  currentOrder: string;
  className?: string;
  onSort: (column: string) => void;
}

function SortableHeader({ column, label, currentSort, currentOrder, className, onSort }: SortableHeaderProps) {
  const isActive = currentSort === column;
  return (
    <TableHead className={className}>
      <button
        className="flex items-center gap-1 hover:text-foreground transition-colors -ml-1 px-1"
        onClick={() => onSort(column)}
      >
        {label}
        {isActive ? (
          currentOrder === "asc" ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />
        ) : (
          <ArrowUpDown className="size-3 opacity-40" />
        )}
      </button>
    </TableHead>
  );
}

const ROW_HEIGHT = 49; // px per table row (matches invites/waitlist standard)
const HEADER_HEIGHT = 41; // px for table header row
const PAGINATION_HEIGHT = 53; // px for pagination bar

interface UserTableProps {
  users: AdminUser[];
  currentUserId: string;
  pagination: PaginationInfo;
  fetchUserActivity: (userId: string, offset?: number) => Promise<UserActivity[]>;
}

export function UserTable({ users, currentUserId, pagination, fetchUserActivity }: UserTableProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const currentSort = searchParams.get("sort") || "created_at";
  const currentOrder = searchParams.get("order") || "asc";

  const isMobile = useIsMobile();

  const initialSelectedId = searchParams.get("selected");
  const [selectedUserId, setSelectedUserId] = useState<string | null>(initialSelectedId);
  const liveUsers = useAdminUsers(users);
  const selectedUser = liveUsers.find((u) => u.id === selectedUserId) ?? null;
  const panelOpen = !!selectedUser;

  const [dialogType, setDialogType] = useState<"suspend" | "delete" | "reset" | "edit" | null>(null);
  const [dialogUserId, setDialogUserId] = useState<string | null>(null);
  const [dialogUser, setDialogUser] = useState<AdminUser | null>(null);
  const [suspendReason, setSuspendReason] = useState("");
  const [deleteConfirmName, setDeleteConfirmName] = useState("");
  const [editFirstName, setEditFirstName] = useState("");
  const [editLastName, setEditLastName] = useState("");
  const [editAvatarPreview, setEditAvatarPreview] = useState<string | null>(null);
  const [editAvatarFile, setEditAvatarFile] = useState<File | null>(null);
  const [editRemoveAvatar, setEditRemoveAvatar] = useState(false);
  const editFileInputRef = useRef<HTMLInputElement>(null);
  const [isPending, startTransition] = useTransition();

  function handleSort(column: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (currentSort === column) {
      params.set("order", currentOrder === "asc" ? "desc" : "asc");
    } else {
      params.set("sort", column);
      params.set("order", "asc");
    }
    router.push(`${pathname}?${params.toString()}`);
  }

  function openDialog(type: "suspend" | "delete" | "reset" | "edit", user: AdminUser) {
    setDialogType(type);
    setDialogUserId(user.id);
    setDialogUser(user);
    setSuspendReason("");
    setDeleteConfirmName("");
    setEditFirstName(user.first_name || "");
    setEditLastName(user.last_name || "");
    setEditAvatarPreview(user.avatar_url);
    setEditAvatarFile(null);
    setEditRemoveAvatar(false);
  }

  function closeDialog() {
    setDialogType(null);
    setDialogUserId(null);
    setDialogUser(null);
  }

  function handleSuspend() {
    if (!dialogUserId) return;
    startTransition(async () => {
      const result = await suspendUser(dialogUserId, suspendReason || undefined);
      if (result.error) {
        toast.error(result.error);
      } else {
        toast.success("User suspended");
        closeDialog();
      }
    });
  }

  function handleUnsuspend(userId: string) {
    startTransition(async () => {
      const result = await unsuspendUser(userId);
      if (result.error) {
        toast.error(result.error);
      } else {
        toast.success("User unsuspended");
      }
    });
  }

  function handleDelete() {
    if (!dialogUserId || !dialogUser) return;
    const expectedName = [dialogUser.first_name, dialogUser.last_name].filter(Boolean).join(" ");
    if (deleteConfirmName !== expectedName) {
      toast.error("Name doesn't match");
      return;
    }
    startTransition(async () => {
      const result = await deleteUser(dialogUserId);
      if (result.error) {
        toast.error(result.error);
      } else {
        toast.success("User deleted");
        closeDialog();
        setSelectedUserId(null);
      }
    });
  }

  function handleResetPassword() {
    if (!dialogUserId) return;
    startTransition(async () => {
      const result = await resetUserPassword(dialogUserId);
      if (result.error) {
        toast.error(result.error);
      } else {
        toast.success("Password reset email sent");
        closeDialog();
      }
    });
  }

  function handleEditAvatarChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    const allowedTypes = ["image/png", "image/jpeg", "image/webp"];
    if (!allowedTypes.includes(file.type)) {
      toast.error("Avatar must be a PNG, JPEG, or WebP image");
      e.target.value = "";
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      toast.error("Avatar must be less than 2MB");
      e.target.value = "";
      return;
    }

    setEditAvatarFile(file);
    setEditRemoveAvatar(false);
    const url = URL.createObjectURL(file);
    setEditAvatarPreview(url);
  }

  function handleRemoveAvatar() {
    setEditAvatarFile(null);
    setEditAvatarPreview(null);
    setEditRemoveAvatar(true);
    if (editFileInputRef.current) editFileInputRef.current.value = "";
  }

  function handleEditProfile() {
    if (!dialogUserId) return;
    const targetUserId = dialogUserId;
    const formData = new FormData();
    formData.set("first_name", editFirstName);
    formData.set("last_name", editLastName);
    if (editAvatarFile) {
      formData.set("avatar", editAvatarFile);
    }
    if (editRemoveAvatar) {
      formData.set("remove_avatar", "true");
    }
    closeDialog();
    startTransition(async () => {
      const result = await updateUserProfile(targetUserId, formData);
      if (result.error) {
        toast.error(result.error);
      } else {
        toast.success("Profile updated");
      }
    });
  }

  function getUserForAction(userId: string): AdminUser | undefined {
    return liveUsers.find((u) => u.id === userId);
  }

  const { page, perPage, totalCount, totalPages } = pagination;
  const start = totalCount > 0 ? (page - 1) * perPage + 1 : 0;
  const end = Math.min(page * perPage, totalCount);
  const tableHeight = HEADER_HEIGHT + ROW_HEIGHT * perPage + PAGINATION_HEIGHT;

  return (
    <>
      <div className="flex gap-4">
        {/* Table container -- shrinks to 40% when panel is open */}
        <div
          className={`rounded-md border transition-all duration-300 min-w-0 flex flex-col ${panelOpen ? "w-full md:w-2/5" : "w-full"}`}
          style={{ height: tableHeight }}
        >
          <div className="flex-1 overflow-y-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <SortableHeader column="name" label="User" currentSort={currentSort} currentOrder={currentOrder} onSort={handleSort} />
                  <SortableHeader column="role" label="Role" currentSort={currentSort} currentOrder={currentOrder} onSort={handleSort} className={panelOpen ? "hidden" : "hidden sm:table-cell"} />
                  <SortableHeader column="status" label="Status" currentSort={currentSort} currentOrder={currentOrder} onSort={handleSort} className={panelOpen ? "hidden" : "hidden sm:table-cell"} />
                  <SortableHeader column="last_seen" label="Last seen" currentSort={currentSort} currentOrder={currentOrder} onSort={handleSort} className={panelOpen ? "hidden" : "hidden md:table-cell"} />
                  <SortableHeader column="created_at" label="Joined" currentSort={currentSort} currentOrder={currentOrder} onSort={handleSort} className={panelOpen ? "hidden" : "hidden lg:table-cell"} />
                </TableRow>
              </TableHeader>
              <TableBody>
                {liveUsers.map((user) => {
                  const fullName = [user.first_name, user.last_name].filter(Boolean).join(" ") || "Unknown User";
                  const initials = [user.first_name, user.last_name]
                    .filter(Boolean)
                    .map((n) => n![0])
                    .join("")
                    .toUpperCase() || "U";
                  const isCurrentUser = user.id === currentUserId;

                  return (
                    <TableRow
                      key={user.id}
                      className={`cursor-pointer ${selectedUserId === user.id ? "bg-muted" : ""}`}
                      onClick={() => setSelectedUserId(user.id)}
                    >
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <Avatar className="h-8 w-8">
                            {user.avatar_url && <AvatarImage src={user.avatar_url} alt={fullName} />}
                            <AvatarFallback className="text-xs">{initials}</AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <p className="text-sm font-medium truncate">
                              {fullName}
                              {isCurrentUser && <span className="text-muted-foreground ml-1">(you)</span>}
                            </p>
                            <p className="text-xs text-muted-foreground truncate">{user.email}</p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className={panelOpen ? "hidden" : "hidden sm:table-cell"}>
                        <Badge variant={user.role === "admin" ? "default" : "secondary"}>
                          {user.role.charAt(0).toUpperCase() + user.role.slice(1)}
                        </Badge>
                      </TableCell>
                      <TableCell className={panelOpen ? "hidden" : "hidden sm:table-cell"}>
                        <StatusBadge status={user.status} />
                      </TableCell>
                      <TableCell className={panelOpen ? "hidden" : "hidden md:table-cell text-sm text-muted-foreground"}>
                        <RelativeTime date={user.last_seen} />
                      </TableCell>
                      <TableCell className={panelOpen ? "hidden" : "hidden lg:table-cell text-sm text-muted-foreground"}>
                        {new Date(user.created_at).toLocaleDateString("en-US")}
                      </TableCell>
                    </TableRow>
                  );
                })}
                {liveUsers.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center py-8">
                      <p className="text-muted-foreground">No users found.</p>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>

          {/* Pagination */}
          {totalCount > 0 && (
            <div className="shrink-0">
              <Separator />
              <div className="flex flex-col sm:flex-row items-center justify-between gap-4 px-4 py-3">
                <p className="text-sm text-muted-foreground">
                  Showing {start}-{end} of {totalCount} users
                </p>
                <div className="flex items-center gap-4">
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-muted-foreground">Per page</span>
                    <Select
                      value={String(perPage)}
                      onValueChange={(v) => {
                        const params = new URLSearchParams(searchParams.toString());
                        params.set("per_page", v);
                        params.delete("page");
                        router.push(`${pathname}?${params.toString()}`);
                      }}
                    >
                      <SelectTrigger className="w-16 h-8">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="10">10</SelectItem>
                        <SelectItem value="25">25</SelectItem>
                        <SelectItem value="50">50</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      variant="outline"
                      size="icon"
                      className="size-8"
                      disabled={page <= 1}
                      onClick={() => {
                        const params = new URLSearchParams(searchParams.toString());
                        params.set("page", String(page - 1));
                        router.push(`${pathname}?${params.toString()}`);
                      }}
                    >
                      <ChevronLeft className="size-4" />
                    </Button>
                    <span className="text-sm text-muted-foreground px-2">
                      {page} / {totalPages}
                    </span>
                    <Button
                      variant="outline"
                      size="icon"
                      className="size-8"
                      disabled={page >= totalPages}
                      onClick={() => {
                        const params = new URLSearchParams(searchParams.toString());
                        params.set("page", String(page + 1));
                        router.push(`${pathname}?${params.toString()}`);
                      }}
                    >
                      <ChevronRight className="size-4" />
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Desktop inline panel -- 60% width */}
        {panelOpen && selectedUser && !isMobile && (
          <div
            className="hidden md:flex md:flex-col md:w-3/5 border rounded-md overflow-hidden"
            style={{ height: tableHeight }}
          >
            <UserDetailContent
              key={selectedUser.id}
              user={selectedUser}
              currentUserId={currentUserId}
              fetchUserActivity={fetchUserActivity}
              onSuspend={(id) => { const u = getUserForAction(id); if (u) openDialog("suspend", u); }}
              onUnsuspend={handleUnsuspend}
              onResetPassword={(id) => { const u = getUserForAction(id); if (u) openDialog("reset", u); }}
              onDelete={(id) => { const u = getUserForAction(id); if (u) openDialog("delete", u); }}
              onEdit={(id) => { const u = getUserForAction(id); if (u) openDialog("edit", u); }}
              onClose={() => setSelectedUserId(null)}
            />
          </div>
        )}
      </div>

      {/* Mobile drawer */}
      {isMobile && (
        <Drawer open={panelOpen} onOpenChange={(open) => !open && setSelectedUserId(null)}>
          <DrawerContent className="h-[85vh]">
            <DrawerHeader className="sr-only">
              <DrawerTitle>User Details</DrawerTitle>
            </DrawerHeader>
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
              {selectedUser && (
                <UserDetailContent
                  key={selectedUser.id}
                  user={selectedUser}
                  currentUserId={currentUserId}
                  fetchUserActivity={fetchUserActivity}
                  onSuspend={(id) => { const u = getUserForAction(id); if (u) openDialog("suspend", u); }}
                  onUnsuspend={handleUnsuspend}
                  onResetPassword={(id) => { const u = getUserForAction(id); if (u) openDialog("reset", u); }}
                  onDelete={(id) => { const u = getUserForAction(id); if (u) openDialog("delete", u); }}
                  onEdit={(id) => { const u = getUserForAction(id); if (u) openDialog("edit", u); }}
                  onClose={() => setSelectedUserId(null)}
                />
              )}
            </div>
          </DrawerContent>
        </Drawer>
      )}

      {/* Suspend Dialog */}
      <Dialog open={dialogType === "suspend"} onOpenChange={(open) => !open && closeDialog()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Suspend User</DialogTitle>
            <DialogDescription>
              This will prevent {dialogUser ? [dialogUser.first_name, dialogUser.last_name].filter(Boolean).join(" ") : "this user"} from accessing the application.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="suspend-reason">Reason (optional)</Label>
            <Input
              id="suspend-reason"
              placeholder="Enter suspension reason..."
              value={suspendReason}
              onChange={(e) => setSuspendReason(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={closeDialog}>Cancel</Button>
            <Button variant="destructive" onClick={handleSuspend} disabled={isPending}>
              {isPending ? "Suspending..." : "Suspend"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Dialog */}
      <Dialog open={dialogType === "delete"} onOpenChange={(open) => !open && closeDialog()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete User</DialogTitle>
            <DialogDescription>
              This action cannot be undone. Type the user&apos;s full name to confirm.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="delete-confirm">
              Type &quot;{dialogUser ? [dialogUser.first_name, dialogUser.last_name].filter(Boolean).join(" ") : ""}&quot; to confirm
            </Label>
            <Input
              id="delete-confirm"
              value={deleteConfirmName}
              onChange={(e) => setDeleteConfirmName(e.target.value)}
              placeholder="Full name..."
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={closeDialog}>Cancel</Button>
            <Button
              variant="destructive"
              onClick={handleDelete}
              disabled={
                isPending ||
                deleteConfirmName !== [dialogUser?.first_name, dialogUser?.last_name].filter(Boolean).join(" ")
              }
            >
              {isPending ? "Deleting..." : "Delete permanently"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reset Password Dialog */}
      <Dialog open={dialogType === "reset"} onOpenChange={(open) => !open && closeDialog()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reset Password</DialogTitle>
            <DialogDescription>
              A password reset email will be sent to {dialogUser?.email || "the user"}.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={closeDialog}>Cancel</Button>
            <Button onClick={handleResetPassword} disabled={isPending}>
              {isPending ? "Sending..." : "Send reset email"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Profile Dialog */}
      <Dialog open={dialogType === "edit"} onOpenChange={(open) => !open && closeDialog()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Profile</DialogTitle>
            <DialogDescription>Update user profile information.</DialogDescription>
          </DialogHeader>
          <div className="space-y-6">
            {/* Avatar */}
            <div className="flex flex-col items-center gap-3">
              <Avatar className="size-16">
                {editAvatarPreview && <AvatarImage src={editAvatarPreview} alt="Avatar" />}
                <AvatarFallback className="text-lg">
                  {[editFirstName, editLastName]
                    .filter(Boolean)
                    .map((n) => n[0])
                    .join("")
                    .toUpperCase() || "U"}
                </AvatarFallback>
              </Avatar>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => editFileInputRef.current?.click()}
                >
                  Change avatar
                </Button>
                {(editAvatarPreview || dialogUser?.avatar_url) && !editRemoveAvatar && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-muted-foreground"
                    onClick={handleRemoveAvatar}
                  >
                    Remove
                  </Button>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                PNG, JPEG, or WebP. Max 2MB.
              </p>
              <input
                ref={editFileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleEditAvatarChange}
                className="hidden"
              />
            </div>

            {/* Name fields — side by side on desktop, stacked on mobile */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="edit-first-name">First name</Label>
                <Input
                  id="edit-first-name"
                  value={editFirstName}
                  onChange={(e) => setEditFirstName(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-last-name">Last name</Label>
                <Input
                  id="edit-last-name"
                  value={editLastName}
                  onChange={(e) => setEditLastName(e.target.value)}
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={closeDialog}>Cancel</Button>
            <Button onClick={handleEditProfile} disabled={isPending}>
              {isPending ? "Saving..." : "Save changes"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
