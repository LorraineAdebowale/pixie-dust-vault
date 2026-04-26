CREATE OR REPLACE FUNCTION public.generate_invite_code(_name text)
RETURNS text
LANGUAGE plpgsql
SET search_path TO public
AS $function$
DECLARE
  prefix text;
  suffix text;
  candidate text;
  exists_already boolean;
  attempts int := 0;
BEGIN
  prefix := upper(regexp_replace(coalesce(_name, ''), '[^A-Za-z0-9]', '', 'g'));
  IF length(prefix) < 3 THEN
    prefix := 'SUB';
  ELSE
    prefix := substring(prefix, 1, 3);
  END IF;

  LOOP
    suffix := lpad(floor(random() * 10000)::int::text, 4, '0');
    candidate := prefix || '-' || suffix;

    SELECT EXISTS (
      SELECT 1 FROM public.shared_subjects WHERE invite_code = candidate
    ) INTO exists_already;

    EXIT WHEN NOT exists_already OR attempts > 50;
    attempts := attempts + 1;
  END LOOP;

  IF exists_already THEN
    candidate := prefix || '-' || extract(epoch from clock_timestamp())::bigint::text;
  END IF;

  RETURN candidate;
END;
$function$;