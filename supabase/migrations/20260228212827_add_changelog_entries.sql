-- Create changelog_entries table
CREATE TABLE public.changelog_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  body text DEFAULT '',
  category text NOT NULL CHECK (category IN ('new_feature', 'improvement', 'bug_fix', 'announcement')),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  published_at timestamptz,
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  send_notification boolean DEFAULT false,
  action_url text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Add changelog_last_seen_at to profiles for unread tracking
ALTER TABLE public.profiles ADD COLUMN changelog_last_seen_at timestamptz;

-- Enable RLS
ALTER TABLE public.changelog_entries ENABLE ROW LEVEL SECURITY;

-- All authenticated users can read published entries
CREATE POLICY "Users can read published changelog entries"
  ON public.changelog_entries FOR SELECT
  TO authenticated
  USING (status = 'published');

-- Admins can read all entries (drafts + published)
CREATE POLICY "Admins can read all changelog entries"
  ON public.changelog_entries FOR SELECT
  TO authenticated
  USING (public.is_admin());

-- Admins can insert
CREATE POLICY "Admins can create changelog entries"
  ON public.changelog_entries FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

-- Admins can update
CREATE POLICY "Admins can update changelog entries"
  ON public.changelog_entries FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Admins can delete
CREATE POLICY "Admins can delete changelog entries"
  ON public.changelog_entries FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- Index for user-facing queries (published entries, newest first)
CREATE INDEX idx_changelog_entries_published
  ON public.changelog_entries (published_at DESC)
  WHERE status = 'published';

-- Updated_at trigger
CREATE TRIGGER set_changelog_entries_updated_at
  BEFORE UPDATE ON public.changelog_entries
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();
