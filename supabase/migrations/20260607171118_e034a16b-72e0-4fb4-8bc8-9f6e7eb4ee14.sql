CREATE OR REPLACE FUNCTION public.files_in_shared_channels()
RETURNS SETOF uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT DISTINCT f.id
  FROM public.files f
  WHERE f.user_id = auth.uid()
    AND (
      EXISTS (
        SELECT 1
        FROM public.channel_assets ca
        JOIN public.channels c ON c.id = ca.channel_id
        WHERE ca.file_id = f.id
          AND c.audience IN ('one_to_one', 'group', 'public')
      )
      OR EXISTS (
        SELECT 1
        FROM public.channel_tags ct
        JOIN public.channels c ON c.id = ct.channel_id
        WHERE c.user_id = f.user_id
          AND c.audience IN ('one_to_one', 'group', 'public')
          AND lower(ct.tag) = ANY (
            SELECT lower(x) FROM unnest(COALESCE(f.tags, '{}'::text[])) AS x
          )
      )
    )
$$;

GRANT EXECUTE ON FUNCTION public.files_in_shared_channels() TO authenticated;