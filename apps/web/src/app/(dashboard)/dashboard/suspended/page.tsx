import { ShieldOff } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { signOut } from "@/features/auth/actions";
import { Button } from "@/components/ui/button";
import { APP_NAME } from "@/lib/config";

export default async function SuspendedPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/auth");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("status, suspended_reason")
    .eq("id", user.id)
    .single();

  // If not actually suspended, redirect to dashboard
  if (profile?.status !== "suspended") {
    redirect("/dashboard");
  }

  return (
    <div className="flex flex-1 items-center justify-center p-4">
      <div className="mx-auto max-w-md text-center space-y-6">
        <div className="mx-auto flex size-16 items-center justify-center rounded-full bg-destructive/10">
          <ShieldOff className="size-8 text-destructive" />
        </div>

        <div className="space-y-2">
          <h1 className="text-3xl font-bold tracking-tight">
            Account Suspended
          </h1>
          <p className="text-muted-foreground">
            Your {APP_NAME} account has been suspended. You won&apos;t be able
            to access any features until your account is reactivated.
          </p>
        </div>

        {profile.suspended_reason && (
          <div className="rounded-lg border bg-muted/50 p-4 text-left">
            <p className="text-sm font-medium text-muted-foreground mb-1">
              Reason
            </p>
            <p className="text-sm">{profile.suspended_reason}</p>
          </div>
        )}

        <p className="text-sm text-muted-foreground">
          If you believe this is a mistake, please contact an administrator.
        </p>

        <form action={signOut}>
          <Button variant="outline" type="submit">
            Sign Out
          </Button>
        </form>
      </div>
    </div>
  );
}
