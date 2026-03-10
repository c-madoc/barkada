import { LayoutDashboard, Users, Settings, Newspaper, LifeBuoy, MessageSquare, FlaskConical, BarChart3 } from "lucide-react";
import type { LucideIcon } from "lucide-react";

export interface NavItem {
  title: string;
  href: string;
  icon: LucideIcon;
}

export const navItems: NavItem[] = [
  { title: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
];

export const adminNavItems: NavItem[] = [
  { title: "Dashboard", href: "/admin/dashboard", icon: LayoutDashboard },
  { title: "Users & Access", href: "/admin/users", icon: Users },
  { title: "Updates", href: "/admin/updates", icon: Newspaper },
  { title: "Support", href: "/admin/support", icon: MessageSquare },
  { title: "Settings", href: "/admin/settings", icon: Settings },
  { title: "Playground", href: "/admin/playground", icon: FlaskConical },
  { title: "AI Usage", href: "/admin/ai-usage", icon: BarChart3 },
];

export interface PageRoute {
  title: string;
  description: string;
}

const pageRoutes: Record<string, PageRoute> = {
  "/dashboard": {
    title: "Dashboard",
    description: "Your overview and quick actions",
  },
  "/settings": {
    title: "Settings",
    description: "Manage your account and preferences",
  },
  "/admin/dashboard": {
    title: "Admin Dashboard",
    description: "Overview and system status",
  },
  "/admin/users": {
    title: "Users & Access",
    description: "Manage users, invitations, and waitlist.",
  },
  "/admin/settings": {
    title: "App Settings",
    description: "Configure application settings",
  },
  "/admin/updates": {
    title: "Updates",
    description: "Manage changelog, announcements, and blog posts",
  },
  "/dashboard/updates": {
    title: "Updates",
    description: "See what's new",
  },
  "/dashboard/support": {
    title: "Support",
    description: "Get help or track your requests",
  },
  "/admin/support": {
    title: "Support Centre",
    description: "Manage support tickets and feedback",
  },
  "/admin/playground": {
    title: "AI Agent",
    description: "AI assistant with database tools",
  },
  "/admin/ai-usage": {
    title: "AI Usage",
    description: "AI model usage analytics and cost tracking",
  },
};

export function getPageRoute(pathname: string): PageRoute | undefined {
  if (pageRoutes[pathname]) return pageRoutes[pathname];
  // Prefix match (e.g., /settings/password → /settings)
  const prefix = Object.keys(pageRoutes)
    .filter((key) => pathname.startsWith(key + "/"))
    .sort((a, b) => b.length - a.length)[0];
  return prefix ? pageRoutes[prefix] : undefined;
}
