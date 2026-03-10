"use client";

import { Eye, EyeOff } from "lucide-react";
import { toggleViewAs } from "@/features/auth/view-as-action";
import { isAdmin } from "@/features/auth/role-utils";
import { useProfile } from "@/hooks/use-profile";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

export function ViewAsToggle({
  userId,
  userRole,
  viewAsRole,
}: {
  userId: string;
  userRole: string;
  viewAsRole: string | null;
}) {
  const profile = useProfile(userId);
  const liveRole = profile.loaded ? profile.role : userRole;

  if (!isAdmin(liveRole)) return null;

  const isViewingAsUser = viewAsRole === "user";
  const Icon = isViewingAsUser ? EyeOff : Eye;
  const label = isViewingAsUser ? "Return to Admin" : "View as User";

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          onClick={() => toggleViewAs()}
          className="fixed bottom-6 z-50 hidden md:flex size-9 items-center justify-center rounded-full border bg-background text-muted-foreground shadow-sm transition-colors hover:bg-accent hover:text-accent-foreground left-[calc(var(--sidebar-width)+1.5rem)]"
          aria-label={label}
        >
          <Icon className="size-4" />
        </button>
      </TooltipTrigger>
      <TooltipContent side="right">{label}</TooltipContent>
    </Tooltip>
  );
}
