import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { APP_NAME } from "@/lib/config";
import Link from "next/link";

export default async function InvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const supabase = await createClient();

  // Check if user is already logged in
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) {
    redirect("/dashboard");
  }

  // Validate the token
  const { data, error } = await supabase.rpc("validate_invite_token", {
    p_token: token,
  });

  const result = data as {
    valid: boolean;
    email?: string;
    inviter_name?: string;
    first_name?: string;
    last_name?: string;
  } | null;

  if (error || !result?.valid) {
    return (
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <CardTitle className="text-2xl">Invite not found</CardTitle>
          <CardDescription>
            This invite link has expired or is no longer valid.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex justify-center">
          <Button asChild>
            <Link href="/auth">Go to sign up</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="w-full max-w-md">
      <CardHeader className="text-center">
        <CardTitle className="text-2xl">You&apos;re invited!</CardTitle>
        <CardDescription>
          <strong>{result.inviter_name}</strong> invited you to join{" "}
          <strong>{APP_NAME}</strong>
        </CardDescription>
      </CardHeader>
      <CardContent className="flex justify-center">
        <Button asChild>
          <Link
            href={`/auth?${new URLSearchParams({
              mode: "signup",
              invite: token,
              email: result.email ?? "",
              ...(result.first_name ? { first_name: result.first_name } : {}),
              ...(result.last_name ? { last_name: result.last_name } : {}),
            }).toString()}`}
          >
            Accept invite
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}
