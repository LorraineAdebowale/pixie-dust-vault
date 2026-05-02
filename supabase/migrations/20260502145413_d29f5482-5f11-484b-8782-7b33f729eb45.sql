-- Allow subscribers of a shared Topic to read files that were manually added
-- to that topic (topic_assets), even if those files don't share a tag with
-- the topic's tag rules. Without this, "Add assets" in a shared topic would
-- be invisible to students.
CREATE POLICY "Subscribers can view files via topic_assets"
ON public.files
FOR SELECT
TO authenticated
USING (
  status = 'published'
  AND EXISTS (
    SELECT 1
    FROM public.topic_assets ta
    JOIN public.topics t ON t.id = ta.topic_id
    WHERE ta.file_id = files.id
      AND t.visibility = 'shared'
      AND public.is_topic_subscriber(t.id, auth.uid())
  )
);