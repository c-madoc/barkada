# Date & Time Picker Components Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add reusable date picker and time picker components to the web app, and replace the native `<input type="date">` in the changelog version panel.

**Architecture:** ShadCN Calendar component (built on `react-day-picker` + `date-fns`) wrapped in a Popover for the date picker. A simple Select-based time picker using existing ShadCN Select with 15-minute increment options. Both live in `apps/web/src/components/ui/`.

**Tech Stack:** ShadCN UI (New York style), Radix UI, Tailwind v4, react-day-picker, date-fns

---

### Task 1: Install dependencies and ShadCN calendar component

**Files:**
- Modify: `apps/web/package.json` (via npm install)
- Create: `apps/web/src/components/ui/calendar.tsx` (via shadcn CLI)

**Step 1: Install the ShadCN calendar component**

Run from `apps/web/`:
```bash
cd apps/web && npx shadcn@latest add calendar
```

This will automatically install `react-day-picker` and `date-fns` as dependencies and create `src/components/ui/calendar.tsx`.

**Step 2: Verify the calendar component was created**

Check that `apps/web/src/components/ui/calendar.tsx` exists and exports a `Calendar` component.

**Step 3: Commit**

```bash
git add apps/web/src/components/ui/calendar.tsx apps/web/package.json package-lock.json
git commit -m "feat(ui): add ShadCN calendar component with react-day-picker"
```

---

### Task 2: Create the date-picker component

**Files:**
- Create: `apps/web/src/components/ui/date-picker.tsx`

**Step 1: Create the date-picker component**

Create `apps/web/src/components/ui/date-picker.tsx`:

```tsx
"use client";

import * as React from "react";
import { format } from "date-fns";
import { CalendarIcon } from "lucide-react";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

interface DatePickerProps {
  value?: Date;
  onChange: (date: Date | undefined) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
}

export function DatePicker({
  value,
  onChange,
  placeholder = "Pick a date",
  disabled = false,
  className,
}: DatePickerProps) {
  const [open, setOpen] = React.useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          disabled={disabled}
          className={cn(
            "w-full justify-start text-left font-normal",
            !value && "text-muted-foreground",
            className
          )}
        >
          <CalendarIcon className="size-4" />
          {value ? format(value, "MMM d, yyyy") : placeholder}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="single"
          selected={value}
          onSelect={(date) => {
            onChange(date);
            setOpen(false);
          }}
          initialFocus
        />
      </PopoverContent>
    </Popover>
  );
}
```

**Step 2: Commit**

```bash
git add apps/web/src/components/ui/date-picker.tsx
git commit -m "feat(ui): add date-picker component with popover calendar"
```

---

### Task 3: Create the time-picker component

**Files:**
- Create: `apps/web/src/components/ui/time-picker.tsx`

**Step 1: Create the time-picker component**

Create `apps/web/src/components/ui/time-picker.tsx`:

```tsx
"use client";

import * as React from "react";
import { ClockIcon } from "lucide-react";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

// Generate 96 time options in 15-minute increments
function generateTimeOptions(): { value: string; label: string }[] {
  const options: { value: string; label: string }[] = [];
  for (let hour = 0; hour < 24; hour++) {
    for (let minute = 0; minute < 60; minute += 15) {
      const value = `${hour.toString().padStart(2, "0")}:${minute
        .toString()
        .padStart(2, "0")}`;
      const displayHour = hour === 0 ? 12 : hour > 12 ? hour - 12 : hour;
      const period = hour < 12 ? "AM" : "PM";
      const label = `${displayHour}:${minute
        .toString()
        .padStart(2, "0")} ${period}`;
      options.push({ value, label });
    }
  }
  return options;
}

const TIME_OPTIONS = generateTimeOptions();

interface TimePickerProps {
  value?: string;
  onChange: (time: string | undefined) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
}

export function TimePicker({
  value,
  onChange,
  placeholder = "Pick a time",
  disabled = false,
  className,
}: TimePickerProps) {
  return (
    <Select value={value} onValueChange={onChange} disabled={disabled}>
      <SelectTrigger className={className}>
        <div className="flex items-center gap-2">
          <ClockIcon className="size-4 text-muted-foreground" />
          <SelectValue placeholder={placeholder} />
        </div>
      </SelectTrigger>
      <SelectContent position="popper" sideOffset={4} align="start">
        {TIME_OPTIONS.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
```

**Step 2: Commit**

```bash
git add apps/web/src/components/ui/time-picker.tsx
git commit -m "feat(ui): add time-picker component with 15-min increments"
```

---

### Task 4: Replace native date input in changelog version panel

**Files:**
- Modify: `apps/web/src/features/changelog/components/changelog-version-panel.tsx`

**Step 1: Update imports**

Add the DatePicker import and `parseISO` from date-fns. Remove the `Input` import if no longer used (but it's still used for other fields, so keep it).

Add to imports:
```tsx
import { parseISO, format } from "date-fns";
import { DatePicker } from "@/components/ui/date-picker";
```

**Step 2: Replace the date input**

In the version metadata grid (around lines 448-455), replace:
```tsx
<div className="space-y-2">
  <Label htmlFor="panel-date">Date</Label>
  <Input
    id="panel-date"
    type="date"
    value={date}
    onChange={(e) => setDate(e.target.value)}
  />
</div>
```

With:
```tsx
<div className="space-y-2">
  <Label>Date</Label>
  <DatePicker
    value={date ? parseISO(date) : undefined}
    onChange={(d) => setDate(d ? format(d, "yyyy-MM-dd") : new Date().toISOString().split("T")[0])}
  />
</div>
```

Note: The `date` state is stored as a "YYYY-MM-DD" string (used by the database). We convert to/from `Date` objects at the component boundary.

**Step 3: Verify the build compiles**

Run: `npm run build:web`
Expected: Build succeeds with no errors.

**Step 4: Commit**

```bash
git add apps/web/src/features/changelog/components/changelog-version-panel.tsx
git commit -m "refactor(changelog): replace native date input with DatePicker component"
```

---

### Task 5: Update component docs

**Files:**
- Modify: `apps/web/src/components/CLAUDE.md`

**Step 1: Add calendar, date-picker, time-picker to the installed ShadCN components list**

In `apps/web/src/components/CLAUDE.md`, update the "Installed ShadCN Components" line to include `calendar` in alphabetical order, and add a note about `date-picker` and `time-picker` as custom components.

**Step 2: Commit**

```bash
git add apps/web/src/components/CLAUDE.md
git commit -m "docs: add date-picker and time-picker to component docs"
```
