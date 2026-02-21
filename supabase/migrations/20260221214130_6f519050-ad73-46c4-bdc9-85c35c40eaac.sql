
-- Create mood_boards table
CREATE TABLE public.mood_boards (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  title TEXT NOT NULL DEFAULT 'Untitled Board',
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.mood_boards ENABLE ROW LEVEL SECURITY;

-- RLS policies
CREATE POLICY "Users can view their own boards"
ON public.mood_boards FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own boards"
ON public.mood_boards FOR INSERT
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own boards"
ON public.mood_boards FOR UPDATE
USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own boards"
ON public.mood_boards FOR DELETE
USING (auth.uid() = user_id);

-- Trigger for updated_at
CREATE TRIGGER update_mood_boards_updated_at
BEFORE UPDATE ON public.mood_boards
FOR EACH ROW
EXECUTE FUNCTION public.handle_updated_at();
