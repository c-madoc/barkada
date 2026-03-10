import { Badge } from "@/components/ui/badge";

export function StatusBadge({ status }: { status: string }) {
  switch (status) {
    case "active":
      return <Badge className="bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200">Active</Badge>;
    case "inactive":
      return <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200">Inactive</Badge>;
    case "suspended":
      return <Badge variant="destructive">Suspended</Badge>;
    default:
      return <Badge variant="secondary">{status}</Badge>;
  }
}

export function RelativeTime({ date }: { date: string | null }) {
  if (!date) return <span className="text-muted-foreground">Never</span>;
  const now = new Date();
  const then = new Date(date);
  const diffMs = now.getTime() - then.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  const diffHr = Math.floor(diffMin / 60);
  const diffDay = Math.floor(diffHr / 24);

  if (diffMin < 1) return <span>Just now</span>;
  if (diffMin < 60) return <span>{diffMin}m ago</span>;
  if (diffHr < 24) return <span>{diffHr}h ago</span>;
  if (diffDay < 30) return <span>{diffDay}d ago</span>;
  return <span>{then.toLocaleDateString("en-US")}</span>;
}
