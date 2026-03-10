"use client";

import { useEffect, useRef } from "react";
import { createClient } from "@/lib/supabase/client";

const supabase = createClient();

interface UseUserSupportRealtimeOptions {
  userId: string;
  selectedTicketId: string | null;
  onTicketsChange: () => void;
  onDetailChange: () => void;
}

/**
 * Subscribes to feedback changes relevant to a specific user.
 * Tickets are filtered by user_id. Messages trigger detail refresh
 * only when they match the currently selected ticket.
 *
 * Follows the auth-before-subscribe pattern required by @supabase/ssr.
 */
export function useUserSupportRealtime({
  userId,
  selectedTicketId,
  onTicketsChange,
  onDetailChange,
}: UseUserSupportRealtimeOptions) {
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
        .channel(`user-support:${userId}:${Date.now()}`)
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "feedback_tickets",
            filter: `user_id=eq.${userId}`,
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
            filter: `user_id=eq.${userId}`,
          },
          (payload) => {
            if (cancelled) return;
            onTicketsChangeRef.current();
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
            const ticketId = (payload.new as { ticket_id?: string })
              ?.ticket_id;
            if (!ticketId) return;
            // Always refresh the list — a new message may update preview text
            onTicketsChangeRef.current();
            // If this message belongs to the selected ticket, refresh detail
            if (
              selectedTicketIdRef.current &&
              ticketId === selectedTicketIdRef.current
            ) {
              onDetailChangeRef.current();
            }
          }
        )
        .subscribe((status, err) => {
          if (err) {
            console.error("[user-support] Realtime subscription error:", err);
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
  }, [userId]);
}
