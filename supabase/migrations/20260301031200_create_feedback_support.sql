-- ============================================================
-- Feedback & Support System
-- ============================================================

-- feedback_tickets: one row per support ticket
CREATE TABLE public.feedback_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  assigned_to uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  category text NOT NULL CHECK (category IN ('bug_report', 'feature_request', 'question', 'account_issue')),
  priority text NOT NULL DEFAULT 'low' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved', 'closed')),
  subject text NOT NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  closed_at timestamptz
);

-- feedback_messages: threaded replies on tickets
CREATE TABLE public.feedback_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL REFERENCES public.feedback_tickets(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  body text NOT NULL,
  is_internal boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- feedback_attachments: files on tickets or messages
CREATE TABLE public.feedback_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL REFERENCES public.feedback_tickets(id) ON DELETE CASCADE,
  message_id uuid REFERENCES public.feedback_messages(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  file_name text NOT NULL,
  file_path text NOT NULL,
  file_size integer NOT NULL,
  content_type text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Indexes
CREATE INDEX idx_feedback_tickets_user_created ON public.feedback_tickets(user_id, created_at DESC);
CREATE INDEX idx_feedback_tickets_status_created ON public.feedback_tickets(status, created_at DESC);
CREATE INDEX idx_feedback_tickets_assigned_status ON public.feedback_tickets(assigned_to, status);
CREATE INDEX idx_feedback_tickets_priority_status ON public.feedback_tickets(priority, status);
CREATE INDEX idx_feedback_messages_ticket_created ON public.feedback_messages(ticket_id, created_at);
CREATE INDEX idx_feedback_attachments_ticket ON public.feedback_attachments(ticket_id);

-- updated_at trigger
CREATE TRIGGER set_feedback_tickets_updated_at
  BEFORE UPDATE ON public.feedback_tickets
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- ============================================================
-- RLS
-- ============================================================
ALTER TABLE public.feedback_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feedback_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feedback_attachments ENABLE ROW LEVEL SECURITY;

-- Tickets: users see own, admins see all
CREATE POLICY "Users can view own tickets"
  ON public.feedback_tickets FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());

CREATE POLICY "Users can create tickets"
  ON public.feedback_tickets FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Users can update own tickets (reopen)"
  ON public.feedback_tickets FOR UPDATE TO authenticated
  USING (user_id = auth.uid() AND status = 'resolved')
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Admins can update any ticket"
  ON public.feedback_tickets FOR UPDATE TO authenticated
  USING (public.is_admin());

-- Messages: users see non-internal on own tickets, admins see all
CREATE POLICY "Users can view messages on own tickets"
  ON public.feedback_messages FOR SELECT TO authenticated
  USING (
    (is_internal = false AND EXISTS (
      SELECT 1 FROM public.feedback_tickets t WHERE t.id = ticket_id AND t.user_id = auth.uid()
    ))
    OR public.is_admin()
  );

CREATE POLICY "Users can add messages to own tickets"
  ON public.feedback_messages FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND is_internal = false
    AND EXISTS (
      SELECT 1 FROM public.feedback_tickets t WHERE t.id = ticket_id AND t.user_id = auth.uid()
    )
  );

CREATE POLICY "Admins can add messages to any ticket"
  ON public.feedback_messages FOR INSERT TO authenticated
  WITH CHECK (public.is_admin() AND user_id = auth.uid());

-- Attachments: users see on own tickets, admins see all
CREATE POLICY "Users can view attachments on own tickets"
  ON public.feedback_attachments FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.feedback_tickets t WHERE t.id = ticket_id AND t.user_id = auth.uid()
    )
    OR public.is_admin()
  );

CREATE POLICY "Users can add attachments to own tickets"
  ON public.feedback_attachments FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.feedback_tickets t WHERE t.id = ticket_id AND t.user_id = auth.uid()
    )
  );

CREATE POLICY "Admins can add attachments to any ticket"
  ON public.feedback_attachments FOR INSERT TO authenticated
  WITH CHECK (public.is_admin() AND user_id = auth.uid());

-- ============================================================
-- Feature flag
-- ============================================================
INSERT INTO public.app_settings (key, value)
VALUES ('feedback_enabled', 'true')
ON CONFLICT (key) DO NOTHING;
