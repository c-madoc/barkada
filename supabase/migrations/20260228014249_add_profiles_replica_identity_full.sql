-- Ensure Realtime UPDATE events for the profiles table include ALL columns,
-- not just the changed ones. Without this, partial events (e.g. from a
-- last_seen update) arrive missing role/name/avatar fields, which client
-- handlers interpret as defaults — corrupting the live profile state and
-- causing admin users to be incorrectly redirected.
alter table public.profiles replica identity full;
