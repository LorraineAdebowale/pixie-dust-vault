
-- =========================================================
-- UNIVERSAL TOPICS — schema
-- =========================================================

CREATE TABLE IF NOT EXISTS public.topics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  name text NOT NULL,
  slug text,
  description text,
  color text NOT NULL DEFAULT 'ocean',
  icon text NOT NULL DEFAULT 'BookOpen',
  visibility text NOT NULL DEFAULT 'private' CHECK (visibility IN ('private','shared')),
  invite_code text UNIQUE,
  pinned boolean NOT NULL DEFAULT false,
  smart_type text CHECK (smart_type IN ('all','favorites','recent')),
  legacy_playlist_id uuid,
  legacy_subject_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS topics_user_id_idx ON public.topics(user_id);
CREATE INDEX IF NOT EXISTS topics_visibility_idx ON public.topics(visibility);
CREATE UNIQUE INDEX IF NOT EXISTS topics_user_slug_uq ON public.topics(user_id, slug) WHERE slug IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.topic_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  topic_id uuid NOT NULL REFERENCES public.topics(id) ON DELETE CASCADE,
  file_id uuid NOT NULL,
  user_id uuid NOT NULL,
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (topic_id, file_id)
);
CREATE INDEX IF NOT EXISTS topic_assets_topic_idx ON public.topic_assets(topic_id, position);

CREATE TABLE IF NOT EXISTS public.topic_tags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  topic_id uuid NOT NULL REFERENCES public.topics(id) ON DELETE CASCADE,
  tag text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (topic_id, tag)
);

CREATE TABLE IF NOT EXISTS public.topic_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  topic_id uuid NOT NULL REFERENCES public.topics(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (topic_id, user_id)
);

-- =========================================================
-- Helper functions (security definer to avoid recursive RLS)
-- =========================================================

CREATE OR REPLACE FUNCTION public.is_topic_owner(_topic_id uuid, _user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.topics WHERE id = _topic_id AND user_id = _user_id);
$$;

CREATE OR REPLACE FUNCTION public.is_topic_subscriber(_topic_id uuid, _user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.topic_subscriptions WHERE topic_id = _topic_id AND user_id = _user_id);
$$;

CREATE OR REPLACE FUNCTION public.generate_topic_invite_code(_name text)
RETURNS text LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  prefix text;
  suffix text;
  candidate text;
  exists_already boolean;
  attempts int := 0;
BEGIN
  prefix := upper(regexp_replace(coalesce(_name, ''), '[^A-Za-z0-9]', '', 'g'));
  IF length(prefix) < 3 THEN prefix := 'TPC'; ELSE prefix := substring(prefix, 1, 3); END IF;
  LOOP
    suffix := lpad(floor(random() * 10000)::int::text, 4, '0');
    candidate := prefix || '-' || suffix;
    SELECT EXISTS (SELECT 1 FROM public.topics WHERE invite_code = candidate) INTO exists_already;
    EXIT WHEN NOT exists_already OR attempts > 50;
    attempts := attempts + 1;
  END LOOP;
  IF exists_already THEN
    candidate := prefix || '-' || extract(epoch from clock_timestamp())::bigint::text;
  END IF;
  RETURN candidate;
END;
$$;

CREATE OR REPLACE FUNCTION public.set_topic_invite_code()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.visibility = 'shared' AND (NEW.invite_code IS NULL OR NEW.invite_code = '') THEN
    NEW.invite_code := public.generate_topic_invite_code(NEW.name);
  END IF;
  IF NEW.visibility = 'private' THEN
    NEW.invite_code := NULL;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS topics_invite_code ON public.topics;
CREATE TRIGGER topics_invite_code BEFORE INSERT OR UPDATE ON public.topics
  FOR EACH ROW EXECUTE FUNCTION public.set_topic_invite_code();

DROP TRIGGER IF EXISTS topics_updated_at ON public.topics;
CREATE TRIGGER topics_updated_at BEFORE UPDATE ON public.topics
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- =========================================================
-- RLS
-- =========================================================
ALTER TABLE public.topics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.topic_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.topic_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.topic_subscriptions ENABLE ROW LEVEL SECURITY;

-- topics
CREATE POLICY "Owners and subscribers can view topics" ON public.topics
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR (visibility = 'shared' AND is_topic_subscriber(id, auth.uid())));

CREATE POLICY "Authenticated users can create topics" ON public.topics
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Owners can update their topics" ON public.topics
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Owners can delete their topics" ON public.topics
  FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

-- topic_assets
CREATE POLICY "Owners manage topic_assets" ON public.topic_assets
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Subscribers can view topic_assets in shared topics" ON public.topic_assets
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.topics t
    WHERE t.id = topic_assets.topic_id
      AND t.visibility = 'shared'
      AND is_topic_subscriber(t.id, auth.uid())
  ));

-- topic_tags
CREATE POLICY "Owners manage topic_tags" ON public.topic_tags
  FOR ALL TO authenticated
  USING (is_topic_owner(topic_id, auth.uid()))
  WITH CHECK (is_topic_owner(topic_id, auth.uid()));

CREATE POLICY "Subscribers view topic_tags" ON public.topic_tags
  FOR SELECT TO authenticated
  USING (is_topic_owner(topic_id, auth.uid()) OR is_topic_subscriber(topic_id, auth.uid()));

-- topic_subscriptions
CREATE POLICY "Users can subscribe themselves" ON public.topic_subscriptions
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "View own or own topic subscribers" ON public.topic_subscriptions
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR is_topic_owner(topic_id, auth.uid()));

CREATE POLICY "Unsubscribe self or owner removes" ON public.topic_subscriptions
  FOR DELETE TO authenticated
  USING (auth.uid() = user_id OR is_topic_owner(topic_id, auth.uid()));

-- =========================================================
-- Universal accessible topic-tags helper (mirror of subject one)
-- Returns owner_id + tag pairs from shared topics the user is subscribed to.
-- Files RLS doesn't yet trust this table; we add a policy below.
-- =========================================================
CREATE OR REPLACE FUNCTION public.user_accessible_topic_owner_tags(_user_id uuid)
RETURNS TABLE(owner_id uuid, tag text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT t.user_id AS owner_id, tt.tag
  FROM public.topic_subscriptions ts
  JOIN public.topics t ON t.id = ts.topic_id AND t.visibility = 'shared'
  JOIN public.topic_tags tt ON tt.topic_id = t.id
  WHERE ts.user_id = _user_id;
$$;

-- Allow subscribers to read the owner's published files when those files
-- have a tag listed in a shared topic they joined. (Mirrors existing
-- subject-based file visibility; both can co-exist during the transition.)
CREATE POLICY "Subscribers can view files via topic tags" ON public.files
  FOR SELECT TO authenticated
  USING (
    status = 'published'
    AND EXISTS (
      SELECT 1 FROM public.user_accessible_topic_owner_tags(auth.uid()) uat
      WHERE uat.owner_id = files.user_id AND uat.tag = ANY (files.tags)
    )
  );

-- =========================================================
-- Redeem invite code RPC
-- =========================================================
CREATE OR REPLACE FUNCTION public.redeem_topic_invite(_code text)
RETURNS TABLE(topic_id uuid, name text, slug text, already_subscribed boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_topic public.topics;
  v_uid uuid := auth.uid();
  v_existed boolean;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  SELECT * INTO v_topic FROM public.topics WHERE invite_code = upper(_code) AND visibility = 'shared';
  IF v_topic.id IS NULL THEN RAISE EXCEPTION 'Invalid invite code'; END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.topic_subscriptions
    WHERE topic_id = v_topic.id AND user_id = v_uid
  ) INTO v_existed;

  IF NOT v_existed AND v_topic.user_id <> v_uid THEN
    INSERT INTO public.topic_subscriptions (topic_id, user_id) VALUES (v_topic.id, v_uid);
  END IF;

  topic_id := v_topic.id;
  name := v_topic.name;
  slug := v_topic.slug;
  already_subscribed := v_existed;
  RETURN NEXT;
END;
$$;

CREATE OR REPLACE FUNCTION public.preview_topic_by_code(_code text)
RETURNS TABLE(id uuid, name text, slug text, description text, color text, icon text, owner_id uuid, asset_count int, subscriber_count int)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  RETURN QUERY
  SELECT t.id, t.name, t.slug, t.description, t.color, t.icon, t.user_id,
    (SELECT count(*)::int FROM public.topic_assets ta WHERE ta.topic_id = t.id) +
    (SELECT count(DISTINCT f.id)::int
       FROM public.topic_tags tt JOIN public.files f ON f.user_id = t.user_id
       WHERE tt.topic_id = t.id AND tt.tag = ANY(f.tags)),
    (SELECT count(*)::int FROM public.topic_subscriptions s WHERE s.topic_id = t.id)
  FROM public.topics t
  WHERE t.invite_code = upper(_code) AND t.visibility = 'shared';
END;
$$;

-- =========================================================
-- Slug generator for topics (per-user uniqueness)
-- =========================================================
CREATE OR REPLACE FUNCTION public.set_topic_slug()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  base text;
  candidate text;
  i int := 0;
  exists_already boolean;
BEGIN
  IF NEW.slug IS NULL OR NEW.slug = '' THEN
    base := public.slugify(NEW.name);
    IF base IS NULL OR base = '' THEN base := 'topic'; END IF;
    candidate := base;
    LOOP
      SELECT EXISTS (
        SELECT 1 FROM public.topics WHERE user_id = NEW.user_id AND slug = candidate AND id <> NEW.id
      ) INTO exists_already;
      EXIT WHEN NOT exists_already OR i > 50;
      i := i + 1;
      candidate := base || '-' || i;
    END LOOP;
    NEW.slug := candidate;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS topics_slug ON public.topics;
CREATE TRIGGER topics_slug BEFORE INSERT OR UPDATE OF name, slug ON public.topics
  FOR EACH ROW EXECUTE FUNCTION public.set_topic_slug();

-- =========================================================
-- BACKFILL — playlists → private topics
-- =========================================================
INSERT INTO public.topics (
  user_id, name, description, color, icon, visibility, pinned, smart_type, legacy_playlist_id, created_at, updated_at
)
SELECT
  p.user_id, p.title, p.description, p.color, p.icon, 'private',
  p.pinned, p.smart_type, p.id, p.created_at, p.updated_at
FROM public.playlists p
WHERE NOT EXISTS (SELECT 1 FROM public.topics t WHERE t.legacy_playlist_id = p.id)
ON CONFLICT DO NOTHING;

INSERT INTO public.topic_assets (topic_id, file_id, user_id, position, created_at)
SELECT t.id, pi.file_id, pi.user_id, pi.position, pi.created_at
FROM public.playlist_items pi
JOIN public.topics t ON t.legacy_playlist_id = pi.playlist_id
ON CONFLICT (topic_id, file_id) DO NOTHING;

-- =========================================================
-- BACKFILL — shared_subjects → shared topics
-- =========================================================
INSERT INTO public.topics (
  user_id, name, description, color, icon, visibility, invite_code, legacy_subject_id, created_at, updated_at
)
SELECT
  s.owner_id, s.name, s.description, s.color, s.icon, 'shared', s.invite_code, s.id, s.created_at, s.updated_at
FROM public.shared_subjects s
WHERE NOT EXISTS (SELECT 1 FROM public.topics t WHERE t.legacy_subject_id = s.id)
ON CONFLICT (invite_code) DO NOTHING;

INSERT INTO public.topic_tags (topic_id, tag, created_at)
SELECT t.id, st.tag, st.created_at
FROM public.subject_tags st
JOIN public.topics t ON t.legacy_subject_id = st.subject_id
ON CONFLICT (topic_id, tag) DO NOTHING;

INSERT INTO public.topic_subscriptions (topic_id, user_id, created_at)
SELECT t.id, ss.user_id, ss.created_at
FROM public.subject_subscriptions ss
JOIN public.topics t ON t.legacy_subject_id = ss.subject_id
ON CONFLICT (topic_id, user_id) DO NOTHING;
