# Admin AI Usage Analytics Page — Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add an analytics dashboard at `/admin/ai-usage` showing AI cost, tokens, request count, charts (cost over time, usage by model), and per-user usage table.

**Architecture:** Async server page fetches initial 30d data via query functions, passes to a client component that handles time range switching. Charts via Recharts + ShadCN Chart. Per-user table with sortable columns and pagination.

**Tech Stack:** Next.js 16, Recharts, ShadCN Chart/Card/Table, Supabase (existing `ai_usage_log` table)

---

### Task 1: Install Recharts + ShadCN Chart Component

**Files:**
- Modify: `apps/web/package.json`
- Create: `apps/web/src/components/ui/chart.tsx` (via ShadCN CLI)

**Step 1: Install recharts and add ShadCN chart component**

```bash
cd apps/web
npx shadcn@latest add chart
```

This installs `recharts` as a dependency and creates the ShadCN `chart.tsx` component.

**Step 2: Verify installation**

```bash
ls apps/web/src/components/ui/chart.tsx && echo "OK"
```

Expected: `OK`

**Step 3: Commit**

```bash
git add apps/web/src/components/ui/chart.tsx apps/web/package.json package-lock.json
git commit -m "chore: add ShadCN chart component and recharts dependency"
```

---

### Task 2: Add AI Usage Query Functions

**Files:**
- Create: `apps/web/src/features/ai/admin-queries.ts`

**Step 1: Create the admin queries file**

Create `apps/web/src/features/ai/admin-queries.ts` with these functions:

```ts
"use server";

import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/features/auth/roles";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface AIUsageSummary {
  totalCost: number;
  totalRequests: number;
  totalInputTokens: number;
  totalOutputTokens: number;
}

export interface AIUsageDailyPoint {
  date: string; // YYYY-MM-DD
  cost: number;
  requests: number;
}

export interface AIUsageByModel {
  model: string;
  provider: string;
  requests: number;
  cost: number;
}

export interface AIUsageByUser {
  userId: string;
  firstName: string | null;
  lastName: string | null;
  avatarUrl: string | null;
  email: string;
  requests: number;
  inputTokens: number;
  outputTokens: number;
  totalCost: number;
}

export type TimeRange = "24h" | "7d" | "30d" | "all";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function getStartDate(range: TimeRange): string | null {
  if (range === "all") return null;
  const now = new Date();
  switch (range) {
    case "24h":
      now.setHours(now.getHours() - 24);
      break;
    case "7d":
      now.setDate(now.getDate() - 7);
      break;
    case "30d":
      now.setDate(now.getDate() - 30);
      break;
  }
  return now.toISOString();
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

export async function getAIUsageData(range: TimeRange = "30d") {
  await requireAdmin();
  const supabase = await createClient();
  const startDate = getStartDate(range);

  let query = supabase
    .from("ai_usage_log")
    .select("id, user_id, provider, model, input_tokens, output_tokens, estimated_cost, created_at")
    .order("created_at", { ascending: true });

  if (startDate) {
    query = query.gte("created_at", startDate);
  }

  const { data: rows, error } = await query;

  if (error) throw new Error(error.message);
  const records = rows ?? [];

  // -- Summary --
  const summary: AIUsageSummary = {
    totalCost: 0,
    totalRequests: records.length,
    totalInputTokens: 0,
    totalOutputTokens: 0,
  };
  for (const r of records) {
    summary.totalCost += Number(r.estimated_cost) || 0;
    summary.totalInputTokens += r.input_tokens ?? 0;
    summary.totalOutputTokens += r.output_tokens ?? 0;
  }

  // -- Daily cost chart --
  const dailyMap = new Map<string, { cost: number; requests: number }>();
  for (const r of records) {
    const day = r.created_at.slice(0, 10); // YYYY-MM-DD
    const entry = dailyMap.get(day) ?? { cost: 0, requests: 0 };
    entry.cost += Number(r.estimated_cost) || 0;
    entry.requests += 1;
    dailyMap.set(day, entry);
  }
  const dailyData: AIUsageDailyPoint[] = Array.from(dailyMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, v]) => ({ date, cost: v.cost, requests: v.requests }));

  // -- By model --
  const modelMap = new Map<string, { provider: string; requests: number; cost: number }>();
  for (const r of records) {
    const entry = modelMap.get(r.model) ?? { provider: r.provider, requests: 0, cost: 0 };
    entry.requests += 1;
    entry.cost += Number(r.estimated_cost) || 0;
    modelMap.set(r.model, entry);
  }
  const byModel: AIUsageByModel[] = Array.from(modelMap.entries())
    .map(([model, v]) => ({ model, ...v }))
    .sort((a, b) => b.cost - a.cost);

  // -- By user --
  const userIds = [...new Set(records.map((r) => r.user_id).filter(Boolean))] as string[];
  let profileMap = new Map<string, { first_name: string | null; last_name: string | null; avatar_url: string | null; email: string }>();

  if (userIds.length > 0) {
    const { data: profiles } = await supabase
      .from("profiles")
      .select("id, first_name, last_name, avatar_url, email")
      .in("id", userIds);
    for (const p of profiles ?? []) {
      profileMap.set(p.id, { first_name: p.first_name, last_name: p.last_name, avatar_url: p.avatar_url, email: p.email });
    }
  }

  const userMap = new Map<string, { requests: number; inputTokens: number; outputTokens: number; totalCost: number }>();
  for (const r of records) {
    if (!r.user_id) continue;
    const entry = userMap.get(r.user_id) ?? { requests: 0, inputTokens: 0, outputTokens: 0, totalCost: 0 };
    entry.requests += 1;
    entry.inputTokens += r.input_tokens ?? 0;
    entry.outputTokens += r.output_tokens ?? 0;
    entry.totalCost += Number(r.estimated_cost) || 0;
    userMap.set(r.user_id, entry);
  }
  const byUser: AIUsageByUser[] = Array.from(userMap.entries())
    .map(([userId, v]) => {
      const profile = profileMap.get(userId);
      return {
        userId,
        firstName: profile?.first_name ?? null,
        lastName: profile?.last_name ?? null,
        avatarUrl: profile?.avatar_url ?? null,
        email: profile?.email ?? userId,
        ...v,
      };
    })
    .sort((a, b) => b.totalCost - a.totalCost);

  return { summary, dailyData, byModel, byUser };
}
```

**Step 2: Commit**

```bash
git add apps/web/src/features/ai/admin-queries.ts
git commit -m "feat(ai): add admin AI usage query functions"
```

---

### Task 3: Add Navigation Entry

**Files:**
- Modify: `apps/web/src/lib/nav.ts` (lines 1, 14-21, 28-69)

**Step 1: Add BarChart3 import**

In `apps/web/src/lib/nav.ts`, add `BarChart3` to the lucide-react import on line 1:

```ts
import { LayoutDashboard, Users, Settings, Newspaper, LifeBuoy, MessageSquare, FlaskConical, BarChart3 } from "lucide-react";
```

**Step 2: Add nav item**

Add to the `adminNavItems` array, after the Playground entry (line 20):

```ts
  { title: "AI Usage", href: "/admin/ai-usage", icon: BarChart3 },
```

**Step 3: Add page route**

Add to the `pageRoutes` object, after the Playground entry (around line 68):

```ts
  "/admin/ai-usage": {
    title: "AI Usage",
    description: "AI model usage analytics and cost tracking",
  },
```

**Step 4: Commit**

```bash
git add apps/web/src/lib/nav.ts
git commit -m "feat(ai): add AI Usage to admin navigation"
```

---

### Task 4: Create the AI Usage Dashboard Client Component

**Files:**
- Create: `apps/web/src/features/ai/components/ai-usage-dashboard.tsx`

**Step 1: Create the dashboard component**

Create `apps/web/src/features/ai/components/ai-usage-dashboard.tsx`:

```tsx
"use client";

import { useState, useTransition } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { DollarSign, Hash, ArrowUpDown, ArrowDown, ArrowUp } from "lucide-react";
import {
  getAIUsageData,
  type AIUsageSummary,
  type AIUsageDailyPoint,
  type AIUsageByModel,
  type AIUsageByUser,
  type TimeRange,
} from "@/features/ai/admin-queries";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface AIUsageDashboardProps {
  initialSummary: AIUsageSummary;
  initialDailyData: AIUsageDailyPoint[];
  initialByModel: AIUsageByModel[];
  initialByUser: AIUsageByUser[];
}

type SortField = "requests" | "inputTokens" | "outputTokens" | "totalCost";
type SortDir = "asc" | "desc";

const TIME_RANGES: { value: TimeRange; label: string }[] = [
  { value: "24h", label: "24h" },
  { value: "7d", label: "7d" },
  { value: "30d", label: "30d" },
  { value: "all", label: "All time" },
];

const PAGE_SIZE = 10;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatCost(cost: number): string {
  return `$${cost.toFixed(4)}`;
}

function formatTokens(count: number): string {
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1)}M`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(1)}K`;
  return count.toString();
}

function getUserName(user: AIUsageByUser): string {
  if (user.firstName || user.lastName) {
    return [user.firstName, user.lastName].filter(Boolean).join(" ");
  }
  return user.email;
}

function getUserInitials(user: AIUsageByUser): string {
  if (user.firstName && user.lastName) {
    return `${user.firstName[0]}${user.lastName[0]}`.toUpperCase();
  }
  return (user.email?.[0] ?? "?").toUpperCase();
}

// ---------------------------------------------------------------------------
// Chart configs
// ---------------------------------------------------------------------------

const costChartConfig = {
  cost: {
    label: "Cost",
    color: "var(--chart-1)",
  },
} satisfies ChartConfig;

const modelChartConfig = {
  cost: {
    label: "Cost",
    color: "var(--chart-2)",
  },
} satisfies ChartConfig;

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function AIUsageDashboard({
  initialSummary,
  initialDailyData,
  initialByModel,
  initialByUser,
}: AIUsageDashboardProps) {
  const [summary, setSummary] = useState(initialSummary);
  const [dailyData, setDailyData] = useState(initialDailyData);
  const [byModel, setByModel] = useState(initialByModel);
  const [byUser, setByUser] = useState(initialByUser);

  const [activeRange, setActiveRange] = useState<TimeRange>("30d");
  const [isLoading, startTransition] = useTransition();

  // User table sorting
  const [sortField, setSortField] = useState<SortField>("totalCost");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  // User table pagination
  const [userPage, setUserPage] = useState(0);

  function handleRangeChange(range: TimeRange) {
    setActiveRange(range);
    setUserPage(0);
    startTransition(async () => {
      const data = await getAIUsageData(range);
      setSummary(data.summary);
      setDailyData(data.dailyData);
      setByModel(data.byModel);
      setByUser(data.byUser);
    });
  }

  function handleSort(field: SortField) {
    if (sortField === field) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDir("desc");
    }
    setUserPage(0);
  }

  const sortedUsers = [...byUser].sort((a, b) => {
    const mul = sortDir === "asc" ? 1 : -1;
    return (a[sortField] - b[sortField]) * mul;
  });

  const totalUserPages = Math.max(1, Math.ceil(sortedUsers.length / PAGE_SIZE));
  const pagedUsers = sortedUsers.slice(userPage * PAGE_SIZE, (userPage + 1) * PAGE_SIZE);

  function SortIcon({ field }: { field: SortField }) {
    if (sortField !== field) return <ArrowUpDown className="ml-1 size-3" />;
    return sortDir === "asc" ? <ArrowUp className="ml-1 size-3" /> : <ArrowDown className="ml-1 size-3" />;
  }

  const isEmpty = summary.totalRequests === 0;

  return (
    <div className="space-y-8">
      {/* Header + time range */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="hidden md:block">
          <h1 className="text-3xl font-bold tracking-tight">AI Usage</h1>
          <p className="text-muted-foreground">
            AI model usage analytics and cost tracking
          </p>
        </div>
        <div className="flex items-center gap-1">
          {TIME_RANGES.map((r) => (
            <Button
              key={r.value}
              variant={activeRange === r.value ? "default" : "outline"}
              size="sm"
              className="rounded-full px-4"
              onClick={() => handleRangeChange(r.value)}
              disabled={isLoading}
            >
              {r.label}
            </Button>
          ))}
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Total Cost</CardTitle>
            <DollarSign className="size-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatCost(summary.totalCost)}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Total Requests</CardTitle>
            <Hash className="size-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{summary.totalRequests.toLocaleString()}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Input Tokens</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatTokens(summary.totalInputTokens)}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Output Tokens</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatTokens(summary.totalOutputTokens)}</div>
          </CardContent>
        </Card>
      </div>

      {isEmpty ? (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <p className="text-muted-foreground">
            No AI usage data for the selected time range.
          </p>
        </div>
      ) : (
        <>
          {/* Charts */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Cost over time */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Cost Over Time</CardTitle>
              </CardHeader>
              <CardContent>
                <ChartContainer config={costChartConfig} className="h-[250px] w-full">
                  <AreaChart data={dailyData} accessibilityLayer>
                    <CartesianGrid vertical={false} />
                    <XAxis
                      dataKey="date"
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(v) => {
                        const d = new Date(v + "T00:00:00");
                        return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
                      }}
                    />
                    <YAxis tickLine={false} axisLine={false} tickFormatter={(v) => `$${v}`} />
                    <ChartTooltip
                      content={
                        <ChartTooltipContent
                          formatter={(value) => formatCost(Number(value))}
                        />
                      }
                    />
                    <Area
                      type="monotone"
                      dataKey="cost"
                      stroke="var(--chart-1)"
                      fill="var(--chart-1)"
                      fillOpacity={0.1}
                    />
                  </AreaChart>
                </ChartContainer>
              </CardContent>
            </Card>

            {/* Usage by model */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Cost by Model</CardTitle>
              </CardHeader>
              <CardContent>
                <ChartContainer config={modelChartConfig} className="h-[250px] w-full">
                  <BarChart data={byModel} accessibilityLayer layout="vertical">
                    <CartesianGrid horizontal={false} />
                    <XAxis type="number" tickLine={false} axisLine={false} tickFormatter={(v) => `$${v}`} />
                    <YAxis
                      type="category"
                      dataKey="model"
                      tickLine={false}
                      axisLine={false}
                      width={120}
                    />
                    <ChartTooltip
                      content={
                        <ChartTooltipContent
                          formatter={(value) => formatCost(Number(value))}
                        />
                      }
                    />
                    <Bar dataKey="cost" fill="var(--chart-2)" radius={4} />
                  </BarChart>
                </ChartContainer>
              </CardContent>
            </Card>
          </div>

          {/* Per-user usage table */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Usage by User</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>User</TableHead>
                    <TableHead>
                      <button
                        className="inline-flex items-center hover:text-foreground"
                        onClick={() => handleSort("requests")}
                      >
                        Requests
                        <SortIcon field="requests" />
                      </button>
                    </TableHead>
                    <TableHead className="hidden sm:table-cell">
                      <button
                        className="inline-flex items-center hover:text-foreground"
                        onClick={() => handleSort("inputTokens")}
                      >
                        Input Tokens
                        <SortIcon field="inputTokens" />
                      </button>
                    </TableHead>
                    <TableHead className="hidden sm:table-cell">
                      <button
                        className="inline-flex items-center hover:text-foreground"
                        onClick={() => handleSort("outputTokens")}
                      >
                        Output Tokens
                        <SortIcon field="outputTokens" />
                      </button>
                    </TableHead>
                    <TableHead>
                      <button
                        className="inline-flex items-center hover:text-foreground"
                        onClick={() => handleSort("totalCost")}
                      >
                        Cost
                        <SortIcon field="totalCost" />
                      </button>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pagedUsers.map((user) => (
                    <TableRow key={user.userId}>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Avatar className="size-7">
                            <AvatarImage src={user.avatarUrl ?? undefined} />
                            <AvatarFallback className="text-xs">
                              {getUserInitials(user)}
                            </AvatarFallback>
                          </Avatar>
                          <span className="truncate text-sm">{getUserName(user)}</span>
                        </div>
                      </TableCell>
                      <TableCell>{user.requests.toLocaleString()}</TableCell>
                      <TableCell className="hidden sm:table-cell">
                        {formatTokens(user.inputTokens)}
                      </TableCell>
                      <TableCell className="hidden sm:table-cell">
                        {formatTokens(user.outputTokens)}
                      </TableCell>
                      <TableCell>{formatCost(user.totalCost)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              {totalUserPages > 1 && (
                <div className="mt-4 flex items-center justify-between">
                  <p className="text-sm text-muted-foreground">
                    Page {userPage + 1} of {totalUserPages}
                  </p>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setUserPage((p) => p - 1)}
                      disabled={userPage === 0}
                    >
                      Previous
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setUserPage((p) => p + 1)}
                      disabled={userPage >= totalUserPages - 1}
                    >
                      Next
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
```

**Step 2: Commit**

```bash
git add apps/web/src/features/ai/components/ai-usage-dashboard.tsx
git commit -m "feat(ai): add AI usage dashboard client component with charts and user table"
```

---

### Task 5: Create the Admin Page Route

**Files:**
- Create: `apps/web/src/app/(dashboard)/admin/ai-usage/page.tsx`

**Step 1: Create the page**

Create `apps/web/src/app/(dashboard)/admin/ai-usage/page.tsx`:

```tsx
import { getAIUsageData } from "@/features/ai/admin-queries";
import { AIUsageDashboard } from "@/features/ai/components/ai-usage-dashboard";

export default async function AdminAIUsagePage() {
  const { summary, dailyData, byModel, byUser } = await getAIUsageData("30d");

  return (
    <AIUsageDashboard
      initialSummary={summary}
      initialDailyData={dailyData}
      initialByModel={byModel}
      initialByUser={byUser}
    />
  );
}
```

**Step 2: Verify the page loads**

```bash
npm run dev:web
```

Navigate to `http://localhost:3000/admin/ai-usage` — should show the dashboard with 30d data (or empty state if no usage data exists). Verify:
- Time range pills render and switch data on click
- Summary cards show totals
- Charts render (or empty state if no data)
- User table renders with sortable columns
- Navigation sidebar shows "AI Usage" under Admin section

**Step 3: Commit**

```bash
git add apps/web/src/app/(dashboard)/admin/ai-usage/page.tsx
git commit -m "feat(ai): add admin AI usage analytics page"
```

---

### Task 6: Update Feature Documentation

**Files:**
- Modify: `apps/web/src/features/ai/CLAUDE.md`

**Step 1: Update AI feature docs**

Append to `apps/web/src/features/ai/CLAUDE.md`:

```markdown

## Admin Usage Analytics

- `admin-queries.ts` — Server-side queries: `getAIUsageData(range)` returns summary stats, daily cost chart data, usage by model, and usage by user. Admin-only via `requireAdmin()`
- `components/ai-usage-dashboard.tsx` — Client component: summary cards, cost-over-time area chart, cost-by-model bar chart, sortable per-user usage table with pagination
- Route: `/admin/ai-usage` — registered in `src/lib/nav.ts` under `adminNavItems`
- Charts: Recharts via ShadCN `ChartContainer` / `ChartTooltip` components
- Time range: Pill buttons (24h, 7d, 30d, All time) — switches data via server action call
```

**Step 2: Commit**

```bash
git add apps/web/src/features/ai/CLAUDE.md
git commit -m "docs(ai): document admin usage analytics page"
```
