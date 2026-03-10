import Link from "next/link";
import { CONTENT_PAGES } from "@/features/content/content-pages";
import { APP_NAME } from "@/lib/config";

export function MarketingFooter() {
  return (
    <footer className="border-t bg-muted/30">
      <div className="container mx-auto px-4 py-8">
        <div className="flex flex-col items-center gap-4 sm:flex-row sm:justify-between">
          <nav className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2">
            {CONTENT_PAGES.map((page) => (
              <Link
                key={page.slug}
                href={`/${page.slug}`}
                className="text-sm text-muted-foreground hover:text-foreground transition-colors"
              >
                {page.title}
              </Link>
            ))}
          </nav>
          <p className="text-sm text-muted-foreground">
            &copy; {new Date().getFullYear()} {APP_NAME}. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  );
}
