"use client";

import { useState, useTransition, useCallback, useRef } from "react";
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
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  XAxis,
  YAxis,
} from "recharts";
import {
  DollarSign,
  Hash,
  ArrowUpDown,
  ArrowDown,
  ArrowUp,
} from "lucide-react";
import {
  getAIUsageData,
  type AIUsageSummary,
  type AIUsageDailyPoint,
  type AIUsageByModel,
  type AIUsageByUser,
  type TimeRange,
} from "@/features/ai/admin-queries";
import { useAIUsageRealtime } from "@/features/ai/use-ai-usage-realtime";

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

  // Realtime: refetch current range on new usage records
  const activeRangeRef = useRef(activeRange);
  activeRangeRef.current = activeRange;

  const handleRealtimeChange = useCallback(() => {
    startTransition(async () => {
      const data = await getAIUsageData(activeRangeRef.current);
      setSummary(data.summary);
      setDailyData(data.dailyData);
      setByModel(data.byModel);
      setByUser(data.byUser);
    });
  }, []);

  useAIUsageRealtime({ onUsageChange: handleRealtimeChange });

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

  const totalUserPages = Math.max(
    1,
    Math.ceil(sortedUsers.length / PAGE_SIZE)
  );
  const pagedUsers = sortedUsers.slice(
    userPage * PAGE_SIZE,
    (userPage + 1) * PAGE_SIZE
  );

  function SortIcon({ field }: { field: SortField }) {
    if (sortField !== field)
      return <ArrowUpDown className="ml-1 size-3 opacity-50" />;
    return sortDir === "asc" ? (
      <ArrowUp className="ml-1 size-3" />
    ) : (
      <ArrowDown className="ml-1 size-3" />
    );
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
            <div className="text-2xl font-bold">
              {formatCost(summary.totalCost)}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">
              Total Requests
            </CardTitle>
            <Hash className="size-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {summary.totalRequests.toLocaleString()}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Input Tokens</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {formatTokens(summary.totalInputTokens)}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">
              Output Tokens
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {formatTokens(summary.totalOutputTokens)}
            </div>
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
                <ChartContainer
                  config={costChartConfig}
                  className="h-[250px] w-full"
                >
                  <AreaChart data={dailyData} accessibilityLayer>
                    <CartesianGrid vertical={false} />
                    <XAxis
                      dataKey="date"
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(v) => {
                        const d = new Date(v + "T00:00:00");
                        return d.toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                        });
                      }}
                    />
                    <YAxis
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(v) => `$${v}`}
                    />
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
                <ChartContainer
                  config={modelChartConfig}
                  className="h-[250px] w-full"
                >
                  <BarChart
                    data={byModel}
                    accessibilityLayer
                    layout="vertical"
                  >
                    <CartesianGrid horizontal={false} />
                    <XAxis
                      type="number"
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(v) => `$${v}`}
                    />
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
                            <AvatarImage
                              src={user.avatarUrl ?? undefined}
                            />
                            <AvatarFallback className="text-xs">
                              {getUserInitials(user)}
                            </AvatarFallback>
                          </Avatar>
                          <span className="truncate text-sm">
                            {getUserName(user)}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>
                        {user.requests.toLocaleString()}
                      </TableCell>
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
