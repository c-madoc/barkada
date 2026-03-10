-- Rename changelog_last_seen_at to updates_last_seen_at
ALTER TABLE public.profiles
  RENAME COLUMN changelog_last_seen_at TO updates_last_seen_at;

-- Create announcements table
CREATE TABLE public.announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  body text NOT NULL DEFAULT '',
  category text CHECK (category IN ('general', 'maintenance', 'community', 'event')),
  image_url text,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  published_at timestamptz,
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Updated_at trigger (reuse existing function)
CREATE TRIGGER set_announcements_updated_at
  BEFORE UPDATE ON public.announcements
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- Indexes
CREATE INDEX idx_announcements_published
  ON public.announcements (published_at DESC)
  WHERE status = 'published';

-- RLS
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;

-- Users can read published announcements
CREATE POLICY "Users can read published announcements"
  ON public.announcements FOR SELECT
  TO authenticated
  USING (status = 'published');

-- Admins can read all announcements
CREATE POLICY "Admins can read all announcements"
  ON public.announcements FOR SELECT
  TO authenticated
  USING (public.is_admin());

-- Admins can insert announcements
CREATE POLICY "Admins can insert announcements"
  ON public.announcements FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

-- Admins can update announcements
CREATE POLICY "Admins can update announcements"
  ON public.announcements FOR UPDATE
  TO authenticated
  USING (public.is_admin());

-- Admins can delete announcements
CREATE POLICY "Admins can delete announcements"
  ON public.announcements FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- Enable Realtime
ALTER TABLE public.announcements REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime ADD TABLE public.announcements;

-- Storage bucket for announcement images
INSERT INTO storage.buckets (id, name, public)
VALUES ('announcements', 'announcements', true)
ON CONFLICT (id) DO NOTHING;

-- Storage policies: anyone can read, admins can upload/update/delete
CREATE POLICY "Public read access for announcement images"
  ON storage.objects FOR SELECT
  TO public
  USING (bucket_id = 'announcements');

CREATE POLICY "Admins can upload announcement images"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'announcements' AND public.is_admin());

CREATE POLICY "Admins can update announcement images"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (bucket_id = 'announcements' AND public.is_admin());

CREATE POLICY "Admins can delete announcement images"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (bucket_id = 'announcements' AND public.is_admin());
