-- Allow subscribers to read storage objects for files shared with them via subjects.
-- Without this, the database row is visible (via the existing files RLS) but the
-- signed-URL request fails because storage.objects only allows the owner to SELECT.

CREATE POLICY "Subscribers can read shared file objects"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'files'
  AND EXISTS (
    SELECT 1
    FROM public.files f
    JOIN public.user_accessible_owner_tags(auth.uid()) uat
      ON uat.owner_id = f.user_id AND uat.tag = ANY (f.tags)
    WHERE f.storage_path = storage.objects.name
  )
);