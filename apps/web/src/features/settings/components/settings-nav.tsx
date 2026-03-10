"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { User, Shield, Palette, Bell, UserPlus } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const allNavItems = [
  { title: "Profile", href: "/settings", icon: User },
  { title: "Security", href: "/settings/security", icon: Shield },
  { title: "Appearance", href: "/settings/appearance", icon: Palette },
  { title: "Notifications", href: "/settings/notifications", icon: Bell },
  { title: "Invites", href: "/settings/invites", icon: UserPlus },
];

interface SettingsNavProps {
  invitesEnabled?: boolean;
}

export function SettingsNav({ invitesEnabled = true }: SettingsNavProps) {
  const navItems = allNavItems.filter((item) => {
    if (item.href === "/settings/invites" && !invitesEnabled) return false;
    return true;
  });
  const pathname = usePathname();
  const router = useRouter();

  const activeItem =
    navItems.find((item) =>
      item.href === "/settings"
        ? pathname === "/settings"
        : pathname.startsWith(item.href)
    ) ?? navItems[0];

  return (
    <>
      {/* Mobile: dropdown select */}
      <div className="md:hidden">
        <Select
          value={activeItem.href}
          onValueChange={(value) => router.push(value)}
        >
          <SelectTrigger className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent position="popper" className="w-(--radix-select-trigger-width)">
            {navItems.map((item) => (
              <SelectItem key={item.href} value={item.href}>
                <item.icon className="size-4" />
                {item.title}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Desktop: sidebar nav */}
      <nav className="hidden md:flex flex-col gap-1">
        {navItems.map((item) => {
          const isActive =
            item.href === "/settings"
              ? pathname === "/settings"
              : pathname.startsWith(item.href);

          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                isActive
                  ? "bg-accent text-accent-foreground"
                  : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
              )}
            >
              <item.icon className="size-4" />
              {item.title}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
