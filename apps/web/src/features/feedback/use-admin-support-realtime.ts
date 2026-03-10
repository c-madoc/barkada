"use client";

import { useEffect, useRef } from "react";
import { createClient } from "@/lib/supabase/client";

const supabase = createClient();

interface UseAdminSupportRealtimeOptions {
  selectedTicketId: string | null;
  onTicketsChange: () => void;
  onDetailChange: () => void;
}

/**
 * Subscribes to feedback_tickets and feedback_messages changes via
 * Supabase Realtime. Calls onTicketsChange() on any ticket list change,
 * and onDetailChange() when the currently selected ticket is affected.
 *
 * Follows the auth-before-subscribe pattern required by @supabase/ssr.
 */
export function useAdminSupportRealtime({
  selectedTicketId,
  onTicketsChange,
  onDetailChange,
}: UseAdminSupportRealtimeOptions) {
  // Use refs so the callbacks inside the realtime handler always see
  // the latest values without re-subscribing on every render.
  const selectedTicketIdRef = useRef(selectedTicketId);
  selectedTicketIdRef.current = selectedTicketId;

  const onTicketsChangeRef = useRef(onTicketsChange);
  onTicketsChangeRef.current = onTicketsChange;

  const onDetailChangeRef = useRef(onDetailChange);
  onDetailChangeRef.current = onDetailChange;

  useEffect(() => {
    let cancelled = false;
    let cleanup: (() => void) | undefined;

    async function setup() {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session || cancelled) return;

      const channel = supabase
        .channel(`admin-support:${Date.now()}`)
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "feedback_tickets",
          },
          () => {
            if (cancelled) return;
            onTicketsChangeRef.current();
          }
        )
        .on(
          "postgres_changes",
          {
            event: "UPDATE",
            schema: "public",
            table: "feedback_tickets",
          },
          (payload) => {
            if (cancelled) return;
            onTicketsChangeRef.current();
            // If the updated ticket is the one currently selected, refresh detail
            if (
              selectedTicketIdRef.current &&
              (payload.new as { id?: string })?.id ===
                selectedTicketIdRef.current
            ) {
              onDetailChangeRef.current();
            }
          }
        )
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "feedback_messages",
          },
          (payload) => {
            if (cancelled) return;
            // A new message means the ticket list preview may have changed
            onTicketsChangeRef.current();
            // If this message belongs to the selected ticket, refresh detail
            if (
              selectedTicketIdRef.current &&
              (payload.new as { ticket_id?: string })?.ticket_id ===
                selectedTicketIdRef.current
            ) {
              onDetailChangeRef.current();
            }
          }
        )
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "feedback_attachments",
          },
          (payload) => {
            if (cancelled) return;
            // If this attachment belongs to the selected ticket, refresh detail
            if (
              selectedTicketIdRef.current &&
              (payload.new as { ticket_id?: string })?.ticket_id ===
                selectedTicketIdRef.current
            ) {
              onDetailChangeRef.current();
            }
          }
        )
        .subscribe((status, err) => {
          if (err) {
            console.error("[admin-support] Realtime subscription error:", err);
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
