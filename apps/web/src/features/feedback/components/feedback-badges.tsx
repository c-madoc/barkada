import { Badge } from "@/components/ui/badge";

export function CategoryBadge({ category }: { category: string }) {
  const map: Record<
    string,
    { label: string; variant?: "default" | "destructive" | "secondary" | "outline" }
  > = {
    bug_report: { label: "Bug Report", variant: "destructive" },
    feature_request: { label: "Feature Request", variant: "default" },
    question: { label: "Question", variant: "secondary" },
    account_issue: { label: "Account Issue", variant: "outline" },
  };
  const entry = map[category] ?? { label: category, variant: "secondary" as const };
  return <Badge variant={entry.variant}>{entry.label}</Badge>;
}

export function PriorityBadge({ priority }: { priority: string }) {
  if (priority === "low") return <Badge variant="secondary">Low</Badge>;
  if (priority === "medium") return <Badge variant="default">Medium</Badge>;
  if (priority === "high")
    return (
      <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200">
        High
      </Badge>
    );
  if (priority === "urgent")
    return <Badge variant="destructive">Urgent</Badge>;
  return <Badge variant="secondary">{priority}</Badge>;
}

export function StatusBadge({ status }: { status: string }) {
  if (status === "open") return <Badge variant="default">Open</Badge>;
  if (status === "in_progress")
    return (
      <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200">
        In Progress
      </Badge>
    );
  if (status === "resolved")
    return (
      <Badge className="bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200">
        Resolved
      </Badge>
    );
  if (status === "closed") return <Badge variant="secondary">Closed</Badge>;
  return <Badge variant="secondary">{status}</Badge>;
}

export function formatRelativeTime(dateString: string): string {
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return "just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d ago`;
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function formatTimestamp(dateString: string): string {
  return new Date(dateString).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}
