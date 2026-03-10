"use client";

import { useRouter, useSearchParams } from "next/navigation";

type View = "changelog" | "announcements" | "blog";

interface ViewSwitcherProps {
  counts: { changelog: number; announcements: number; blog: number };
  blogEnabled: boolean;
}

export function ViewSwitcher({ counts, blogEnabled }: ViewSwitcherProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const currentView = (searchParams.get("view") as View) || "changelog";

  function switchView(view: View) {
    const params = new URLSearchParams();
    if (view !== "changelog") params.set("view", view);
    router.replace(`/admin/updates${params.toString() ? `?${params}` : ""}`);
  }

  const segments: { key: View; label: string; count: number }[] = [
    { key: "changelog", label: "Changelog", count: counts.changelog },
    { key: "announcements", label: "Announcements", count: counts.announcements },
    ...(blogEnabled
      ? [{ key: "blog" as View, label: "Blog", count: counts.blog }]
      : []),
  ];

  return (
    <div className="inline-flex items-center rounded-lg border bg-muted p-1 gap-1">
      {segments.map((seg) => (
        <button
          key={seg.key}
          onClick={() => switchView(seg.key)}
          className={`inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
            currentView === seg.key
              ? "bg-background text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          {seg.label}
          <span
            className={`rounded-full px-1.5 py-0.5 text-xs ${
              currentView === seg.key
                ? "bg-primary/10 text-primary"
                : "bg-muted-foreground/10 text-muted-foreground"
            }`}
          >
            {seg.count}
          </span>
        </button>
      ))}
    </div>
  );
}
