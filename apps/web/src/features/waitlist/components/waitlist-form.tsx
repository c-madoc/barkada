"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { joinWaitlist } from "@/features/waitlist/actions";
import { APP_NAME } from "@/lib/config";
import { CheckCircle2, Loader2 } from "lucide-react";

export function WaitlistForm() {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setIsLoading(true);
    setError(null);

    const formData = new FormData(e.currentTarget);
    const result = await joinWaitlist(formData);

    setIsLoading(false);
    if (result.error) {
      setError(result.error);
    } else {
      setSuccess(true);
    }
  }

  if (success) {
    return (
      <div className="flex flex-col items-center gap-4 py-8 text-center">
        <CheckCircle2 className="h-12 w-12 text-primary" />
        <h2 className="text-2xl font-bold">You&apos;re on the list!</h2>
        <p className="text-muted-foreground max-w-sm">
          We&apos;ll send you an email when your spot is ready. Thanks for your
          interest in {APP_NAME}!
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="text-center space-y-2 mb-6">
        <h2 className="text-2xl font-bold">Join the Waitlist</h2>
        <p className="text-sm text-muted-foreground">
          {APP_NAME} is currently invite-only. Join the waitlist and we&apos;ll
          let you know when a spot opens up.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="waitlist-first-name">First name</Label>
          <Input
            id="waitlist-first-name"
            name="first_name"
            placeholder="Jane"
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="waitlist-last-name">Last name</Label>
          <Input
            id="waitlist-last-name"
            name="last_name"
            placeholder="Doe"
            required
          />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="waitlist-email">Email</Label>
        <Input
          id="waitlist-email"
          name="email"
          type="email"
          placeholder="you@example.com"
          required
        />
      </div>

      {error && (
        <p className="text-sm text-destructive text-center">{error}</p>
      )}

      <Button type="submit" className="w-full" disabled={isLoading}>
        {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
        Join Waitlist
      </Button>
    </form>
  );
}
