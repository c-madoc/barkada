export interface ContentPageDef {
  slug: string;
  title: string;
}

export const CONTENT_PAGES: ContentPageDef[] = [
  { slug: "privacy", title: "Privacy Policy" },
  { slug: "terms", title: "Terms of Service" },
  { slug: "cookies", title: "Cookie Policy" },
  { slug: "acceptable-use", title: "Acceptable Use Policy" },
];

export const CONTENT_SLUGS = CONTENT_PAGES.map((p) => p.slug);
