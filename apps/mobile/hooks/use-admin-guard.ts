import { useEffect, useRef } from "react";
import { useRouter } from "expo-router";
import { useAuth } from "@/providers/auth-provider";

/**
 * Watches the user's role via Realtime and navigates away from admin screens
 * when their role is downgraded from admin to user.
 */
export function useAdminGuard() {
  const router = useRouter();
  const { profile } = useAuth();
  const prevRoleRef = useRef<string | null>(null);

  useEffect(() => {
    if (!profile) return;

    if (
      prevRoleRef.current !== null &&
      prevRoleRef.current === "admin" &&
      profile.role !== "admin"
    ) {
      router.replace("/(app)/(tabs)/you");
    }

    prevRoleRef.current = profile.role;
  }, [profile?.role, router]);
}
