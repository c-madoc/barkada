import { notFound } from "next/navigation";
import DOMPurify from "isomorphic-dompurify";
import { CONTENT_PAGES } from "@/features/content/content-pages";
import { getContentPage } from "@/features/content/queries";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { APP_NAME } from "@/lib/config";

interface ContentPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateStaticParams() {
  return CONTENT_PAGES.map((page) => ({ slug: page.slug }));
}

export async function generateMetadata({ params }: ContentPageProps) {
  const { slug } = await params;
  const pageDef = CONTENT_PAGES.find((p) => p.slug === slug);
  if (!pageDef) return {};
  return { title: pageDef.title };
}

export default async function ContentPageRoute({ params }: ContentPageProps) {
  const { slug } = await params;

  // Only allow known content page slugs
  if (!CONTENT_PAGES.some((p) => p.slug === slug)) {
    notFound();
  }

  const page = await getContentPage(slug);
  const pageDef = CONTENT_PAGES.find((p) => p.slug === slug)!;

  return (
    <div className="flex min-h-screen flex-col">
      {/* Header */}
      <header className="border-b">
        <div className="container mx-auto flex h-16 items-center justify-between px-4">
          <Link href="/">
            <span className="text-xl font-bold">{APP_NAME}</span>
          </Link>
          <div className="flex items-center gap-2 sm:gap-4">
            <Link href="/auth?mode=signin">
              <Button variant="ghost">Sign in</Button>
            </Link>
            <Link href="/auth">
              <Button>Get started</Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Content */}
      <main className="flex-1">
        <div className="mx-auto max-w-4xl px-4 py-16 sm:px-6 lg:px-8">
          <h1 className="text-3xl font-bold tracking-tight mb-8">
            {pageDef.title}
          </h1>
          {page?.content ? (
            <div
              className="prose prose-neutral dark:prose-invert max-w-none"
              dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(page.content) }}
            />
          ) : (
            <p className="text-muted-foreground">
              This page is coming soon.
            </p>
          )}
        </div>
      </main>

    </div>
  );
}
