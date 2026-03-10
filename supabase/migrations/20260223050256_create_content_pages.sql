-- Create content_pages table
CREATE TABLE public.content_pages (
  slug text PRIMARY KEY,
  title text NOT NULL,
  content text NOT NULL DEFAULT '',
  updated_at timestamptz DEFAULT now() NOT NULL,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL
);

-- Enable RLS
ALTER TABLE public.content_pages ENABLE ROW LEVEL SECURITY;

-- Anyone can read content pages (public-facing)
CREATE POLICY "Anyone can read content_pages"
  ON public.content_pages FOR SELECT
  USING (true);

-- Only admins can insert content pages
CREATE POLICY "Admins can insert content_pages"
  ON public.content_pages FOR INSERT
  WITH CHECK (public.is_admin());

-- Only admins can update content pages
CREATE POLICY "Admins can update content_pages"
  ON public.content_pages FOR UPDATE
  USING (public.is_admin());

-- Only admins can delete content pages
CREATE POLICY "Admins can delete content_pages"
  ON public.content_pages FOR DELETE
  USING (public.is_admin());

-- Auto-update updated_at on change
CREATE TRIGGER set_content_pages_updated_at
  BEFORE UPDATE ON public.content_pages
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- Seed fixed content page slugs with empty content
INSERT INTO public.content_pages (slug, title) VALUES
  ('privacy-policy', 'Privacy Policy'),
  ('terms-of-service', 'Terms of Service'),
  ('cookie-policy', 'Cookie Policy'),
  ('acceptable-use', 'Acceptable Use Policy');
