"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useProfile } from "@/hooks/use-profile";

export function AdminGuard({ userId }: { userId: string }) {
  const router = useRouter();
  const { role, loaded } = useProfile(userId);
  const prevRoleRef = useRef<string | null>(null);

  useEffect(() => {
    if (!loaded) return;

    if (
      prevRoleRef.current !== null &&
      prevRoleRef.current === "admin" &&
      role !== "admin"
    ) {
      router.replace("/dashboard");
    }

    prevRoleRef.current = role;
  }, [role, loaded, router]);

  return null;
}
