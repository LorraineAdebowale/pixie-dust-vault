CREATE OR REPLACE FUNCTION public.redeem_topic_invite(_code text)
 RETURNS TABLE(topic_id uuid, name text, slug text, already_subscribed boolean)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_topic public.topics;
  v_uid uuid := auth.uid();
  v_existed boolean;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  SELECT * INTO v_topic FROM public.topics t
    WHERE t.invite_code = upper(_code) AND t.visibility = 'shared';
  IF v_topic.id IS NULL THEN RAISE EXCEPTION 'Invalid invite code'; END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.topic_subscriptions ts
    WHERE ts.topic_id = v_topic.id AND ts.user_id = v_uid
  ) INTO v_existed;

  IF NOT v_existed AND v_topic.user_id <> v_uid THEN
    INSERT INTO public.topic_subscriptions (topic_id, user_id) VALUES (v_topic.id, v_uid);
  END IF;

  RETURN QUERY SELECT v_topic.id, v_topic.name, v_topic.slug, v_existed;
END;
$function$;