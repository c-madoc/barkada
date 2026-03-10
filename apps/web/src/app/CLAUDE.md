# App Directory

## Purpose

Next.js App Router pages and layouts. Route groups: `(marketing)` public, `(auth)` auth/callback, `(dashboard)` protected.

## UI/UX Standards

### Container Widths

| Context | Class | Width |
|---------|-------|-------|
| Marketing pages | `max-w-6xl mx-auto px-4 sm:px-6 lg:px-8` | 1152px |
| Dashboard pages | Full width in sidebar layout, content `p-4 md:p-6` | -- |
| Auth pages | `max-w-4xl mx-auto` (animated two-panel layout) | 896px |

### Spacing Scale

| Use | Class | Size |
|-----|-------|------|
| Section gaps | `space-y-8` | 32px |
| Card padding | `p-6` | 24px |
| Form field gaps | `space-y-4` | 16px |
| Inline element gaps | `gap-2` | 8px |
| Page header to content | `mb-8` | 32px |

### Content Page Spacing

Reader-style pages (changelog, activity feed, blog) use more generous spacing than form/table pages:

| Use | Class | Size |
|-----|-------|------|
| Between content blocks | `pb-14` | 56px |
| Filter pills to content | `space-y-8` | 32px |
| Items within a block | `space-y-2` | 8px |

### Dark Mode Card Philosophy

Cards should feel like subtle surface lifts, not distinct boxes. The `--card` token in dark mode is only slightly lighter than `--background` (lightness gap ~0.025 in OKLCH). Avoid adding extra shadows or borders that make cards feel heavy. Let the content define the visual hierarchy, not the container.

### Responsive

- Mobile-first. Breakpoints: `sm` (640px) / `md` (768px) / `lg` (1024px) / `xl` (1280px)
- Grids: stack on mobile -> 2-col at `md` -> 3-col at `lg`

### Mobile Dashboard Header

On mobile (`md:hidden`), the dashboard uses a `MobileHeader` client component (`src/components/mobile-header.tsx`):
- Shows page title + description (looked up via `getPageRoute()` from `src/lib/nav.ts`)
- `SidebarTrigger` (hamburger) on the right side
- Height: `h-14`, padding: `px-4`
- Page titles are hidden on mobile in page content (`hidden md:block`) since the header shows them
- Nav drawer slides from top (full-width `Sheet side="top"`) instead of left side

### Layout Strategy

| Context | Method |
|---------|--------|
| Dashboard content grids | CSS Grid (`grid-cols-1 md:grid-cols-2 lg:grid-cols-3`) |
| Forms | Single column, max-width constrained |
| Marketing hero | Flexbox |
| Marketing feature grids | CSS Grid |

### Dashboard Page Template

```tsx
<div className="space-y-8">
  <div className="flex items-center justify-between">
    <div>
      <h1 className="text-3xl font-bold tracking-tight">Page Title</h1>
      <p className="text-muted-foreground">Brief description.</p>
    </div>
    <div className="flex items-center gap-2">
      <Button variant="outline">Secondary</Button>
      <Button>Primary Action</Button>
    </div>
  </div>
  {/* Content area */}
</div>
```

### Marketing Page Structure

- Hero: `text-4xl sm:text-5xl lg:text-6xl font-bold`, subtext, 1-2 CTA buttons
- Sections: alternating content blocks with `py-16 sm:py-24` vertical padding
- Section headings: centered `text-3xl font-bold` with `text-muted-foreground` subtext
- Full-width sections with `max-w-6xl mx-auto` content constraint

### Breadcrumbs

- Dashboard pages with depth > 1 only (not on root /dashboard)
- Placed above page title
- Style: `text-sm text-muted-foreground` with `/` separators
- Current page not linked, ancestors linked

### Page Actions Placement

| Action type | Position |
|------------|----------|
| Primary | Top-right of page header (aligned with title) |
| Destructive | Bottom of page or inside confirmation dialog, never in header |
| Bulk actions | Above data table when items are selected |
