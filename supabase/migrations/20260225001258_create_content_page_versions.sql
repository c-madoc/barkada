-- Create content_page_versions table
CREATE TABLE public.content_page_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL REFERENCES public.content_pages(slug) ON DELETE CASCADE,
  version_number integer NOT NULL,
  name text NOT NULL,
  content text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  UNIQUE (slug, version_number)
);

-- Enable RLS
ALTER TABLE public.content_page_versions ENABLE ROW LEVEL SECURITY;

-- Only admins can read versions
CREATE POLICY "Admins can read content_page_versions"
  ON public.content_page_versions FOR SELECT
  USING (public.is_admin());

-- Only admins can insert versions
CREATE POLICY "Admins can insert content_page_versions"
  ON public.content_page_versions FOR INSERT
  WITH CHECK (public.is_admin());

-- Only admins can update versions (rename)
CREATE POLICY "Admins can update content_page_versions"
  ON public.content_page_versions FOR UPDATE
  USING (public.is_admin());

-- Only admins can delete versions
CREATE POLICY "Admins can delete content_page_versions"
  ON public.content_page_versions FOR DELETE
  USING (public.is_admin());

-- Seed v1 for any content pages that already have non-empty content
INSERT INTO public.content_page_versions (slug, version_number, name, content, created_by)
SELECT slug, 1, 'v1', content, updated_by
FROM public.content_pages
WHERE content != '';
