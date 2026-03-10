import Link from "next/link";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "@/features/auth/actions";
import { APP_NAME } from "@/lib/config";

export async function MarketingHeader() {
  const supabase = await createClient();
  const [{ data: { user } }, { data: blogSetting }] = await Promise.all([
    supabase.auth.getUser(),
    supabase
      .from("app_settings")
      .select("value")
      .eq("key", "blog_enabled")
      .single(),
  ]);

  const blogEnabled = blogSetting?.value !== false;

  return (
    <header className="border-b">
      <div className="container mx-auto flex h-16 items-center justify-between px-4">
        {/* Left: Logo */}
        <Link href="/" className="text-xl font-bold">
          {APP_NAME}
        </Link>

        {/* Center: Nav links */}
        {blogEnabled && (
          <nav className="absolute left-1/2 -translate-x-1/2">
            <Link
              href="/blog"
              className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
            >
              Blog
            </Link>
          </nav>
        )}

        {/* Right: Auth buttons */}
        <div className="flex items-center gap-2 sm:gap-4">
          {user ? (
            <>
              <Link href="/dashboard">
                <Button variant="ghost">Dashboard</Button>
              </Link>
              <form action={signOut}>
                <Button variant="outline">Log out</Button>
              </form>
            </>
          ) : (
            <>
              <Link href="/auth?mode=signin">
                <Button variant="ghost">Sign in</Button>
              </Link>
              <Link href="/auth">
                <Button>Get started</Button>
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
