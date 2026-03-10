# Dashboard Routes

## Purpose
Protected app area behind authentication. Sidebar layout with main content region. This is where all authenticated feature pages live.

## Relationships
- **Depends on:** `components/app-sidebar.tsx` for sidebar navigation, `lib/supabase/server.ts` for user data, `features/auth/actions.ts` for sign-out
- **Depended on by:** Nothing — these are leaf routes

## Decisions
- "Server-component-first pages" — Dashboard pages are async server components that fetch data directly. No client-side data fetching or loading states needed for initial page load.
- "ShadCN Sidebar component for layout" — Uses the full ShadCN `SidebarProvider` / `Sidebar` system with collapsible support, not a custom sidebar.
- "Profile data from database, not JWT" — The dashboard page queries the `profiles` table for display name rather than reading `user.user_metadata`, ensuring data is always fresh.

## Patterns
- Layout wraps children in `SidebarProvider` + `AppSidebar` + `MobileHeader` + main content area
- On mobile, `MobileHeader` shows page title/description and hamburger trigger; page-level h1 blocks use `hidden md:block` to avoid duplication
- On mobile, `AppSidebar` renders a top-sliding `Sheet` instead of the ShadCN `Sidebar` component; page routes are defined in `src/lib/nav.ts` (`pageRoutes` / `getPageRoute`)
- Pages fetch user via `supabase.auth.getUser()`, then query related data from tables
- Fallback display: uses `user.email` if `profile.first_name` is not set
- Error/loading/not-found boundaries at route-group root — one set covers all dashboard sub-routes. `loading.tsx` shows a generic page skeleton, `error.tsx` is a client component showing error details in dev only, `not-found.tsx` shows a friendly 404. All use the centered empty-state pattern (icon + heading + description + CTA button).

## Gotchas
- Auth protection is handled by `proxy.ts` redirect — unauthenticated requests never reach these pages. The `if (!user) redirect("/login")` in the dashboard page is a safety net, not the primary auth gate.
- New pages in this group automatically get the sidebar layout — just create `src/app/(dashboard)/your-page/page.tsx`
