"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

const supabase = createClient();

export function SuspensionGuard({ userId }: { userId: string }) {
  const router = useRouter();
  const routerRef = useRef(router);
  routerRef.current = router;

  useEffect(() => {
    if (!userId) return;

    let cancelled = false;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    async function subscribe() {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session || cancelled) return;

      channel = supabase
        .channel(`suspension:${userId}:${Date.now()}`)
        .on(
          "postgres_changes",
          {
            event: "UPDATE",
            schema: "public",
            table: "profiles",
            filter: `id=eq.${userId}`,
          },
          (payload) => {
            const row = payload.new as Record<string, unknown>;
            // Defensive check: only act on events for THIS user's profile
            if (row.id !== userId) return;
            // Only react to events that actually include a status field
            if (!("status" in row)) return;
            const status = row.status;
            if (status === "suspended") {
              routerRef.current.replace("/dashboard/suspended");
            } else if (
              status === "active" &&
              window.location.pathname.startsWith("/dashboard/suspended")
            ) {
              // Only redirect to dashboard when user is on the suspended page
              // and gets unsuspended — don't redirect from other pages
              routerRef.current.replace("/dashboard");
            }
          }
        )
        .subscribe((status, err) => {
          if (err) {
            console.error("[suspension-guard] Realtime error:", err.message);
          }
        });
    }

    subscribe();

    return () => {
      cancelled = true;
      if (channel) {
        supabase.removeChannel(channel);
      }
    };
  }, [userId]);

  return null;
}
