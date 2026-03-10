# Merge Blog into Updates Admin Page

**Date:** 2026-03-03
**Status:** Approved

## Summary

Merge the standalone admin blog page into the admin updates page as a third tab alongside Changelog and Announcements. Remove the separate Blog sidebar link and `/admin/blog` route.

## Design

### What changes

1. **ViewSwitcher** — Add a third tab: `Changelog | Announcements | Blog` with post count badge
2. **UpdatesContent** — Add blog posts data prop, render `BlogPostTable` when `?view=blog` is selected. "New" button becomes "New Post" for blog view
3. **Admin Updates page.tsx** — Fetch blog posts alongside changelog/announcements (parallel fetch)
4. **Sidebar nav** — Remove the "Blog" admin link from `adminNavItems` in `lib/nav.ts`
5. **Page header** — Update description to "Manage changelog, announcements, and blog posts"
6. **Blog table** — Keeps its search + category/status filter dropdowns as-is within the tab
7. **Delete `/admin/blog/` route** — Remove the standalone page since it's now inside updates
8. **`pageRoutes`** — Remove the `/admin/blog` entry from `lib/nav.ts`
9. **Feature flag** — Blog tab visibility still gated by `blog_enabled` setting (tab hidden when disabled)

### What doesn't change

- Blog post table component, panel, actions, queries — all stay the same
- Public-facing `/blog` pages — untouched
- Mobile blog UI — untouched
- Changelog and announcements behavior — untouched
