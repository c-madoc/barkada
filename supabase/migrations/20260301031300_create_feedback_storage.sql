-- Create feedback-attachments storage bucket
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'feedback-attachments',
  'feedback-attachments',
  false,
  10485760, -- 10MB
  ARRAY['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'application/pdf', 'text/plain', 'application/zip']
);

-- Users can upload to their own ticket folders
CREATE POLICY "Users can upload feedback attachments"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'feedback-attachments'
    AND (storage.foldername(name))[1] IN (
      SELECT id::text FROM public.feedback_tickets WHERE user_id = auth.uid()
    )
  );

-- Users can view attachments on their own tickets
CREATE POLICY "Users can view own feedback attachments"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'feedback-attachments'
    AND (
      (storage.foldername(name))[1] IN (
        SELECT id::text FROM public.feedback_tickets WHERE user_id = auth.uid()
      )
      OR public.is_admin()
    )
  );

-- Admins can upload to any ticket folder
CREATE POLICY "Admins can upload feedback attachments"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'feedback-attachments'
    AND public.is_admin()
  );

-- Admins can delete attachments
CREATE POLICY "Admins can delete feedback attachments"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'feedback-attachments'
    AND public.is_admin()
  );
