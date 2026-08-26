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

-- Harden: signed-out visitors cannot call privileged RPCs
REVOKE EXECUTE ON FUNCTION public.ensure_profile(text,text,text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.become_author() FROM anon;
REVOKE EXECUTE ON FUNCTION public.purchase_book(uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION public.create_deposit(bigint,text,text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.review_deposit(uuid,boolean,text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.request_withdrawal(bigint,text,text,text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.process_withdrawal(uuid,public.withdrawal_status,text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.admin_adjust_wallet(uuid,bigint,text,text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.submit_book(uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION public.moderate_book(uuid,public.book_status,text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.set_user_role(uuid,public.app_role,boolean) FROM anon;
REVOKE EXECUTE ON FUNCTION public.set_user_suspended(uuid,boolean) FROM anon;
REVOKE EXECUTE ON FUNCTION public.mark_all_notifications_read() FROM anon;
REVOKE EXECUTE ON FUNCTION public.admin_stats() FROM anon;
REVOKE EXECUTE ON FUNCTION public.author_stats(uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid,public.app_role) FROM anon;
REVOKE EXECUTE ON FUNCTION public.setting_num(text,numeric) FROM anon;
REVOKE EXECUTE ON FUNCTION public.reviews_rating_sync() FROM anon, authenticated;