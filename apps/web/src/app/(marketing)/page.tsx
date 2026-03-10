import Link from "next/link";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { MarketingHeader } from "@/components/marketing-header";

export default async function LandingPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <div className="flex min-h-screen flex-col">
      <MarketingHeader />

      {/* Hero */}
      <main className="flex flex-1 items-center justify-center">
        <div className="container mx-auto px-4 text-center">
          <h1 className="text-4xl font-bold tracking-tight sm:text-6xl">
            Build something great
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg text-muted-foreground">
            A scalable foundation for your next project. Get started in minutes
            with authentication, database, and background tasks built in.
          </p>
          <div className="mt-10 flex flex-col items-center justify-center gap-4 sm:flex-row">
            {user ? (
              <Link href="/dashboard">
                <Button size="lg">Go to Dashboard</Button>
              </Link>
            ) : (
              <>
                <Link href="/auth">
                  <Button size="lg">Get started</Button>
                </Link>
                <Link href="/auth?mode=signin">
                  <Button variant="outline" size="lg">
                    Sign in
                  </Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </main>

    </div>
  );
}
