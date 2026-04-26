-- Fix ambiguous column references in redeem_subject_invite and preview_subject_by_code
-- The OUT parameter names (subject_id, name, etc.) collided with column names in the SELECT.

CREATE OR REPLACE FUNCTION public.redeem_subject_invite(_code text)
 RETURNS TABLE(subject_id uuid, name text, already_subscribed boolean)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_subject public.shared_subjects;
  v_uid uuid := auth.uid();
  v_existed boolean;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT * INTO v_subject FROM public.shared_subjects s WHERE s.invite_code = upper(_code);
  IF v_subject.id IS NULL THEN
    RAISE EXCEPTION 'Invalid invite code';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.subject_subscriptions ss
    WHERE ss.subject_id = v_subject.id AND ss.user_id = v_uid
  ) INTO v_existed;

  IF NOT v_existed AND v_subject.owner_id <> v_uid THEN
    INSERT INTO public.subject_subscriptions (subject_id, user_id)
    VALUES (v_subject.id, v_uid);
  END IF;

  subject_id := v_subject.id;
  name := v_subject.name;
  already_subscribed := v_existed;
  RETURN NEXT;
END;
$function$;

CREATE OR REPLACE FUNCTION public.preview_subject_by_code(_code text)
 RETURNS TABLE(id uuid, name text, description text, color text, icon text, owner_id uuid, tag_count integer, subscriber_count integer)
 LANGUAGE plpgsql
 STABLE
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  RETURN QUERY
  SELECT
    s.id,
    s.name,
    s.description,
    s.color,
    s.icon,
    s.owner_id,
    (SELECT count(*)::int FROM public.subject_tags st WHERE st.subject_id = s.id),
    (SELECT count(*)::int FROM public.subject_subscriptions sub WHERE sub.subject_id = s.id)
  FROM public.shared_subjects s
  WHERE s.invite_code = upper(_code);
END;
$function$;