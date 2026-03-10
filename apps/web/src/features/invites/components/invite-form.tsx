"use client";

import { useActionState, useEffect, useRef } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { sendInvite } from "@/features/invites/actions";
import { toast } from "sonner";

interface InviteFormProps {
  stats: {
    used: number;
    limit: number;
    remaining: number;
    period_days: number;
    accepted_total: number;
  } | null;
  isAdmin?: boolean;
}

export function InviteForm({ stats, isAdmin }: InviteFormProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const [state, formAction, pending] = useActionState(
    async (
      _prev: { error?: string; success?: boolean } | null,
      formData: FormData
    ) => {
      const result = await sendInvite(formData);
      return result;
    },
    null
  );

  useEffect(() => {
    if (state?.success) {
      toast.success("Invite sent!");
      formRef.current?.reset();
    } else if (state?.error) {
      toast.error(state.error);
    }
  }, [state]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Send an invite</CardTitle>
        <CardDescription>
          Invite someone to join by email.
          {stats && (
            <span className="block mt-1">
              {stats.remaining} of {stats.limit} invites remaining
              {stats.period_days > 0 &&
                ` (resets every ${stats.period_days} days)`}
            </span>
          )}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form ref={formRef} action={formAction} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="invite-first-name" className="sr-only">
                First name
              </Label>
              <Input
                id="invite-first-name"
                name="first_name"
                placeholder="First name (optional)"
              />
            </div>
            <div>
              <Label htmlFor="invite-last-name" className="sr-only">
                Last name
              </Label>
              <Input
                id="invite-last-name"
                name="last_name"
                placeholder="Last name (optional)"
              />
            </div>
          </div>
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="flex-1">
              <Label htmlFor="invite-email" className="sr-only">
                Email
              </Label>
              <Input
                id="invite-email"
                name="email"
                type="email"
                placeholder="colleague@example.com"
                required
              />
            </div>
            {isAdmin && (
              <Select name="role" defaultValue="user">
                <SelectTrigger className="w-32">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="user">User</SelectItem>
                  <SelectItem value="admin">Admin</SelectItem>
                </SelectContent>
              </Select>
            )}
            <Button
              type="submit"
              disabled={pending || stats?.remaining === 0}
            >
              {pending ? "Sending..." : "Send invite"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
