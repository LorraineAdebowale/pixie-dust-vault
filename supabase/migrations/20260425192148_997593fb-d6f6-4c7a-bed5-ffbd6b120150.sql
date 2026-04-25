ALTER TABLE public.files REPLICA IDENTITY FULL;
ALTER TABLE public.mood_boards REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime ADD TABLE public.files;
ALTER PUBLICATION supabase_realtime ADD TABLE public.mood_boards;