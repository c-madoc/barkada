"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { updateUserRole } from "@/features/admin/actions";
import { useTransition } from "react";
import { toast } from "sonner";

export function RoleSelect({
  userId,
  currentRole,
  isCurrentUser,
}: {
  userId: string;
  currentRole: string;
  isCurrentUser: boolean;
}) {
  const [isPending, startTransition] = useTransition();

  function handleRoleChange(newRole: string) {
    startTransition(async () => {
      const result = await updateUserRole(
        userId,
        newRole as "admin" | "user"
      );
      if (result.error) {
        toast.error(result.error);
      } else {
        toast.success("Role updated successfully");
      }
    });
  }

  return (
    <Select
      defaultValue={currentRole}
      onValueChange={handleRoleChange}
      disabled={isPending || isCurrentUser}
    >
      <SelectTrigger className="w-24 h-8">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="admin">Admin</SelectItem>
        <SelectItem value="user">User</SelectItem>
      </SelectContent>
    </Select>
  );
}
