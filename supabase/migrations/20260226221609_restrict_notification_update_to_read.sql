drop policy "Users can update own notifications" on public.notifications;

create policy "Users can mark own notifications as read"
  on public.notifications for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and is_read = true);
