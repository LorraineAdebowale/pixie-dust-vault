
-- 1) Three universal statuses: draft / published / archived
ALTER TABLE public.files
  DROP CONSTRAINT IF EXISTS files_status_check;
ALTER TABLE public.files
  ADD CONSTRAINT files_status_check
  CHECK (status IN ('draft', 'published', 'archived'));

-- 2) Helper: does the supplied tag-name array contain any tag whose
--    category is 'personal' for the given owner? Used to enforce the
--    "strictest wins" privacy rule — a single personal tag on a file
--    hides it from every subscriber even when other tags are public.
CREATE OR REPLACE FUNCTION public.tags_have_personal(_user_id uuid, _tag_names text[])
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
      FROM public.tags t
     WHERE t.user_id = _user_id
       AND t.category = 'personal'
       AND lower(t.name) = ANY (
         SELECT lower(x) FROM unnest(COALESCE(_tag_names, '{}'::text[])) AS x
       )
  );
$$;

-- 3) Suggest the smart-default status for a new asset based on the
--    channel categories of its initial tags. Personal/1:1 → publish
--    instantly; group/public → buffer as draft. No tags → publish
--    (defaults to the user's personal workspace).
CREATE OR REPLACE FUNCTION public.suggest_default_status(_user_id uuid, _tag_names text[])
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH cats AS (
    SELECT DISTINCT t.category
      FROM public.tags t
     WHERE t.user_id = _user_id
       AND lower(t.name) = ANY (
         SELECT lower(x) FROM unnest(COALESCE(_tag_names, '{}'::text[])) AS x
       )
  )
  SELECT CASE
    WHEN EXISTS (SELECT 1 FROM cats WHERE category IN ('personal','one_to_one'))
      THEN 'published'
    WHEN EXISTS (SELECT 1 FROM cats WHERE category IN ('group','public'))
      THEN 'draft'
    ELSE 'published'
  END;
$$;

-- 4) Rebuild subscriber SELECT policies on files to enforce the
--    "personal-tag wins" rule.
DROP POLICY IF EXISTS "Subscribers can view shared published files" ON public.files;
CREATE POLICY "Subscribers can view shared published files"
  ON public.files
  FOR SELECT
  TO authenticated
  USING (
    status = 'published'
    AND NOT public.tags_have_personal(files.user_id, files.tags)
    AND EXISTS (
      SELECT 1
        FROM public.user_accessible_owner_tags(auth.uid()) uat
       WHERE uat.owner_id = files.user_id
         AND uat.tag = ANY (files.tags)
    )
  );

DROP POLICY IF EXISTS "Subscribers can view files via topic tags" ON public.files;
CREATE POLICY "Subscribers can view files via topic tags"
  ON public.files
  FOR SELECT
  TO authenticated
  USING (
    status = 'published'
    AND NOT public.tags_have_personal(files.user_id, files.tags)
    AND EXISTS (
      SELECT 1
        FROM public.user_accessible_topic_owner_tags(auth.uid()) uat
       WHERE uat.owner_id = files.user_id
         AND uat.tag = ANY (files.tags)
    )
  );

DROP POLICY IF EXISTS "Subscribers can view files via topic_assets" ON public.files;
CREATE POLICY "Subscribers can view files via topic_assets"
  ON public.files
  FOR SELECT
  TO authenticated
  USING (
    status = 'published'
    AND NOT public.tags_have_personal(files.user_id, files.tags)
    AND EXISTS (
      SELECT 1
        FROM public.topic_assets ta
        JOIN public.topics t ON t.id = ta.topic_id
       WHERE ta.file_id = files.id
         AND t.visibility = 'shared'
         AND public.is_topic_subscriber(t.id, auth.uid())
    )
  );

-- 5) Same gate on the asset_tags subscriber view policy, so the
--    tags themselves are also hidden when the host file is private.
DROP POLICY IF EXISTS "Subscribers can view asset_tags for shared files" ON public.asset_tags;
CREATE POLICY "Subscribers can view asset_tags for shared files"
  ON public.asset_tags
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
        FROM public.files f
        JOIN public.tags t ON t.id = asset_tags.tag_id
       WHERE f.id = asset_tags.file_id
         AND NOT public.tags_have_personal(f.user_id, f.tags)
         AND EXISTS (
           SELECT 1
             FROM public.user_accessible_owner_tags(auth.uid()) uat
            WHERE uat.owner_id = f.user_id
              AND uat.tag = t.name
         )
    )
  );
