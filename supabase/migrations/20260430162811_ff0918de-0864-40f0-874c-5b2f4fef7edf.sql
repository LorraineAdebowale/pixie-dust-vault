-- Backfill slugs for existing note/canvas/lesson rows that don't have them yet,
-- so the new universal /c/:slug route can address them.
UPDATE public.files f
SET slug = sub.candidate
FROM (
  SELECT
    id,
    user_id,
    -- Build candidate: slugify(name) suffixed with first 6 chars of id to avoid collisions per user.
    (
      COALESCE(NULLIF(public.slugify(name), ''), 'untitled')
      || '-' || substring(id::text, 1, 6)
    ) AS candidate
  FROM public.files
  WHERE slug IS NULL AND type IN ('note','canvas','bookmark')
) sub
WHERE f.id = sub.id;

-- Make sure new note/canvas rows mirror their type into kind for the new content router.
UPDATE public.files
SET kind = type
WHERE type IN ('note','canvas') AND kind = 'upload';

-- Index slug for fast lookups (per-user uniqueness already enforced informally via uniqueSlug).
CREATE INDEX IF NOT EXISTS files_slug_idx ON public.files(slug) WHERE slug IS NOT NULL;
CREATE INDEX IF NOT EXISTS files_user_kind_idx ON public.files(user_id, kind);