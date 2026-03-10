-- Recovery codes table
CREATE TABLE public.mfa_recovery_codes (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid REFERENCES auth.users ON DELETE CASCADE NOT NULL,
  code_hash text NOT NULL,
  used_at timestamptz,
  created_at timestamptz DEFAULT now() NOT NULL
);

-- Index for lookups by user
CREATE INDEX idx_mfa_recovery_codes_user_id ON public.mfa_recovery_codes(user_id);

-- RLS
ALTER TABLE public.mfa_recovery_codes ENABLE ROW LEVEL SECURITY;

-- Users can read their own codes (to check count of unused codes)
CREATE POLICY "Users can view own recovery codes"
  ON public.mfa_recovery_codes FOR SELECT
  USING (auth.uid() = user_id);

-- Users can delete their own codes (for regeneration)
CREATE POLICY "Users can delete own recovery codes"
  ON public.mfa_recovery_codes FOR DELETE
  USING (auth.uid() = user_id);

-- Users can insert their own codes
CREATE POLICY "Users can insert own recovery codes"
  ON public.mfa_recovery_codes FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- Users can update their own codes (mark as used)
CREATE POLICY "Users can update own recovery codes"
  ON public.mfa_recovery_codes FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Feature flag
INSERT INTO public.app_settings (key, value)
VALUES ('mfa_enabled', 'true'::jsonb)
ON CONFLICT (key) DO NOTHING;
