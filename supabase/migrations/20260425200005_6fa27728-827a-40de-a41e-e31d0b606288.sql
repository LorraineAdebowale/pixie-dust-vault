-- Allow 'note' and 'canvas' as file types
ALTER TABLE public.files DROP CONSTRAINT IF EXISTS files_type_check;
ALTER TABLE public.files ADD CONSTRAINT files_type_check
CHECK (type = ANY (ARRAY['image', 'document', 'video', 'audio', 'bookmark', 'note', 'canvas']));

-- Drop the standalone notes table — notes are now files
DROP TABLE IF EXISTS public.notes;