
-- Add locked flag to tags and files
ALTER TABLE public.tags ADD COLUMN IF NOT EXISTS locked boolean NOT NULL DEFAULT false;
ALTER TABLE public.files ADD COLUMN IF NOT EXISTS locked boolean NOT NULL DEFAULT false;

-- Per-user vault PIN settings
CREATE TABLE IF NOT EXISTS public.vault_settings (
  user_id uuid PRIMARY KEY,
  pin_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.vault_settings TO authenticated;
GRANT ALL ON public.vault_settings TO service_role;

ALTER TABLE public.vault_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage their own vault settings"
ON public.vault_settings
FOR ALL TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.touch_vault_settings()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

DROP TRIGGER IF EXISTS vault_settings_touch ON public.vault_settings;
CREATE TRIGGER vault_settings_touch BEFORE UPDATE ON public.vault_settings
FOR EACH ROW EXECUTE FUNCTION public.touch_vault_settings();
