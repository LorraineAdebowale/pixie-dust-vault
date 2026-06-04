-- Tighten subject_subscriptions INSERT
DROP POLICY IF EXISTS "Users can subscribe themselves" ON public.subject_subscriptions;
DROP POLICY IF EXISTS "Users can insert their own subscriptions" ON public.subject_subscriptions;
DROP POLICY IF EXISTS "Users insert own subscription" ON public.subject_subscriptions;
CREATE POLICY "Users can subscribe to existing subjects"
ON public.subject_subscriptions
FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = user_id
  AND EXISTS (SELECT 1 FROM public.shared_subjects s WHERE s.id = subject_id)
);

-- Tighten topic_subscriptions INSERT
DROP POLICY IF EXISTS "Users can subscribe themselves" ON public.topic_subscriptions;
DROP POLICY IF EXISTS "Users can insert their own subscriptions" ON public.topic_subscriptions;
DROP POLICY IF EXISTS "Users insert own topic subscription" ON public.topic_subscriptions;
CREATE POLICY "Users can subscribe to shared topics"
ON public.topic_subscriptions
FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = user_id
  AND EXISTS (
    SELECT 1 FROM public.topics t
    WHERE t.id = topic_id AND t.visibility = 'shared'
  )
);

-- Storage policy: enforce published status
DROP POLICY IF EXISTS "Subscribers can read shared file objects" ON storage.objects;
CREATE POLICY "Subscribers can read shared file objects"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'files'
  AND EXISTS (
    SELECT 1
    FROM public.files f
    JOIN public.user_accessible_owner_tags(auth.uid()) uat(owner_id, tag)
      ON uat.owner_id = f.user_id AND uat.tag = ANY(f.tags)
    WHERE f.storage_path = storage.objects.name
      AND f.status = 'published'
  )
);

-- Fix slugify search_path
CREATE OR REPLACE FUNCTION public.slugify(_input text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT trim(both '-' from regexp_replace(
    lower(regexp_replace(coalesce(_input,''), '[^a-zA-Z0-9\s-]', '', 'g')),
    '[\s-]+', '-', 'g'
  ));
$$;

-- Add asset_tags and tags to realtime (files is already added)
ALTER TABLE public.asset_tags REPLICA IDENTITY FULL;
ALTER TABLE public.tags REPLICA IDENTITY FULL;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname='supabase_realtime' AND schemaname='public' AND tablename='asset_tags') THEN
    EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.asset_tags';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname='supabase_realtime' AND schemaname='public' AND tablename='tags') THEN
    EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.tags';
  END IF;
END $$;