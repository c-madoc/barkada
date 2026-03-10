# Components

## Purpose

Shared UI components. ShadCN components in `ui/`, app-level components at root.

## UI/UX Standards

### Installed ShadCN Components

accordion, alert, avatar, badge, breadcrumb, button, calendar, card, chart, dialog, dropdown-menu, input, label, popover, select, separator, sheet, sidebar, skeleton, sonner, table, tabs, tooltip

Install new components: `npx shadcn@latest add <component>`

### Custom Composite Components

- **`date-picker.tsx`** — Popover + Calendar wrapper. Props: `value` (Date), `onChange`, `placeholder`, `disabled`, `className`. Stores/displays dates; convert to/from strings at the usage site.
- **`time-picker.tsx`** — Select-based time picker with 15-min increments. Props: `value` (24h string like "13:30"), `onChange`, `placeholder`, `disabled`, `className`. Displays as 12h format ("1:30 PM").

### Form Conventions

- Labels above inputs, all fields required by default (mark optional with "(optional)")
- Errors below field: `text-sm text-destructive`
- Field grouping: `space-y-4` container
- Form actions: right-aligned. Primary button right, cancel/secondary left
- Button loading: disable + loading text ("Saving...", "Creating..."). Never spinner inside button
- Validation: server-side primary via server actions. Client-side only for immediate feedback (email format, password strength)

### Card Usage

- Use for grouped content: settings sections, data items, stats, feature blocks
- Never use cards as page-level wrappers
- Card header: `CardTitle` + `CardDescription`, actions in `CardAction`

### Loading States

- Skeleton blocks matching the target layout shape
- Skeleton rows for tabular/list data
- Button loading: disabled state + loading text

### Empty States

- Centered layout: muted icon (`size={48}`) + heading + description + CTA button
- Description explains what will appear once data exists
- CTA is the action to create the first item

### Error States

- Field errors: inline below the field in `text-sm text-destructive`
- Section errors: destructive `Alert` component
- Page errors: error boundary with friendly message + retry button
- Async failures: toast via Sonner
- Never show raw error messages to users

### Button Variant Usage

| Variant | Use for |
|---------|---------|
| `default` | Primary actions, CTAs |
| `secondary` | Less prominent actions |
| `outline` | Secondary actions in headers, toggles |
| `ghost` | Inline actions, nav items, cancel buttons |
| `link` | Text-style navigation |
| `destructive` | Delete, remove, dangerous actions |

### Dashboard Polish Patterns

These patterns create the "clean, airy" feel across the dashboard. Apply where appropriate — not every component needs all of them.

**Pill-shaped filters:** Use `rounded-full px-4` on filter/toggle buttons (not all buttons — only category filters, tag selectors, and similar toggle groups). Keep standard `rounded-md` for action buttons.

**Light description text:** Use `font-light` on secondary descriptive text in content pages (changelog item descriptions, notification bodies, card descriptions). Do NOT apply to form labels, table cells, or navigation text.

**Card hover nudge:** Use `hover:translate-x-0.5 transition-all` on list-style cards (timeline items, feed items). This gives a subtle spatial response. Do NOT apply to form cards, settings cards, or static containers.

**Card corner radius:** Use `rounded-xl` (not `rounded-lg`) on content cards in reader-style pages. Form/settings cards keep `rounded-lg` or the ShadCN Card default.

**Timeline gradients:** Vertical timeline lines should use `bg-gradient-to-b from-border via-border to-transparent` to fade out at the bottom rather than ending abruptly.

### Sub-Page Navigation (Settings-Style)

Pages with sidebar sub-navigation (e.g., settings with Profile/Password/Appearance sections):

- **Desktop (`md`+):** Vertical nav links in a sidebar aside (`md:w-48 lg:w-56`)
- **Mobile (below `md`):** `Select` dropdown showing the active section, navigates on change
- Pattern lives in the nav component — show `Select` with `md:hidden`, show link list with `hidden md:flex`
- Use `useRouter().push()` on `Select` `onValueChange` for client-side navigation
- Reference implementation: `src/features/settings/components/settings-nav.tsx`

### Mobile Patterns

- **Class ordering:** Mobile-first. Default classes are mobile, enhanced with `sm:` → `md:` → `lg:`
- **Touch targets:** Minimum `size-10` (40px) on tappable elements. ShadCN `size="icon"` buttons need `className="size-10"` override
- **Stacking:** Use `flex-col sm:flex-row` for button groups and `grid-cols-1 sm:grid-cols-2` for form field pairs
- **Padding:** Dashboard content uses `p-4 md:p-6`
- **Mobile nav:** `AppSidebar` bypasses the ShadCN `Sidebar` on mobile and renders a standalone `Sheet side="top"` containing `MobileNav`. The `MobileHeader` component (in header bar) shows page context and hamburger trigger on right.
- **Page title deduplication:** Page-level h1 + description blocks use `hidden md:block` on mobile since `MobileHeader` already shows this info via `getPageRoute()` from `src/lib/nav.ts`
