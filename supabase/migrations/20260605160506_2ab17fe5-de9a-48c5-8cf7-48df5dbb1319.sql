ALTER TABLE public.tags ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT 'personal';
ALTER TABLE public.tags DROP CONSTRAINT IF EXISTS tags_category_check;
ALTER TABLE public.tags ADD CONSTRAINT tags_category_check CHECK (category IN ('one_to_one','group','public','personal'));
CREATE INDEX IF NOT EXISTS tags_user_category_idx ON public.tags(user_id, category);