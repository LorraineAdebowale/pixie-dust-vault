-- =========================================================
-- Phase 1: Asset Manager foundation
-- =========================================================

-- 1. Real tags table (user-scoped) + asset_tags join
CREATE TABLE IF NOT EXISTS public.tags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  name text NOT NULL,
  color text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, name)
);

ALTER TABLE public.tags ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage their own tags"
  ON public.tags
  FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS public.asset_tags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  file_id uuid NOT NULL REFERENCES public.files(id) ON DELETE CASCADE,
  tag_id uuid NOT NULL REFERENCES public.tags(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (file_id, tag_id)
);

CREATE INDEX IF NOT EXISTS idx_asset_tags_file ON public.asset_tags(file_id);
CREATE INDEX IF NOT EXISTS idx_asset_tags_tag  ON public.asset_tags(tag_id);

ALTER TABLE public.asset_tags ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owners manage their own asset_tags"
  ON public.asset_tags
  FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Subscribers can see asset_tags for files they can access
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
        AND EXISTS (
          SELECT 1 FROM public.user_accessible_owner_tags(auth.uid()) uat
          WHERE uat.owner_id = f.user_id AND uat.tag = t.name
        )
    )
  );

-- 2. Extend files with new asset-manager columns
ALTER TABLE public.files
  ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'upload',
  ADD COLUMN IF NOT EXISTS slug text,
  ADD COLUMN IF NOT EXISTS url text,
  ADD COLUMN IF NOT EXISTS hero_image_url text,
  ADD COLUMN IF NOT EXISTS hero_prompt text,
  ADD COLUMN IF NOT EXISTS body text,
  ADD COLUMN IF NOT EXISTS blog_mode boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'published';

-- Backfill kind from existing 'type' values where possible
UPDATE public.files
SET kind = CASE
  WHEN type = 'note'   THEN 'note'
  WHEN type = 'canvas' THEN 'canvas'
  ELSE 'upload'
END
WHERE kind = 'upload' AND type IN ('note','canvas');

-- All existing files = published (Sam's view stays intact during transition)
UPDATE public.files SET status = 'published' WHERE status IS NULL OR status = '';

-- Constraints
ALTER TABLE public.files
  DROP CONSTRAINT IF EXISTS files_kind_check;
ALTER TABLE public.files
  ADD CONSTRAINT files_kind_check
  CHECK (kind IN ('upload','link','lesson','note','canvas'));

ALTER TABLE public.files
  DROP CONSTRAINT IF EXISTS files_status_check;
ALTER TABLE public.files
  ADD CONSTRAINT files_status_check
  CHECK (status IN ('draft','published'));

-- Slug must be unique per user (when present)
CREATE UNIQUE INDEX IF NOT EXISTS files_user_slug_unique
  ON public.files(user_id, slug)
  WHERE slug IS NOT NULL;

-- 3. Update RLS so subscribers only see PUBLISHED shared files
DROP POLICY IF EXISTS "Subscribers can view shared files" ON public.files;
CREATE POLICY "Subscribers can view shared published files"
  ON public.files
  FOR SELECT
  TO authenticated
  USING (
    status = 'published'
    AND EXISTS (
      SELECT 1
      FROM public.user_accessible_owner_tags(auth.uid()) uat
      WHERE uat.owner_id = files.user_id
        AND uat.tag = ANY (files.tags)
    )
  );

-- 4. Keep files.tags text[] in sync from asset_tags (back-compat)
CREATE OR REPLACE FUNCTION public.sync_files_tags_from_asset_tags()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_file_id uuid;
BEGIN
  v_file_id := COALESCE(NEW.file_id, OLD.file_id);
  UPDATE public.files f
  SET tags = COALESCE((
    SELECT array_agg(DISTINCT t.name ORDER BY t.name)
    FROM public.asset_tags at
    JOIN public.tags t ON t.id = at.tag_id
    WHERE at.file_id = v_file_id
  ), '{}'::text[]),
  updated_at = now()
  WHERE f.id = v_file_id;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS asset_tags_sync_ins ON public.asset_tags;
CREATE TRIGGER asset_tags_sync_ins
AFTER INSERT ON public.asset_tags
FOR EACH ROW EXECUTE FUNCTION public.sync_files_tags_from_asset_tags();

DROP TRIGGER IF EXISTS asset_tags_sync_del ON public.asset_tags;
CREATE TRIGGER asset_tags_sync_del
AFTER DELETE ON public.asset_tags
FOR EACH ROW EXECUTE FUNCTION public.sync_files_tags_from_asset_tags();

-- 5. Backfill: turn existing files.tags text[] into rows in tags + asset_tags
DO $$
DECLARE
  r record;
  t_name text;
  t_id uuid;
BEGIN
  FOR r IN SELECT id, user_id, tags FROM public.files WHERE tags IS NOT NULL AND array_length(tags,1) > 0 LOOP
    FOREACH t_name IN ARRAY r.tags LOOP
      IF t_name IS NULL OR length(trim(t_name)) = 0 THEN CONTINUE; END IF;
      INSERT INTO public.tags (user_id, name)
        VALUES (r.user_id, t_name)
        ON CONFLICT (user_id, name) DO NOTHING;
      SELECT id INTO t_id FROM public.tags WHERE user_id = r.user_id AND name = t_name;
      INSERT INTO public.asset_tags (file_id, tag_id, user_id)
        VALUES (r.id, t_id, r.user_id)
        ON CONFLICT (file_id, tag_id) DO NOTHING;
    END LOOP;
  END LOOP;
END $$;

-- 6. Helper: generate URL slug from title
CREATE OR REPLACE FUNCTION public.slugify(_input text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT trim(both '-' from regexp_replace(
    lower(regexp_replace(coalesce(_input,''), '[^a-zA-Z0-9\s-]', '', 'g')),
    '[\s-]+', '-', 'g'
  ));
$$;
