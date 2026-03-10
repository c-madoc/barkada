"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

interface MobileNavDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: React.ReactNode;
}

/**
 * Full-screen drawer that slides from top. Unlike Radix Sheet, this closes
 * instantly (no exit animation) on route changes so there's no flash of the
 * old page content during navigation.
 */
export function MobileNavDrawer({
  open,
  onOpenChange,
  children,
}: MobileNavDrawerProps) {
  const pathname = usePathname();
  const prevPathname = useRef(pathname);
  const [mounted, setMounted] = useState(false);
  const [visible, setVisible] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // Animated open/close
  useEffect(() => {
    clearTimeout(closeTimer.current);

    if (open) {
      setMounted(true);
      // Double rAF ensures the DOM paints before the transition starts
      requestAnimationFrame(() => {
        requestAnimationFrame(() => setVisible(true));
      });
    } else {
      setVisible(false);
      closeTimer.current = setTimeout(() => setMounted(false), 300);
    }

    return () => clearTimeout(closeTimer.current);
  }, [open]);

  // Instant close on route change — no exit animation
  useEffect(() => {
    if (pathname !== prevPathname.current) {
      prevPathname.current = pathname;
      if (mounted) {
        clearTimeout(closeTimer.current);
        setVisible(false);
        setMounted(false);
      }
      if (open) onOpenChange(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  // Body scroll lock
  useEffect(() => {
    if (!mounted) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [mounted]);

  // Escape key
  const handleClose = useCallback(() => onOpenChange(false), [onOpenChange]);
  useEffect(() => {
    if (!mounted) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") handleClose();
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [mounted, handleClose]);

  if (!mounted) return null;

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true">
      {/* Backdrop */}
      <div
        className={cn(
          "absolute inset-0 bg-black/50 transition-opacity duration-300",
          visible ? "opacity-100" : "opacity-0"
        )}
        onClick={handleClose}
        aria-hidden="true"
      />
      {/* Panel */}
      <div
        className={cn(
          "absolute inset-x-0 top-0 h-dvh bg-background transition-transform duration-300 ease-in-out",
          visible ? "translate-y-0" : "-translate-y-full"
        )}
      >
        {children}
      </div>
    </div>
  );
}
