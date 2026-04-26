
-- 1. Shared subjects table
CREATE TABLE public.shared_subjects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL,
  name text NOT NULL,
  description text,
  color text NOT NULL DEFAULT 'ocean',
  icon text NOT NULL DEFAULT 'BookOpen',
  invite_code text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_shared_subjects_owner ON public.shared_subjects(owner_id);
CREATE INDEX idx_shared_subjects_invite ON public.shared_subjects(invite_code);

-- 2. Subject -> tags mapping (which tags from owner's library flow to subscribers)
CREATE TABLE public.subject_tags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_id uuid NOT NULL REFERENCES public.shared_subjects(id) ON DELETE CASCADE,
  tag text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (subject_id, tag)
);

CREATE INDEX idx_subject_tags_subject ON public.subject_tags(subject_id);
CREATE INDEX idx_subject_tags_tag ON public.subject_tags(tag);

-- 3. Subscriptions
CREATE TABLE public.subject_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_id uuid NOT NULL REFERENCES public.shared_subjects(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (subject_id, user_id)
);

CREATE INDEX idx_subject_subs_subject ON public.subject_subscriptions(subject_id);
CREATE INDEX idx_subject_subs_user ON public.subject_subscriptions(user_id);

-- Enable RLS
ALTER TABLE public.shared_subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subject_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subject_subscriptions ENABLE ROW LEVEL SECURITY;

-- Security definer helpers (avoid recursion in policies)
CREATE OR REPLACE FUNCTION public.is_subject_owner(_subject_id uuid, _user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.shared_subjects
    WHERE id = _subject_id AND owner_id = _user_id
  );
$$;

CREATE OR REPLACE FUNCTION public.is_subject_subscriber(_subject_id uuid, _user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.subject_subscriptions
    WHERE subject_id = _subject_id AND user_id = _user_id
  );
$$;

-- Returns the set of (owner_id, tag) pairs that the current user has access to via subscriptions
CREATE OR REPLACE FUNCTION public.user_accessible_owner_tags(_user_id uuid)
RETURNS TABLE(owner_id uuid, tag text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT s.owner_id, st.tag
  FROM public.subject_subscriptions sub
  JOIN public.shared_subjects s ON s.id = sub.subject_id
  JOIN public.subject_tags st ON st.subject_id = s.id
  WHERE sub.user_id = _user_id;
$$;

-- ===== RLS: shared_subjects =====
-- Anyone signed in can create a subject (they become the owner)
CREATE POLICY "Authenticated users can create subjects"
  ON public.shared_subjects FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = owner_id);

-- View if owner OR subscriber OR (anyone signed in can look up by invite code via the redeem function;
-- general SELECT is restricted to owner+subscribers to keep listings private)
CREATE POLICY "Owners and subscribers can view subjects"
  ON public.shared_subjects FOR SELECT
  TO authenticated
  USING (
    auth.uid() = owner_id
    OR public.is_subject_subscriber(id, auth.uid())
  );

CREATE POLICY "Owners can update their subjects"
  ON public.shared_subjects FOR UPDATE
  TO authenticated
  USING (auth.uid() = owner_id);

CREATE POLICY "Owners can delete their subjects"
  ON public.shared_subjects FOR DELETE
  TO authenticated
  USING (auth.uid() = owner_id);

-- ===== RLS: subject_tags =====
CREATE POLICY "Owners can manage subject tags"
  ON public.subject_tags FOR ALL
  TO authenticated
  USING (public.is_subject_owner(subject_id, auth.uid()))
  WITH CHECK (public.is_subject_owner(subject_id, auth.uid()));

CREATE POLICY "Subscribers can view subject tags"
  ON public.subject_tags FOR SELECT
  TO authenticated
  USING (
    public.is_subject_owner(subject_id, auth.uid())
    OR public.is_subject_subscriber(subject_id, auth.uid())
  );

-- ===== RLS: subject_subscriptions =====
-- Users can subscribe themselves (we'll typically go through redeem function but allow direct insert for owner-side flows)
CREATE POLICY "Users can subscribe themselves"
  ON public.subject_subscriptions FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

-- Subscribers see their own subscriptions; owners see all subscribers of their subjects
CREATE POLICY "View own subscriptions or own subject subscribers"
  ON public.subject_subscriptions FOR SELECT
  TO authenticated
  USING (
    auth.uid() = user_id
    OR public.is_subject_owner(subject_id, auth.uid())
  );

-- Users can unsubscribe themselves; owners can remove subscribers
CREATE POLICY "Unsubscribe self or remove from own subject"
  ON public.subject_subscriptions FOR DELETE
  TO authenticated
  USING (
    auth.uid() = user_id
    OR public.is_subject_owner(subject_id, auth.uid())
  );

-- ===== Extend files RLS so subscribers can read shared files =====
-- Keep the existing owner policy; ADD a second SELECT policy for subscribed access.
CREATE POLICY "Subscribers can view shared files"
  ON public.files FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.user_accessible_owner_tags(auth.uid()) uat
      WHERE uat.owner_id = files.user_id
        AND uat.tag = ANY (files.tags)
    )
  );

-- ===== Invite code helpers =====
CREATE OR REPLACE FUNCTION public.generate_invite_code(_name text)
RETURNS text
LANGUAGE plpgsql
VOLATILE
SET search_path = public
AS $$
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
    suffix := upper(substring(encode(gen_random_bytes(3), 'hex'), 1, 4));
    candidate := prefix || '-' || suffix;
    SELECT EXISTS (SELECT 1 FROM public.shared_subjects WHERE invite_code = candidate) INTO exists_already;
    EXIT WHEN NOT exists_already OR attempts > 10;
    attempts := attempts + 1;
  END LOOP;

  RETURN candidate;
END;
$$;

-- Auto-fill invite_code on insert if not provided
CREATE OR REPLACE FUNCTION public.set_subject_invite_code()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.invite_code IS NULL OR NEW.invite_code = '' THEN
    NEW.invite_code := public.generate_invite_code(NEW.name);
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_set_subject_invite_code
  BEFORE INSERT ON public.shared_subjects
  FOR EACH ROW EXECUTE FUNCTION public.set_subject_invite_code();

-- updated_at trigger
CREATE TRIGGER trg_shared_subjects_updated_at
  BEFORE UPDATE ON public.shared_subjects
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- Redeem invite: lets a signed-in user join via code without needing SELECT access on the row
CREATE OR REPLACE FUNCTION public.redeem_subject_invite(_code text)
RETURNS TABLE(subject_id uuid, name text, already_subscribed boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_subject public.shared_subjects;
  v_uid uuid := auth.uid();
  v_existed boolean;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT * INTO v_subject FROM public.shared_subjects WHERE invite_code = upper(_code);
  IF v_subject.id IS NULL THEN
    RAISE EXCEPTION 'Invalid invite code';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.subject_subscriptions
    WHERE subject_id = v_subject.id AND user_id = v_uid
  ) INTO v_existed;

  IF NOT v_existed AND v_subject.owner_id <> v_uid THEN
    INSERT INTO public.subject_subscriptions (subject_id, user_id)
    VALUES (v_subject.id, v_uid);
  END IF;

  RETURN QUERY SELECT v_subject.id, v_subject.name, v_existed;
END;
$$;

-- Preview a subject by invite code (for the join page) without exposing the full row to non-subscribers
CREATE OR REPLACE FUNCTION public.preview_subject_by_code(_code text)
RETURNS TABLE(
  id uuid,
  name text,
  description text,
  color text,
  icon text,
  owner_id uuid,
  tag_count integer,
  subscriber_count integer
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    s.id,
    s.name,
    s.description,
    s.color,
    s.icon,
    s.owner_id,
    (SELECT count(*)::int FROM public.subject_tags WHERE subject_id = s.id),
    (SELECT count(*)::int FROM public.subject_subscriptions WHERE subject_id = s.id)
  FROM public.shared_subjects s
  WHERE s.invite_code = upper(_code);
$$;
