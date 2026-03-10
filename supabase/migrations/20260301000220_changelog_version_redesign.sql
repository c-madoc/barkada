-- Drop old changelog_entries table and related objects
DROP TABLE IF EXISTS public.changelog_entries CASCADE;

-- Create changelog_versions table
CREATE TABLE public.changelog_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  version text NOT NULL,
  date date NOT NULL DEFAULT CURRENT_DATE,
  tag text CHECK (tag IS NULL OR tag IN ('Latest', 'Major', 'Beta', 'Hotfix')),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  published_at timestamptz,
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Create changelog_items table
CREATE TABLE public.changelog_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  version_id uuid NOT NULL REFERENCES public.changelog_versions(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('new_feature', 'improvement', 'bug_fix', 'deprecated')),
  title text NOT NULL,
  description text DEFAULT '',
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz DEFAULT now()
);

-- Enable RLS on both tables
ALTER TABLE public.changelog_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.changelog_items ENABLE ROW LEVEL SECURITY;

-- changelog_versions RLS policies
CREATE POLICY "Users can read published versions"
  ON public.changelog_versions FOR SELECT
  TO authenticated
  USING (status = 'published');

CREATE POLICY "Admins can read all versions"
  ON public.changelog_versions FOR SELECT
  TO authenticated
  USING (public.is_admin());

CREATE POLICY "Admins can create versions"
  ON public.changelog_versions FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

CREATE POLICY "Admins can update versions"
  ON public.changelog_versions FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "Admins can delete versions"
  ON public.changelog_versions FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- changelog_items RLS policies
CREATE POLICY "Users can read items of published versions"
  ON public.changelog_items FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.changelog_versions v
      WHERE v.id = version_id AND v.status = 'published'
    )
  );

CREATE POLICY "Admins can read all items"
  ON public.changelog_items FOR SELECT
  TO authenticated
  USING (public.is_admin());

CREATE POLICY "Admins can create items"
  ON public.changelog_items FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

CREATE POLICY "Admins can update items"
  ON public.changelog_items FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "Admins can delete items"
  ON public.changelog_items FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- Index for user-facing queries (published versions, newest first)
CREATE INDEX idx_changelog_versions_published
  ON public.changelog_versions (published_at DESC)
  WHERE status = 'published';

-- Index for items by version
CREATE INDEX idx_changelog_items_version
  ON public.changelog_items (version_id, sort_order);

-- Updated_at trigger for versions
CREATE TRIGGER set_changelog_versions_updated_at
  BEFORE UPDATE ON public.changelog_versions
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- Enable Realtime for changelog_versions (for unread badge)
ALTER PUBLICATION supabase_realtime ADD TABLE public.changelog_versions;
ALTER TABLE public.changelog_versions REPLICA IDENTITY FULL;
