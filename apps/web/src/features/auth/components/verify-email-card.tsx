"use client";

import { useActionState } from "react";
import { resendVerificationEmail, signOut } from "@/features/auth/actions";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { MailIcon } from "lucide-react";

export function VerifyEmailCard() {
  const [state, formAction, pending] = useActionState(
    resendVerificationEmail,
    null
  );

  return (
    <Card className="w-full max-w-md">
      <CardHeader className="text-center">
        <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-muted">
          <MailIcon className="size-6 text-muted-foreground" />
        </div>
        <CardTitle className="text-2xl">Check your email</CardTitle>
        <CardDescription>
          We sent a verification link to your email address. Click the link to
          verify your account and access the dashboard.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {state?.error && (
          <div className="text-sm text-destructive bg-destructive/10 p-3 rounded-md">
            {state.error}
          </div>
        )}
        {state?.message && (
          <div className="text-sm text-muted-foreground bg-muted p-3 rounded-md">
            {state.message}
          </div>
        )}
        <form action={formAction}>
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? "Sending..." : "Resend verification email"}
          </Button>
        </form>
        <form action={signOut}>
          <Button type="submit" variant="ghost" className="w-full">
            Sign out
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
