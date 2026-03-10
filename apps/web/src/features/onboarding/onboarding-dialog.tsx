"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Circle } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { dismissOnboarding } from "./actions";
import { APP_NAME } from "@/lib/config";

interface OnboardingDialogProps {
  items: {
    emailVerified: boolean;
    avatarUploaded: boolean;
  };
}

export function OnboardingDialog({ items }: OnboardingDialogProps) {
  const [open, setOpen] = useState(true);
  const [dismissing, setDismissing] = useState(false);
  const router = useRouter();

  const checklist = [
    {
      label: "Verify your email",
      done: items.emailVerified,
      action: null,
    },
    {
      label: "Upload a profile photo",
      done: items.avatarUploaded,
      action: "/settings",
    },
  ];

  const completedCount = checklist.filter((item) => item.done).length;

  async function handleDismiss() {
    setDismissing(true);
    await dismissOnboarding();
    setOpen(false);
  }

  function handleItemClick(action: string | null) {
    if (action) {
      setOpen(false);
      router.push(action);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(isOpen) => { if (!isOpen) handleDismiss(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Welcome to {APP_NAME}!</DialogTitle>
          <DialogDescription>
            Here are a few things to get you started.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3 py-4">
          {checklist.map((item) => (
            <button
              key={item.label}
              className="flex w-full items-center gap-3 rounded-lg border p-3 text-left transition-colors hover:bg-accent disabled:cursor-default"
              onClick={() => handleItemClick(item.action)}
              disabled={item.done || !item.action}
            >
              {item.done ? (
                <Check className="h-5 w-5 shrink-0 text-green-500" />
              ) : (
                <Circle className="h-5 w-5 shrink-0 text-muted-foreground" />
              )}
              <span
                className={
                  item.done
                    ? "text-sm text-muted-foreground line-through"
                    : "text-sm"
                }
              >
                {item.label}
              </span>
            </button>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          {completedCount}/{checklist.length} complete
        </p>
        <DialogFooter>
          <Button onClick={handleDismiss} disabled={dismissing}>
            {dismissing ? "Saving..." : "Got it"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
