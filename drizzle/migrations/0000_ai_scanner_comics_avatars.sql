ALTER TABLE public.books ADD COLUMN IF NOT EXISTS format text NOT NULL DEFAULT 'novel' CHECK (format IN ('novel','comic'));

CREATE TABLE public.book_scans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  book_id uuid NOT NULL REFERENCES public.books(id) ON DELETE CASCADE,
  author_id uuid NOT NULL,
  verdict text NOT NULL DEFAULT 'pending' CHECK (verdict IN ('pending','approved','rejected','error')),
  overall_score int,
  rule_violations jsonb NOT NULL DEFAULT '[]'::jsonb,
  price_fit text,
  suggested_price_kobo bigint,
  age_fit text,
  suggested_age_rating text,
  monetization text,
  word_count int,
  chapter_count int,
  summary text,
  reason text,
  report jsonb,
  model text,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);
GRANT SELECT ON public.book_scans TO authenticated;
GRANT ALL ON public.book_scans TO service_role;
ALTER TABLE public.book_scans ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff or author read scans" ON public.book_scans FOR SELECT TO authenticated
  USING (public.is_staff(auth.uid()) OR author_id = auth.uid());
CREATE INDEX book_scans_created_idx ON public.book_scans (created_at DESC);

CREATE OR REPLACE FUNCTION public.ai_moderate_book(p_book_id uuid, p_status public.book_status, p_reason text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _b public.books; _f record;
BEGIN
  SELECT * INTO _b FROM public.books WHERE id = p_book_id;
  IF _b.id IS NULL THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
  UPDATE public.books SET status = p_status, rejection_reason = p_reason, updated_at = now(),
    published_at = CASE WHEN p_status='approved' AND published_at IS NULL THEN now() ELSE published_at END
  WHERE id = p_book_id;
  PERFORM public.notify(_b.author_id,'MODERATION','Book ' || p_status::text,
    _b.title || ' is now ' || p_status::text || COALESCE('. ' || p_reason,''), '/studio');
  IF p_status = 'approved' AND _b.status <> 'approved' THEN
    FOR _f IN SELECT follower_id FROM public.follows WHERE author_id = _b.author_id LOOP
      PERFORM public.notify(_f.follower_id,'NEW_BOOK','New book published', _b.title || ' is now available.', '/book/' || p_book_id::text);
    END LOOP;
  END IF;
END; $$;
REVOKE EXECUTE ON FUNCTION public.ai_moderate_book(uuid, public.book_status, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ai_moderate_book(uuid, public.book_status, text) TO service_role;

CREATE POLICY "auth read avatars comics" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id IN ('avatars','comic-pages'));
CREATE POLICY "own upload avatars comics" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id IN ('avatars','comic-pages') AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "own update avatars comics" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id IN ('avatars','comic-pages') AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "own delete avatars comics" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id IN ('avatars','comic-pages') AND (storage.foldername(name))[1] = auth.uid()::text);