CREATE POLICY "Subscribers can read topic-shared file objects"
ON storage.objects FOR SELECT
TO authenticated
USING (
  bucket_id = 'files' AND EXISTS (
    SELECT 1 FROM public.files f
    WHERE f.storage_path = storage.objects.name
      AND f.status = 'published'
      AND (
        EXISTS (
          SELECT 1 FROM public.user_accessible_topic_owner_tags(auth.uid()) uat
          WHERE uat.owner_id = f.user_id AND uat.tag = ANY(f.tags)
        )
        OR EXISTS (
          SELECT 1 FROM public.topic_assets ta
          JOIN public.topics t ON t.id = ta.topic_id
          WHERE ta.file_id = f.id
            AND t.visibility = 'shared'
            AND public.is_topic_subscriber(t.id, auth.uid())
        )
      )
  )
);