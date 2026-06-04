CREATE TABLE public.tag_inheritance_rules (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL,
  child_tag text NOT NULL,
  parent_tag text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, child_tag, parent_tag),
  CHECK (child_tag <> parent_tag)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.tag_inheritance_rules TO authenticated;
GRANT ALL ON public.tag_inheritance_rules TO service_role;

ALTER TABLE public.tag_inheritance_rules ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage their own tag rules"
  ON public.tag_inheritance_rules
  FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE INDEX tag_rules_user_child_idx ON public.tag_inheritance_rules (user_id, child_tag);

CREATE OR REPLACE FUNCTION public.expand_tags_with_parents(_user_id uuid, _tags text[])
RETURNS text[]
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  result text[];
BEGIN
  WITH RECURSIVE walk(tag) AS (
    SELECT lower(trim(t)) FROM unnest(coalesce(_tags, '{}'::text[])) AS t
    WHERE t IS NOT NULL AND trim(t) <> ''
    UNION
    SELECT lower(trim(r.parent_tag))
    FROM public.tag_inheritance_rules r
    JOIN walk w ON lower(r.child_tag) = w.tag
    WHERE r.user_id = _user_id
  )
  SELECT array_agg(DISTINCT tag ORDER BY tag) INTO result FROM walk WHERE tag <> '';
  RETURN COALESCE(result, '{}'::text[]);
END;
$$;

GRANT EXECUTE ON FUNCTION public.expand_tags_with_parents(uuid, text[]) TO authenticated;