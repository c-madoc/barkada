# Admin AI Usage Analytics Page

## Overview

Add an analytics dashboard at `/admin/ai-usage` showing AI model usage data from the `ai_usage_log` table. Includes summary stats, charts, and per-user usage breakdowns.

## Route & Navigation

- Route: `/admin/ai-usage`
- Nav entry in `adminNavItems` (nav.ts) with `BarChart3` icon
- Title: "AI Usage"

## Page Layout

### 1. Header + Time Range Filter

- Page title "AI Usage" with description
- Pill-shaped preset filters: "24h", "7d", "30d", "All time" (default: 30d)

### 2. Summary Cards (4-card row)

- Total Cost ($)
- Total Requests
- Input Tokens
- Output Tokens

### 3. Charts (2-column grid on desktop, stacked on mobile)

- **Cost Over Time** — Area/line chart, daily granularity, ShadCN/Recharts
- **Usage by Model** — Bar chart, request count or cost per model

### 4. Per-User Usage Table

- Columns: User (avatar + name), Requests, Input Tokens, Output Tokens, Total Cost
- Sortable columns (default: cost descending)
- Paginated

## Data Flow

- Async server page fetches initial 30d data via query functions
- Client component handles time range switching via server actions
- No Realtime needed — historical data only

## Tech

- Recharts via ShadCN Chart components
- Existing ShadCN Table, Card, Badge components
- Reads from existing `ai_usage_log` table — no new migrations
- Queries in `apps/web/src/features/ai/queries.ts`
- Feature code in `apps/web/src/features/ai/`

## Table Schema (existing)

```sql
create table ai_usage_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles(id) on delete set null,
  provider text not null,
  model text not null,
  input_tokens int,
  output_tokens int,
  estimated_cost numeric(10, 6),
  created_at timestamptz not null default now()
);
```
