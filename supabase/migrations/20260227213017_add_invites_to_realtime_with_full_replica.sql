-- Add invites table to the Realtime publication so subscribers receive change events
alter publication supabase_realtime add table public.invites;

-- Use FULL replica identity so UPDATE events include all columns in both old and new tuples.
-- This is required for Realtime filters on UPDATE events to work reliably.
alter table public.invites replica identity full;
