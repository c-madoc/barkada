-- Create app_settings key-value table
CREATE TABLE public.app_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL DEFAULT '""'::jsonb,
  updated_at timestamptz DEFAULT now() NOT NULL,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL
);

-- Enable RLS
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

-- Only admins can read app settings
CREATE POLICY "Admins can read app_settings"
  ON public.app_settings FOR SELECT
  USING (public.is_admin());

-- Only admins can insert app settings
CREATE POLICY "Admins can insert app_settings"
  ON public.app_settings FOR INSERT
  WITH CHECK (public.is_admin());

-- Only admins can update app settings
CREATE POLICY "Admins can update app_settings"
  ON public.app_settings FOR UPDATE
  USING (public.is_admin());

-- Only admins can delete app settings
CREATE POLICY "Admins can delete app_settings"
  ON public.app_settings FOR DELETE
  USING (public.is_admin());

-- Auto-update updated_at on change
CREATE TRIGGER set_app_settings_updated_at
  BEFORE UPDATE ON public.app_settings
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();
