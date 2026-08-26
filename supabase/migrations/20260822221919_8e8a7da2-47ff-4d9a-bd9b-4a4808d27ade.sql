-- Covers: readable by everyone (needed for signed URLs), writable by owner
CREATE POLICY "covers_read_all" ON storage.objects FOR SELECT USING (bucket_id = 'covers');
CREATE POLICY "covers_insert_own" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'covers' AND owner = auth.uid());
CREATE POLICY "covers_update_own" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'covers' AND owner = auth.uid());
CREATE POLICY "covers_delete_own" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'covers' AND owner = auth.uid());

-- Proofs: private to uploader, visible to staff
CREATE POLICY "proofs_insert_own" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'proofs' AND owner = auth.uid());
CREATE POLICY "proofs_read_own_or_staff" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'proofs' AND (owner = auth.uid() OR public.is_staff(auth.uid())));
