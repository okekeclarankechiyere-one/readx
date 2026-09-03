CREATE TABLE public.promo_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  amount_kobo bigint NOT NULL CHECK (amount_kobo > 0),
  max_uses integer NOT NULL DEFAULT 0,
  uses_count integer NOT NULL DEFAULT 0,
  expires_at timestamptz,
  active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.promo_codes TO authenticated;
GRANT ALL ON public.promo_codes TO service_role;
ALTER TABLE public.promo_codes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff read promo codes" ON public.promo_codes FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));
CREATE POLICY "admin insert promo codes" ON public.promo_codes FOR INSERT TO authenticated WITH CHECK (public.is_admin(auth.uid()));
CREATE POLICY "admin update promo codes" ON public.promo_codes FOR UPDATE TO authenticated USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));
CREATE POLICY "admin delete promo codes" ON public.promo_codes FOR DELETE TO authenticated USING (public.is_admin(auth.uid()));

CREATE OR REPLACE FUNCTION public.touch_promo_codes()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $fn$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $fn$;

CREATE TRIGGER update_promo_codes_updated_at BEFORE UPDATE ON public.promo_codes
FOR EACH ROW EXECUTE FUNCTION public.touch_promo_codes();

CREATE TABLE public.promo_redemptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  promo_id uuid NOT NULL REFERENCES public.promo_codes(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  amount_kobo bigint NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (promo_id, user_id)
);

GRANT SELECT ON public.promo_redemptions TO authenticated;
GRANT ALL ON public.promo_redemptions TO service_role;
ALTER TABLE public.promo_redemptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own or staff read redemptions" ON public.promo_redemptions FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_staff(auth.uid()));

CREATE OR REPLACE FUNCTION public.redeem_promo_code(p_code text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_promo public.promo_codes;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT * INTO v_promo FROM public.promo_codes
  WHERE upper(code) = upper(trim(p_code)) FOR UPDATE;

  IF NOT FOUND OR NOT v_promo.active THEN
    RAISE EXCEPTION 'Invalid promo code';
  END IF;
  IF v_promo.expires_at IS NOT NULL AND v_promo.expires_at < now() THEN
    RAISE EXCEPTION 'This promo code has expired';
  END IF;
  IF v_promo.max_uses > 0 AND v_promo.uses_count >= v_promo.max_uses THEN
    RAISE EXCEPTION 'This promo code has reached its limit';
  END IF;
  IF EXISTS (SELECT 1 FROM public.promo_redemptions WHERE promo_id = v_promo.id AND user_id = v_user) THEN
    RAISE EXCEPTION 'You have already used this promo code';
  END IF;

  INSERT INTO public.promo_redemptions (promo_id, user_id, amount_kobo)
  VALUES (v_promo.id, v_user, v_promo.amount_kobo);

  UPDATE public.promo_codes SET uses_count = uses_count + 1 WHERE id = v_promo.id;

  PERFORM public.ledger_move(
    v_user,
    'ADJUSTMENT'::txn_type,
    v_promo.amount_kobo,
    'Promo code ' || v_promo.code,
    jsonb_build_object('promo_id', v_promo.id),
    'balance_kobo'
  );

  RETURN jsonb_build_object('amount_kobo', v_promo.amount_kobo, 'code', v_promo.code);
END;
$$;

REVOKE ALL ON FUNCTION public.redeem_promo_code(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.redeem_promo_code(text) TO authenticated;