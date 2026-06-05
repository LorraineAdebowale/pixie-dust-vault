
-- 1. Lock down SECURITY DEFINER functions: revoke from anon/public, grant to authenticated only
DO $$
DECLARE
  fn record;
BEGIN
  FOR fn IN
    SELECT n.nspname, p.proname, pg_get_function_identity_arguments(p.oid) AS args
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.prosecdef = true
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %I.%I(%s) FROM PUBLIC, anon',
                   fn.nspname, fn.proname, fn.args);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %I.%I(%s) TO authenticated, service_role',
                   fn.nspname, fn.proname, fn.args);
  END LOOP;
END $$;

-- 2. Subject subscriptions: require invite code knowledge (force via redeem_subject_invite RPC)
DROP POLICY IF EXISTS "Users can subscribe to existing subjects" ON public.subject_subscriptions;
CREATE POLICY "Subscribe only via redeem RPC"
ON public.subject_subscriptions
FOR INSERT TO authenticated
WITH CHECK (false);
-- The redeem_subject_invite function runs as SECURITY DEFINER and bypasses this,
-- so subscriptions can only be created by users who supply a valid invite code.

-- Same hardening for topic subscriptions (parallel issue)
DROP POLICY IF EXISTS "Users can subscribe to shared topics" ON public.topic_subscriptions;
CREATE POLICY "Subscribe to topics only via redeem RPC"
ON public.topic_subscriptions
FOR INSERT TO authenticated
WITH CHECK (false);

-- 3. Realtime: lock down realtime.messages (broadcast/presence) — app uses
-- postgres_changes only, which is governed by source-table RLS. Deny direct
-- broadcast/presence channel access.
ALTER TABLE IF EXISTS realtime.messages ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Deny all realtime messages" ON realtime.messages;
CREATE POLICY "Deny all realtime messages"
ON realtime.messages
FOR ALL TO authenticated, anon
USING (false) WITH CHECK (false);
