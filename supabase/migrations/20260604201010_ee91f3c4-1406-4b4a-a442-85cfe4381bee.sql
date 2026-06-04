-- Sync function execute privileges from remix: revoke from PUBLIC, grant to authenticated
REVOKE EXECUTE ON FUNCTION public.is_topic_owner(uuid, uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.is_topic_subscriber(uuid, uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.is_subject_owner(uuid, uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.is_subject_subscriber(uuid, uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.user_accessible_owner_tags(uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.user_accessible_topic_owner_tags(uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.sync_files_tags_from_asset_tags() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.handle_updated_at() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.set_subject_invite_code() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.set_topic_invite_code() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.set_topic_slug() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.generate_invite_code(text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.generate_topic_invite_code(text) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.is_topic_owner(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_topic_subscriber(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_subject_owner(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_subject_subscriber(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.user_accessible_owner_tags(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.user_accessible_topic_owner_tags(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.sync_files_tags_from_asset_tags() TO authenticated;
GRANT EXECUTE ON FUNCTION public.handle_updated_at() TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_subject_invite_code() TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_topic_invite_code() TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_topic_slug() TO authenticated;
GRANT EXECUTE ON FUNCTION public.generate_invite_code(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.generate_topic_invite_code(text) TO authenticated;

-- Ensure files table is in realtime publication with FULL replica identity
ALTER TABLE public.files REPLICA IDENTITY FULL;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname='supabase_realtime' AND schemaname='public' AND tablename='files') THEN
    EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.files';
  END IF;
END $$;