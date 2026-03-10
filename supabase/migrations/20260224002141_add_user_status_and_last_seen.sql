-- Add status and last_seen columns to profiles
ALTER TABLE public.profiles
ADD COLUMN status text DEFAULT 'active' NOT NULL,
ADD COLUMN last_seen timestamptz,
ADD COLUMN suspended_reason text;

-- Add check constraint for valid status values
ALTER TABLE public.profiles
ADD CONSTRAINT profiles_status_check CHECK (status IN ('active', 'suspended'));

-- Index for filtering by status
CREATE INDEX idx_profiles_status ON public.profiles(status);

-- Index for sorting/filtering by last_seen
CREATE INDEX idx_profiles_last_seen ON public.profiles(last_seen);

-- Composite index for common admin query patterns (status + role)
CREATE INDEX idx_profiles_status_role ON public.profiles(status, role);
