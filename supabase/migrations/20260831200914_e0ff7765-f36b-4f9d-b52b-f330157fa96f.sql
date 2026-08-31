-- Create a pending Flutterwave deposit for the signed-in user
CREATE OR REPLACE FUNCTION public.create_flw_deposit(p_amount_kobo bigint)
RETURNS public.deposits
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE _uid uuid := auth.uid(); _d public.deposits; _min bigint;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'NOT_AUTHENTICATED'; END IF;
  _min := COALESCE(public.setting_num('min_deposit_kobo', 10000), 10000)::bigint;
  IF p_amount_kobo IS NULL OR p_amount_kobo < _min THEN RAISE EXCEPTION 'AMOUNT_TOO_SMALL'; END IF;
  IF p_amount_kobo > 500000000 THEN RAISE EXCEPTION 'AMOUNT_TOO_LARGE'; END IF;
  IF (SELECT count(*) FROM public.deposits WHERE user_id=_uid AND status='PENDING' AND created_at > now() - interval '1 hour') >= 10 THEN
    RAISE EXCEPTION 'TOO_MANY_PENDING';
  END IF;
  INSERT INTO public.deposits (user_id, amount_kobo, reference, method, provider, currency, payment_type, status)
  VALUES (_uid, p_amount_kobo,
    'READX-' || replace(_uid::text,'-','') || '-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,10)),
    'flutterwave', 'flutterwave', 'NGN', 'wallet_deposit', 'PENDING')
  RETURNING * INTO _d;
  RETURN _d;
END; $$;

REVOKE ALL ON FUNCTION public.create_flw_deposit(bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_flw_deposit(bigint) TO authenticated;

-- Settle a Flutterwave deposit after server-side verification. Service role only.
CREATE OR REPLACE FUNCTION public.flw_settle_deposit(
  p_reference text,
  p_status text,
  p_provider_txn_id text DEFAULT NULL,
  p_amount_kobo bigint DEFAULT NULL,
  p_currency text DEFAULT 'NGN',
  p_failure_reason text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE _d public.deposits; _rr record; _reward bigint;
BEGIN
  SELECT * INTO _d FROM public.deposits WHERE reference = p_reference FOR UPDATE;
  IF _d.id IS NULL THEN RETURN jsonb_build_object('ok',false,'reason','NOT_FOUND'); END IF;
  IF _d.status <> 'PENDING' THEN
    RETURN jsonb_build_object('ok',true,'already',true,'status',_d.status::text);
  END IF;

  IF p_status = 'successful' THEN
    IF p_amount_kobo IS NULL OR p_amount_kobo <> _d.amount_kobo THEN
      UPDATE public.deposits SET status='FAILED', failure_reason='AMOUNT_MISMATCH', updated_at=now() WHERE id=_d.id;
      RETURN jsonb_build_object('ok',false,'reason','AMOUNT_MISMATCH');
    END IF;
    IF upper(COALESCE(p_currency,'')) <> upper(_d.currency) THEN
      UPDATE public.deposits SET status='FAILED', failure_reason='CURRENCY_MISMATCH', updated_at=now() WHERE id=_d.id;
      RETURN jsonb_build_object('ok',false,'reason','CURRENCY_MISMATCH');
    END IF;

    UPDATE public.deposits
      SET status='SUCCESSFUL', provider_transaction_id=p_provider_txn_id,
          completed_at=now(), updated_at=now()
      WHERE id=_d.id;

    PERFORM public.ledger_move(_d.user_id,'DEPOSIT', _d.amount_kobo,
      'ReadX wallet deposit ' || _d.reference,
      jsonb_build_object('deposit_id',_d.id,'reference',_d.reference,'provider','flutterwave','provider_transaction_id',p_provider_txn_id));

    PERFORM public.notify(_d.user_id,'DEPOSIT','Deposit successful',
      'Your wallet was credited with NGN ' || to_char(_d.amount_kobo/100.0,'FM999,999,990.00') || '.', '/wallet');

    SELECT * INTO _rr FROM public.referrals WHERE referred_id = _d.user_id AND NOT reward_paid;
    IF _rr.id IS NOT NULL THEN
      _reward := public.setting_num('referral_reward_kobo', 20000)::bigint;
      UPDATE public.referrals SET qualified = true, reward_paid = true, reward_kobo = _reward WHERE id = _rr.id;
      PERFORM public.ledger_move(_rr.referrer_id,'REFERRAL_REWARD', _reward, 'Referral reward', jsonb_build_object('referral_id',_rr.id));
      PERFORM public.notify(_rr.referrer_id,'REFERRAL','Referral reward earned',
        'You earned NGN ' || to_char(_reward/100.0,'FM999,999,990.00') || ' from a referral.', '/profile');
    END IF;

    RETURN jsonb_build_object('ok',true,'status','SUCCESSFUL','credited',true);
  ELSIF p_status = 'cancelled' THEN
    UPDATE public.deposits SET status='CANCELLED', provider_transaction_id=p_provider_txn_id,
      failure_reason=p_failure_reason, updated_at=now() WHERE id=_d.id;
    RETURN jsonb_build_object('ok',true,'status','CANCELLED');
  ELSIF p_status = 'failed' THEN
    UPDATE public.deposits SET status='FAILED', provider_transaction_id=p_provider_txn_id,
      failure_reason=p_failure_reason, updated_at=now() WHERE id=_d.id;
    PERFORM public.notify(_d.user_id,'DEPOSIT','Deposit failed',
      'Your payment was not completed. Your wallet was not credited.', '/wallet');
    RETURN jsonb_build_object('ok',true,'status','FAILED');
  END IF;

  RETURN jsonb_build_object('ok',true,'status','PENDING');
END; $$;

REVOKE ALL ON FUNCTION public.flw_settle_deposit(text,text,text,bigint,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.flw_settle_deposit(text,text,text,bigint,text,text) TO service_role;

INSERT INTO public.platform_settings (key, value)
VALUES ('min_deposit_kobo', '10000'::jsonb)
ON CONFLICT (key) DO NOTHING;