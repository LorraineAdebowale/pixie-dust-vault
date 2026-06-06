
-- ============================================================
-- A. Backfill legacy data into topics tables (pre-rename)
-- ============================================================
INSERT INTO public.topics (user_id, name, description, color, icon, visibility, pinned, smart_type, legacy_playlist_id, created_at, updated_at)
SELECT p.user_id, p.title, p.description, p.color, p.icon, 'private', p.pinned, p.smart_type, p.id, p.created_at, p.updated_at
FROM public.playlists p
WHERE p.smart_type IS NULL
  AND NOT EXISTS (SELECT 1 FROM public.topics t WHERE t.legacy_playlist_id = p.id);

INSERT INTO public.topic_assets (user_id, topic_id, file_id, position, created_at)
SELECT pi.user_id, t.id, pi.file_id, COALESCE(pi.position, 0), pi.created_at
FROM public.playlist_items pi
JOIN public.topics t ON t.legacy_playlist_id = pi.playlist_id
WHERE NOT EXISTS (
  SELECT 1 FROM public.topic_assets ta
  WHERE ta.topic_id = t.id AND ta.file_id = pi.file_id
);

INSERT INTO public.topics (user_id, name, description, color, icon, visibility, invite_code, legacy_subject_id, created_at, updated_at)
SELECT s.owner_id, s.name, s.description, s.color, s.icon, 'shared', s.invite_code, s.id, s.created_at, s.updated_at
FROM public.shared_subjects s
WHERE NOT EXISTS (SELECT 1 FROM public.topics t WHERE t.legacy_subject_id = s.id);

INSERT INTO public.topic_tags (topic_id, tag, created_at)
SELECT t.id, st.tag, st.created_at
FROM public.subject_tags st
JOIN public.topics t ON t.legacy_subject_id = st.subject_id
WHERE NOT EXISTS (SELECT 1 FROM public.topic_tags tt WHERE tt.topic_id = t.id AND tt.tag = st.tag);

INSERT INTO public.topic_subscriptions (topic_id, user_id, created_at)
SELECT t.id, ss.user_id, ss.created_at
FROM public.subject_subscriptions ss
JOIN public.topics t ON t.legacy_subject_id = ss.subject_id
WHERE NOT EXISTS (
  SELECT 1 FROM public.topic_subscriptions ts WHERE ts.topic_id = t.id AND ts.user_id = ss.user_id
);

-- ============================================================
-- B. Add audience column, backfill from visibility
-- ============================================================
ALTER TABLE public.topics ADD COLUMN IF NOT EXISTS audience text NOT NULL DEFAULT 'personal';
UPDATE public.topics SET audience = CASE WHEN visibility = 'shared' THEN 'group' ELSE 'personal' END;
ALTER TABLE public.topics
  ADD CONSTRAINT topics_audience_check
  CHECK (audience IN ('personal','one_to_one','group','public'));

-- ============================================================
-- C. Drop legacy tables (after backfill)
-- ============================================================
DROP TABLE IF EXISTS public.subject_subscriptions CASCADE;
DROP TABLE IF EXISTS public.subject_tags CASCADE;
DROP TABLE IF EXISTS public.shared_subjects CASCADE;
DROP TABLE IF EXISTS public.playlist_items CASCADE;
DROP TABLE IF EXISTS public.playlists CASCADE;

-- ============================================================
-- D. Drop subject/topic helper functions (CASCADE drops dependent policies & triggers)
-- ============================================================
DROP FUNCTION IF EXISTS public.redeem_subject_invite(text) CASCADE;
DROP FUNCTION IF EXISTS public.preview_subject_by_code(text) CASCADE;
DROP FUNCTION IF EXISTS public.is_subject_owner(uuid, uuid) CASCADE;
DROP FUNCTION IF EXISTS public.is_subject_subscriber(uuid, uuid) CASCADE;
DROP FUNCTION IF EXISTS public.user_accessible_owner_tags(uuid) CASCADE;
DROP FUNCTION IF EXISTS public.generate_invite_code(text) CASCADE;
DROP FUNCTION IF EXISTS public.set_subject_invite_code() CASCADE;

DROP FUNCTION IF EXISTS public.is_topic_owner(uuid, uuid) CASCADE;
DROP FUNCTION IF EXISTS public.is_topic_subscriber(uuid, uuid) CASCADE;
DROP FUNCTION IF EXISTS public.user_accessible_topic_owner_tags(uuid) CASCADE;
DROP FUNCTION IF EXISTS public.redeem_topic_invite(text) CASCADE;
DROP FUNCTION IF EXISTS public.preview_topic_by_code(text) CASCADE;
DROP FUNCTION IF EXISTS public.generate_topic_invite_code(text) CASCADE;
DROP FUNCTION IF EXISTS public.set_topic_invite_code() CASCADE;
DROP FUNCTION IF EXISTS public.set_topic_slug() CASCADE;

-- ============================================================
-- E. Rename tables, columns, drop visibility
-- ============================================================
ALTER TABLE public.topics RENAME TO channels;
ALTER TABLE public.topic_assets RENAME TO channel_assets;
ALTER TABLE public.topic_tags RENAME TO channel_tags;
ALTER TABLE public.topic_subscriptions RENAME TO channel_subscriptions;

ALTER TABLE public.channel_assets RENAME COLUMN topic_id TO channel_id;
ALTER TABLE public.channel_tags RENAME COLUMN topic_id TO channel_id;
ALTER TABLE public.channel_subscriptions RENAME COLUMN topic_id TO channel_id;

ALTER TABLE public.channels DROP COLUMN IF EXISTS visibility;

-- ============================================================
-- F. Helper functions
-- ============================================================
CREATE OR REPLACE FUNCTION public.is_channel_owner(_channel_id uuid, _user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.channels WHERE id = _channel_id AND user_id = _user_id);
$$;

CREATE OR REPLACE FUNCTION public.is_channel_subscriber(_channel_id uuid, _user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.channel_subscriptions WHERE channel_id = _channel_id AND user_id = _user_id);
$$;

CREATE OR REPLACE FUNCTION public.user_accessible_channel_owner_tags(_user_id uuid)
RETURNS TABLE(owner_id uuid, tag text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT c.user_id AS owner_id, ct.tag
    FROM public.channels c
    JOIN public.channel_tags ct ON ct.channel_id = c.id
   WHERE c.audience = 'public'
      OR (c.audience IN ('one_to_one','group')
          AND EXISTS (SELECT 1 FROM public.channel_subscriptions cs
                       WHERE cs.channel_id = c.id AND cs.user_id = _user_id));
$$;

CREATE OR REPLACE FUNCTION public.generate_channel_invite_code(_name text)
RETURNS text LANGUAGE plpgsql SET search_path = public AS $$
DECLARE prefix text; suffix text; candidate text; exists_already boolean; attempts int := 0;
BEGIN
  prefix := upper(regexp_replace(coalesce(_name, ''), '[^A-Za-z0-9]', '', 'g'));
  IF length(prefix) < 3 THEN prefix := 'CHN'; ELSE prefix := substring(prefix, 1, 3); END IF;
  LOOP
    suffix := lpad(floor(random() * 10000)::int::text, 4, '0');
    candidate := prefix || '-' || suffix;
    SELECT EXISTS (SELECT 1 FROM public.channels WHERE invite_code = candidate) INTO exists_already;
    EXIT WHEN NOT exists_already OR attempts > 50;
    attempts := attempts + 1;
  END LOOP;
  IF exists_already THEN
    candidate := prefix || '-' || extract(epoch from clock_timestamp())::bigint::text;
  END IF;
  RETURN candidate;
END;
$$;

CREATE OR REPLACE FUNCTION public.set_channel_invite_code()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.audience IN ('one_to_one','group','public')
     AND (NEW.invite_code IS NULL OR NEW.invite_code = '') THEN
    NEW.invite_code := public.generate_channel_invite_code(NEW.name);
  END IF;
  IF NEW.audience = 'personal' THEN
    NEW.invite_code := NULL;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.set_channel_slug()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE base text; candidate text; i int := 0; exists_already boolean;
BEGIN
  IF NEW.slug IS NULL OR NEW.slug = '' THEN
    base := public.slugify(NEW.name);
    IF base IS NULL OR base = '' THEN base := 'channel'; END IF;
    candidate := base;
    LOOP
      SELECT EXISTS (SELECT 1 FROM public.channels WHERE user_id = NEW.user_id AND slug = candidate AND id <> NEW.id) INTO exists_already;
      EXIT WHEN NOT exists_already OR i > 50;
      i := i + 1; candidate := base || '-' || i;
    END LOOP;
    NEW.slug := candidate;
  END IF;
  RETURN NEW;
END;
$$;

-- Triggers (use IF EXISTS first to avoid duplicate-trigger errors on re-run)
DROP TRIGGER IF EXISTS channels_set_slug ON public.channels;
DROP TRIGGER IF EXISTS channels_set_invite ON public.channels;
DROP TRIGGER IF EXISTS channels_touch_updated ON public.channels;

CREATE TRIGGER channels_set_slug BEFORE INSERT OR UPDATE ON public.channels
  FOR EACH ROW EXECUTE FUNCTION public.set_channel_slug();
CREATE TRIGGER channels_set_invite BEFORE INSERT OR UPDATE ON public.channels
  FOR EACH ROW EXECUTE FUNCTION public.set_channel_invite_code();
CREATE TRIGGER channels_touch_updated BEFORE UPDATE ON public.channels
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- ============================================================
-- G. RPCs
-- ============================================================
CREATE OR REPLACE FUNCTION public.preview_channel_by_code(_code text)
RETURNS TABLE(id uuid, name text, slug text, description text, color text, icon text, owner_id uuid, audience text, asset_count int, subscriber_count int)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  RETURN QUERY
  SELECT c.id, c.name, c.slug, c.description, c.color, c.icon, c.user_id, c.audience,
    ((SELECT count(*)::int FROM public.channel_assets ca WHERE ca.channel_id = c.id)
      + (SELECT count(DISTINCT f.id)::int FROM public.channel_tags ct
           JOIN public.files f ON f.user_id = c.user_id
           WHERE ct.channel_id = c.id AND ct.tag = ANY(f.tags))),
    (SELECT count(*)::int FROM public.channel_subscriptions s WHERE s.channel_id = c.id)
  FROM public.channels c
  WHERE c.invite_code = upper(_code) AND c.audience <> 'personal';
END;
$$;

CREATE OR REPLACE FUNCTION public.redeem_channel_invite(_code text)
RETURNS TABLE(channel_id uuid, name text, slug text, already_subscribed boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_ch public.channels; v_uid uuid := auth.uid(); v_existed boolean;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  SELECT * INTO v_ch FROM public.channels c WHERE c.invite_code = upper(_code) AND c.audience <> 'personal';
  IF v_ch.id IS NULL THEN RAISE EXCEPTION 'Invalid invite code'; END IF;
  SELECT EXISTS (SELECT 1 FROM public.channel_subscriptions cs WHERE cs.channel_id = v_ch.id AND cs.user_id = v_uid) INTO v_existed;
  IF NOT v_existed AND v_ch.user_id <> v_uid THEN
    INSERT INTO public.channel_subscriptions (channel_id, user_id) VALUES (v_ch.id, v_uid);
  END IF;
  RETURN QUERY SELECT v_ch.id, v_ch.name, v_ch.slug, v_existed;
END;
$$;

-- ============================================================
-- H. Grants
-- ============================================================
GRANT SELECT, INSERT, UPDATE, DELETE ON public.channels TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.channel_assets TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.channel_tags TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.channel_subscriptions TO authenticated;
GRANT ALL ON public.channels TO service_role;
GRANT ALL ON public.channel_assets TO service_role;
GRANT ALL ON public.channel_tags TO service_role;
GRANT ALL ON public.channel_subscriptions TO service_role;

-- ============================================================
-- I. RLS
-- ============================================================
ALTER TABLE public.channels ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.channel_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.channel_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.channel_subscriptions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can create channels" ON public.channels
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Owner or member can view channel" ON public.channels
  FOR SELECT TO authenticated USING (
    auth.uid() = user_id
    OR audience = 'public'
    OR (audience IN ('one_to_one','group') AND public.is_channel_subscriber(id, auth.uid()))
  );
CREATE POLICY "Owners update channels" ON public.channels
  FOR UPDATE TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Owners delete channels" ON public.channels
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

CREATE POLICY "Owners manage channel_assets" ON public.channel_assets
  FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Members view channel_assets" ON public.channel_assets
  FOR SELECT TO authenticated USING (
    EXISTS (
      SELECT 1 FROM public.channels c
      WHERE c.id = channel_assets.channel_id
        AND (c.audience = 'public'
             OR (c.audience IN ('one_to_one','group') AND public.is_channel_subscriber(c.id, auth.uid())))
    )
  );

CREATE POLICY "Owners manage channel_tags" ON public.channel_tags
  FOR ALL TO authenticated
  USING (public.is_channel_owner(channel_id, auth.uid()))
  WITH CHECK (public.is_channel_owner(channel_id, auth.uid()));
CREATE POLICY "Members view channel_tags" ON public.channel_tags
  FOR SELECT TO authenticated USING (
    public.is_channel_owner(channel_id, auth.uid())
    OR EXISTS (SELECT 1 FROM public.channels c WHERE c.id = channel_tags.channel_id AND c.audience = 'public')
    OR public.is_channel_subscriber(channel_id, auth.uid())
  );

CREATE POLICY "Subscribe only via redeem RPC" ON public.channel_subscriptions
  FOR INSERT TO authenticated WITH CHECK (false);
CREATE POLICY "Unsubscribe self or owner removes" ON public.channel_subscriptions
  FOR DELETE TO authenticated USING (auth.uid() = user_id OR public.is_channel_owner(channel_id, auth.uid()));
CREATE POLICY "View own or own channel subscribers" ON public.channel_subscriptions
  FOR SELECT TO authenticated USING (auth.uid() = user_id OR public.is_channel_owner(channel_id, auth.uid()));

-- files: members may see published, non-personal files via channel tags or channel_assets
CREATE POLICY "Members view files via channel tags" ON public.files
  FOR SELECT TO authenticated USING (
    status = 'published'
    AND NOT public.tags_have_personal(user_id, tags)
    AND EXISTS (
      SELECT 1 FROM public.user_accessible_channel_owner_tags(auth.uid()) uat(owner_id, tag)
      WHERE uat.owner_id = files.user_id AND uat.tag = ANY(files.tags)
    )
  );
CREATE POLICY "Members view files via channel_assets" ON public.files
  FOR SELECT TO authenticated USING (
    status = 'published'
    AND NOT public.tags_have_personal(user_id, tags)
    AND EXISTS (
      SELECT 1 FROM public.channel_assets ca
      JOIN public.channels c ON c.id = ca.channel_id
      WHERE ca.file_id = files.id
        AND (c.audience = 'public'
             OR (c.audience IN ('one_to_one','group') AND public.is_channel_subscriber(c.id, auth.uid())))
    )
  );

CREATE POLICY "Members view asset_tags for shared files" ON public.asset_tags
  FOR SELECT TO authenticated USING (
    EXISTS (
      SELECT 1 FROM public.files f
      JOIN public.tags t ON t.id = asset_tags.tag_id
      WHERE f.id = asset_tags.file_id
        AND NOT public.tags_have_personal(f.user_id, f.tags)
        AND EXISTS (
          SELECT 1 FROM public.user_accessible_channel_owner_tags(auth.uid()) uat(owner_id, tag)
          WHERE uat.owner_id = f.user_id AND uat.tag = t.name
        )
    )
  );
