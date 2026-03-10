-- Allow users to update their own push tokens (for token refresh)
create policy "Users can update own push tokens"
  on public.push_tokens for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
