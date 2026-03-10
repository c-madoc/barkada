"use client";

import { usePathname } from "next/navigation";
import { useSidebar } from "@/components/ui/sidebar";
import { HamburgerButton } from "@/components/hamburger-button";
import { getPageRoute } from "@/lib/nav";
import { APP_NAME } from "@/lib/config";
import { NotificationBell } from "@/components/notification-bell";

export function MobileHeader({ userId }: { userId: string }) {
  const pathname = usePathname();
  const page = getPageRoute(pathname);
  const { openMobile, setOpenMobile } = useSidebar();

  return (
    <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b bg-background px-4 md:hidden">
      <div className="min-w-0">
        <h1 className="text-sm font-semibold leading-tight truncate">
          {page?.title ?? APP_NAME}
        </h1>
        {page?.description && (
          <p className="text-xs text-muted-foreground leading-tight truncate">
            {page.description}
          </p>
        )}
      </div>
      <div className="flex items-center gap-1">
        <NotificationBell userId={userId} />
        <HamburgerButton
          isOpen={openMobile}
          onClick={() => setOpenMobile(!openMobile)}
        />
      </div>
    </header>
  );
}
