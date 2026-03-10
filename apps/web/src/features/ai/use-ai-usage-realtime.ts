"use client";

import { useEffect, useRef } from "react";
import { createClient } from "@/lib/supabase/client";

const supabase = createClient();

interface UseAIUsageRealtimeOptions {
  onUsageChange: () => void;
}

/**
 * Subscribes to ai_usage_log INSERT events via Supabase Realtime.
 * Calls onUsageChange() to trigger a data refetch.
 */
export function useAIUsageRealtime({
  onUsageChange,
}: UseAIUsageRealtimeOptions) {
  const onUsageChangeRef = useRef(onUsageChange);
  onUsageChangeRef.current = onUsageChange;

  useEffect(() => {
    let cancelled = false;
    let cleanup: (() => void) | undefined;

    async function setup() {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session || cancelled) return;

      const channel = supabase
        .channel(`admin-ai-usage:${Date.now()}`)
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "ai_usage_log",
          },
          () => {
            if (cancelled) return;
            onUsageChangeRef.current();
          }
        )
        .subscribe((status, err) => {
          if (err) {
            console.error("[admin-ai-usage] Realtime subscription error:", err);
          }
        });

      if (!cancelled) {
        cleanup = () => {
          supabase.removeChannel(channel);
        };
      } else {
        supabase.removeChannel(channel);
      }
    }

    setup();

    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, []);
}
