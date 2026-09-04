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
    'balance'
  );

  PERFORM public.notify(v_user, 'SYSTEM', 'Promo code applied',
    'NGN ' || to_char(v_promo.amount_kobo/100.0,'FM999,999,990.00') || ' was added to your wallet.', '/wallet');

  RETURN jsonb_build_object('amount_kobo', v_promo.amount_kobo, 'code', v_promo.code);
END;
$$;

REVOKE ALL ON FUNCTION public.redeem_promo_code(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.redeem_promo_code(text) TO authenticated;