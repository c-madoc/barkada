-- Fix search_path on all invite functions for security
alter function public.validate_invite_token(text) set search_path = 'public';
alter function public.create_invite(text, text) set search_path = 'public';
alter function public.accept_invite_for_user() set search_path = 'public';
alter function public.get_invite_stats() set search_path = 'public';
alter function public.admin_get_invites(text, text, int, int) set search_path = 'public';
