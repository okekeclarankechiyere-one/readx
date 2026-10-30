
-- Authors soft-delete their own books: the row stays so buyers keep access,
-- but the book disappears from Explore and can no longer be bought.
CREATE OR REPLACE FUNCTION public.author_delete_book(p_book_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _author uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'NOT_AUTHENTICATED'; END IF;
  SELECT author_id INTO _author FROM public.books WHERE id = p_book_id;
  IF _author IS NULL THEN RAISE EXCEPTION 'BOOK_NOT_FOUND'; END IF;
  IF _author <> auth.uid() THEN RAISE EXCEPTION 'NOT_YOUR_BOOK'; END IF;
  UPDATE public.books SET status = 'unpublished', updated_at = now() WHERE id = p_book_id;
  PERFORM public.log_action('book.deleted', 'book', p_book_id::text, jsonb_build_object('author_id', auth.uid()));
END;
$$;
REVOKE EXECUTE ON FUNCTION public.author_delete_book(uuid) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.author_delete_book(uuid) TO authenticated;

-- Buyers keep access to books they purchased even after the author deletes them.
CREATE OR REPLACE FUNCTION public.can_access_book(_book_id uuid, _user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.books b WHERE b.id = _book_id AND (
      b.author_id = _user_id
      OR (b.status = 'approved' AND b.is_free)
      OR EXISTS (SELECT 1 FROM public.purchases p WHERE p.book_id = _book_id AND p.user_id = _user_id)
    )
  ) OR public.is_staff(_user_id);
$$;

-- Book rows stay readable to their buyers/owner/staff even when not approved.
DROP POLICY "books public read approved" ON public.books;
CREATE POLICY "books public read approved" ON public.books
  FOR SELECT TO public
  USING (
    status = 'approved'
    OR author_id = auth.uid()
    OR is_staff(auth.uid())
    OR can_access_book(id, auth.uid())
  );

-- Max 5 new books per author per rolling 24 hours.
DROP POLICY "authors insert own books" ON public.books;
CREATE POLICY "authors insert own books" ON public.books
  FOR INSERT TO authenticated
  WITH CHECK (
    author_id = auth.uid()
    AND (
      SELECT count(*) FROM public.books
      WHERE author_id = auth.uid() AND created_at > now() - interval '24 hours'
    ) < 5
  );

-- A user can clear their own transaction history (balances are untouched).
CREATE OR REPLACE FUNCTION public.clear_my_transactions()
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  DELETE FROM public.wallet_transactions WHERE user_id = auth.uid();
$$;

-- Admins can clear the whole transaction history.
CREATE OR REPLACE FUNCTION public.admin_clear_transactions()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
  DELETE FROM public.wallet_transactions;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.clear_my_transactions() FROM anon, public;
GRANT EXECUTE ON FUNCTION public.clear_my_transactions() TO authenticated;
REVOKE EXECUTE ON FUNCTION public.admin_clear_transactions() FROM anon, public;
GRANT EXECUTE ON FUNCTION public.admin_clear_transactions() TO authenticated;
