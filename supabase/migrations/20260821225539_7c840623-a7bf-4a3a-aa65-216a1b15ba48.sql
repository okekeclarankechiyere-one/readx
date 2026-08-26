-- ===== internal ledger =====
CREATE OR REPLACE FUNCTION public.ledger_move(
  _user uuid, _type public.txn_type, _amount bigint, _desc text, _meta jsonb DEFAULT '{}'::jsonb,
  _wallet_field text DEFAULT 'balance'
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _bal bigint; _ref text; _id uuid;
BEGIN
  INSERT INTO public.wallets (user_id) VALUES (_user) ON CONFLICT (user_id) DO NOTHING;
  IF _wallet_field = 'balance' THEN
    UPDATE public.wallets SET balance_kobo = balance_kobo + _amount, updated_at = now()
      WHERE user_id = _user RETURNING balance_kobo INTO _bal;
    IF _bal < 0 THEN RAISE EXCEPTION 'INSUFFICIENT_FUNDS'; END IF;
  ELSE
    UPDATE public.wallets SET earnings_kobo = earnings_kobo + _amount,
      total_earnings_kobo = total_earnings_kobo + GREATEST(_amount,0), updated_at = now()
      WHERE user_id = _user RETURNING earnings_kobo INTO _bal;
    IF _bal < 0 THEN RAISE EXCEPTION 'INSUFFICIENT_EARNINGS'; END IF;
  END IF;
  _ref := 'LDY-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,12));
  INSERT INTO public.wallet_transactions (user_id,type,amount_kobo,balance_after_kobo,status,reference,description,metadata)
  VALUES (_user,_type,_amount,_bal,'COMPLETED',_ref,_desc,_meta) RETURNING id INTO _id;
  RETURN _id;
END; $$;
REVOKE ALL ON FUNCTION public.ledger_move(uuid,public.txn_type,bigint,text,jsonb,text) FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.notify(_user uuid, _type text, _title text, _body text, _link text)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO public.notifications (user_id,type,title,body,link) VALUES (_user,_type,_title,_body,_link);
$$;
REVOKE ALL ON FUNCTION public.notify(uuid,text,text,text,text) FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.log_action(_action text, _ttype text, _tid text, _meta jsonb)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO public.audit_logs (actor_id,action,target_type,target_id,metadata)
  VALUES (auth.uid(),_action,_ttype,_tid,_meta);
$$;
REVOKE ALL ON FUNCTION public.log_action(text,text,text,jsonb) FROM anon;

-- ===== profile bootstrap =====
CREATE OR REPLACE FUNCTION public.ensure_profile(p_full_name text DEFAULT NULL, p_username text DEFAULT NULL, p_ref_code text DEFAULT NULL)
RETURNS public.profiles LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _uid uuid := auth.uid(); _p public.profiles; _base text; _uname text; _n int := 0; _ref uuid;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'NOT_AUTHENTICATED'; END IF;
  SELECT * INTO _p FROM public.profiles WHERE id = _uid;
  IF _p.id IS NOT NULL THEN
    INSERT INTO public.wallets (user_id) VALUES (_uid) ON CONFLICT DO NOTHING;
    RETURN _p;
  END IF;
  _base := lower(regexp_replace(COALESCE(NULLIF(trim(p_username),''), split_part((SELECT email FROM auth.users WHERE id=_uid),'@',1), 'reader'), '[^a-z0-9_]', '', 'g'));
  IF _base = '' THEN _base := 'reader'; END IF;
  _uname := _base;
  WHILE EXISTS (SELECT 1 FROM public.profiles WHERE username = _uname) LOOP
    _n := _n + 1; _uname := _base || _n::text;
  END LOOP;
  IF p_ref_code IS NOT NULL AND trim(p_ref_code) <> '' THEN
    SELECT id INTO _ref FROM public.profiles WHERE upper(referral_code) = upper(trim(p_ref_code));
  END IF;
  INSERT INTO public.profiles (id, full_name, username, referral_code, referred_by)
  VALUES (_uid, COALESCE(NULLIF(trim(p_full_name),''),''), _uname,
          upper(_uname) || floor(random()*900+100)::text, _ref)
  RETURNING * INTO _p;
  INSERT INTO public.wallets (user_id) VALUES (_uid) ON CONFLICT DO NOTHING;
  INSERT INTO public.user_roles (user_id, role) VALUES (_uid,'user') ON CONFLICT DO NOTHING;
  IF _ref IS NOT NULL AND _ref <> _uid THEN
    INSERT INTO public.referrals (referrer_id, referred_id) VALUES (_ref,_uid) ON CONFLICT DO NOTHING;
    PERFORM public.notify(_ref,'REFERRAL','New referral joined', _p.username || ' signed up with your code.', '/referrals');
  END IF;
  RETURN _p;
END; $$;

CREATE OR REPLACE FUNCTION public.become_author()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _uid uuid := auth.uid();
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'NOT_AUTHENTICATED'; END IF;
  UPDATE public.profiles SET is_author = true, updated_at = now() WHERE id = _uid;
  INSERT INTO public.user_roles (user_id, role) VALUES (_uid,'author') ON CONFLICT DO NOTHING;
END; $$;

-- ===== purchases =====
CREATE OR REPLACE FUNCTION public.purchase_book(p_book_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _uid uuid := auth.uid(); _b public.books; _fee bigint; _earn bigint; _pct numeric; _ref text;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'NOT_AUTHENTICATED'; END IF;
  SELECT * INTO _b FROM public.books WHERE id = p_book_id FOR UPDATE;
  IF _b.id IS NULL OR _b.status <> 'approved' THEN RAISE EXCEPTION 'BOOK_UNAVAILABLE'; END IF;
  IF _b.is_free THEN RAISE EXCEPTION 'BOOK_IS_FREE'; END IF;
  IF _b.author_id = _uid THEN RAISE EXCEPTION 'OWN_BOOK'; END IF;
  IF EXISTS (SELECT 1 FROM public.purchases WHERE user_id=_uid AND book_id=p_book_id) THEN
    RAISE EXCEPTION 'ALREADY_PURCHASED'; END IF;
  _pct := public.setting_num('platform_commission_percent', 15);
  _fee := floor(_b.price_kobo * _pct / 100.0)::bigint;
  _earn := _b.price_kobo - _fee;
  _ref := 'PUR-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,12));
  PERFORM public.ledger_move(_uid,'BOOK_PURCHASE', -_b.price_kobo, 'Purchase: ' || _b.title, jsonb_build_object('book_id',p_book_id));
  INSERT INTO public.purchases (user_id,book_id,author_id,amount_kobo,platform_fee_kobo,author_earning_kobo,reference)
  VALUES (_uid,p_book_id,_b.author_id,_b.price_kobo,_fee,_earn,_ref);
  PERFORM public.ledger_move(_b.author_id,'AUTHOR_EARNING', _earn, 'Sale: ' || _b.title, jsonb_build_object('book_id',p_book_id), 'earnings');
  INSERT INTO public.wallet_transactions (user_id,type,amount_kobo,balance_after_kobo,reference,description,metadata)
  VALUES (_b.author_id,'PLATFORM_FEE', -_fee, 0, 'FEE-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,12)),
          'Platform commission on ' || _b.title, jsonb_build_object('book_id',p_book_id));
  UPDATE public.books SET sales_count = sales_count + 1 WHERE id = p_book_id;
  INSERT INTO public.library (user_id,book_id) VALUES (_uid,p_book_id) ON CONFLICT DO NOTHING;
  PERFORM public.notify(_b.author_id,'SALE','You made a sale', _b.title || ' was purchased.', '/studio/earnings');
  PERFORM public.notify(_uid,'PURCHASE','Purchase successful','You now own ' || _b.title || '.', '/read/' || p_book_id::text);
  RETURN jsonb_build_object('ok',true,'reference',_ref);
END; $$;

-- ===== deposits =====
CREATE OR REPLACE FUNCTION public.create_deposit(p_amount_kobo bigint, p_sender_name text DEFAULT NULL, p_proof_url text DEFAULT NULL)
RETURNS public.deposits LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _uid uuid := auth.uid(); _d public.deposits; _acct jsonb;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'NOT_AUTHENTICATED'; END IF;
  IF p_amount_kobo IS NULL OR p_amount_kobo < 10000 THEN RAISE EXCEPTION 'AMOUNT_TOO_SMALL'; END IF;
  IF p_amount_kobo > 500000000 THEN RAISE EXCEPTION 'AMOUNT_TOO_LARGE'; END IF;
  IF (SELECT count(*) FROM public.deposits WHERE user_id=_uid AND status='PENDING') >= 5 THEN
    RAISE EXCEPTION 'TOO_MANY_PENDING'; END IF;
  SELECT value INTO _acct FROM public.platform_settings WHERE key='deposit_account';
  INSERT INTO public.deposits (user_id,amount_kobo,reference,sender_name,proof_url,bank_name,account_number,account_name)
  VALUES (_uid,p_amount_kobo,'LDY' || to_char(now(),'YYMMDD') || upper(substr(replace(gen_random_uuid()::text,'-',''),1,6)),
          NULLIF(trim(coalesce(p_sender_name,'')),''), NULLIF(trim(coalesce(p_proof_url,'')),''),
          COALESCE(_acct->>'bank','Moniepoint'), COALESCE(_acct->>'account_number','5223350726'), COALESCE(_acct->>'account_name','Okeke Clara'))
  RETURNING * INTO _d;
  RETURN _d;
END; $$;

CREATE OR REPLACE FUNCTION public.review_deposit(p_id uuid, p_approve boolean, p_note text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _uid uuid := auth.uid(); _d public.deposits; _rr record; _reward bigint;
BEGIN
  IF NOT public.is_staff(_uid) THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
  SELECT * INTO _d FROM public.deposits WHERE id = p_id FOR UPDATE;
  IF _d.id IS NULL THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
  IF _d.status <> 'PENDING' THEN RAISE EXCEPTION 'ALREADY_REVIEWED'; END IF;
  UPDATE public.deposits SET status = CASE WHEN p_approve THEN 'APPROVED' ELSE 'REJECTED' END::public.deposit_status,
    admin_note = p_note, reviewed_by = _uid, reviewed_at = now() WHERE id = p_id;
  IF p_approve THEN
    PERFORM public.ledger_move(_d.user_id,'DEPOSIT', _d.amount_kobo, 'Wallet deposit ' || _d.reference,
      jsonb_build_object('deposit_id',p_id,'reference',_d.reference));
    PERFORM public.notify(_d.user_id,'DEPOSIT','Deposit confirmed',
      'Your deposit of NGN ' || to_char(_d.amount_kobo/100.0,'FM999,999,990.00') || ' was credited.', '/wallet');
    SELECT * INTO _rr FROM public.referrals WHERE referred_id = _d.user_id AND NOT reward_paid;
    IF _rr.id IS NOT NULL THEN
      _reward := public.setting_num('referral_reward_kobo', 20000)::bigint;
      UPDATE public.referrals SET qualified = true, reward_paid = true, reward_kobo = _reward WHERE id = _rr.id;
      PERFORM public.ledger_move(_rr.referrer_id,'REFERRAL_REWARD', _reward, 'Referral reward', jsonb_build_object('referral_id',_rr.id));
      PERFORM public.notify(_rr.referrer_id,'REFERRAL','Referral reward earned',
        'You earned NGN ' || to_char(_reward/100.0,'FM999,999,990.00') || ' from a referral.', '/referrals');
    END IF;
  ELSE
    PERFORM public.notify(_d.user_id,'DEPOSIT','Deposit rejected',
      COALESCE(p_note,'Your deposit could not be verified.'), '/wallet');
  END IF;
  PERFORM public.log_action(CASE WHEN p_approve THEN 'deposit.approve' ELSE 'deposit.reject' END,'deposit',p_id::text,
    jsonb_build_object('amount_kobo',_d.amount_kobo,'note',p_note));
END; $$;

-- ===== withdrawals =====
CREATE OR REPLACE FUNCTION public.request_withdrawal(p_amount_kobo bigint, p_bank text, p_account_number text, p_account_name text)
RETURNS public.withdrawals LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _uid uuid := auth.uid(); _w public.withdrawals; _min bigint; _max bigint;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'NOT_AUTHENTICATED'; END IF;
  _min := public.setting_num('min_withdrawal_kobo',200000)::bigint;
  _max := public.setting_num('max_withdrawal_kobo',50000000)::bigint;
  IF p_amount_kobo < _min THEN RAISE EXCEPTION 'BELOW_MINIMUM'; END IF;
  IF p_amount_kobo > _max THEN RAISE EXCEPTION 'ABOVE_MAXIMUM'; END IF;
  IF coalesce(trim(p_bank),'')='' OR coalesce(trim(p_account_number),'')='' OR coalesce(trim(p_account_name),'')='' THEN
    RAISE EXCEPTION 'MISSING_BANK_DETAILS'; END IF;
  IF EXISTS (SELECT 1 FROM public.withdrawals WHERE user_id=_uid AND status IN ('REQUESTED','PROCESSING')) THEN
    RAISE EXCEPTION 'PENDING_WITHDRAWAL_EXISTS'; END IF;
  PERFORM public.ledger_move(_uid,'WITHDRAWAL', -p_amount_kobo, 'Withdrawal request', '{}'::jsonb, 'earnings');
  INSERT INTO public.withdrawals (user_id,amount_kobo,bank_name,account_number,account_name,reference)
  VALUES (_uid,p_amount_kobo,trim(p_bank),trim(p_account_number),trim(p_account_name),
    'WDR-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,10)))
  RETURNING * INTO _w;
  RETURN _w;
END; $$;

CREATE OR REPLACE FUNCTION public.process_withdrawal(p_id uuid, p_status public.withdrawal_status, p_note text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _uid uuid := auth.uid(); _w public.withdrawals;
BEGIN
  IF NOT public.is_admin(_uid) THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
  SELECT * INTO _w FROM public.withdrawals WHERE id = p_id FOR UPDATE;
  IF _w.id IS NULL THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
  IF _w.status IN ('COMPLETED','REJECTED','FAILED') THEN RAISE EXCEPTION 'ALREADY_FINALISED'; END IF;
  UPDATE public.withdrawals SET status = p_status, admin_note = p_note, reviewed_by = _uid, reviewed_at = now() WHERE id = p_id;
  IF p_status IN ('REJECTED','FAILED') THEN
    PERFORM public.ledger_move(_w.user_id,'WITHDRAWAL', _w.amount_kobo, 'Withdrawal reversed ' || _w.reference, '{}'::jsonb, 'earnings');
  END IF;
  PERFORM public.notify(_w.user_id,'WITHDRAWAL','Withdrawal ' || lower(p_status::text),
    COALESCE(p_note, 'Your withdrawal ' || _w.reference || ' is now ' || lower(p_status::text) || '.'), '/wallet');
  PERFORM public.log_action('withdrawal.' || lower(p_status::text),'withdrawal',p_id::text,jsonb_build_object('amount_kobo',_w.amount_kobo));
END; $$;

CREATE OR REPLACE FUNCTION public.admin_adjust_wallet(p_user uuid, p_amount_kobo bigint, p_note text, p_target text DEFAULT 'balance')
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
  PERFORM public.ledger_move(p_user,'ADJUSTMENT', p_amount_kobo, COALESCE(p_note,'Admin adjustment'), '{}'::jsonb,
    CASE WHEN p_target='earnings' THEN 'earnings' ELSE 'balance' END);
  PERFORM public.notify(p_user,'SYSTEM','Wallet adjusted', COALESCE(p_note,'An adjustment was made to your wallet.'), '/wallet');
  PERFORM public.log_action('wallet.adjust','user',p_user::text,jsonb_build_object('amount_kobo',p_amount_kobo,'note',p_note,'target',p_target));
END; $$;

-- ===== moderation =====
CREATE OR REPLACE FUNCTION public.submit_book(p_book_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _b public.books;
BEGIN
  SELECT * INTO _b FROM public.books WHERE id = p_book_id;
  IF _b.id IS NULL OR _b.author_id <> auth.uid() THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.chapters WHERE book_id=p_book_id AND is_published) THEN
    RAISE EXCEPTION 'NO_PUBLISHED_CHAPTERS'; END IF;
  UPDATE public.books SET status='submitted', submitted_at=now(), rejection_reason=NULL, updated_at=now() WHERE id=p_book_id;
END; $$;

CREATE OR REPLACE FUNCTION public.moderate_book(p_book_id uuid, p_status public.book_status, p_reason text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _b public.books; _f record;
BEGIN
  IF NOT public.is_staff(auth.uid()) THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
  SELECT * INTO _b FROM public.books WHERE id = p_book_id;
  IF _b.id IS NULL THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
  UPDATE public.books SET status = p_status, rejection_reason = p_reason, updated_at = now(),
    published_at = CASE WHEN p_status='approved' AND published_at IS NULL THEN now() ELSE published_at END
  WHERE id = p_book_id;
  PERFORM public.notify(_b.author_id,'MODERATION','Book ' || p_status::text,
    _b.title || ' is now ' || p_status::text || COALESCE('. ' || p_reason,''), '/studio/books');
  IF p_status = 'approved' AND _b.status <> 'approved' THEN
    FOR _f IN SELECT follower_id FROM public.follows WHERE author_id = _b.author_id LOOP
      PERFORM public.notify(_f.follower_id,'NEW_BOOK','New book published', _b.title || ' is now available.', '/book/' || p_book_id::text);
    END LOOP;
  END IF;
  PERFORM public.log_action('book.' || p_status::text,'book',p_book_id::text,jsonb_build_object('reason',p_reason));
END; $$;

CREATE OR REPLACE FUNCTION public.set_user_role(p_user uuid, p_role public.app_role, p_grant boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
  IF p_user = auth.uid() THEN RAISE EXCEPTION 'CANNOT_CHANGE_OWN_ROLE'; END IF;
  IF p_role = 'super_admin' AND NOT public.has_role(auth.uid(),'super_admin') THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
  IF p_grant THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (p_user, p_role) ON CONFLICT DO NOTHING;
    IF p_role = 'author' THEN UPDATE public.profiles SET is_author = true WHERE id = p_user; END IF;
  ELSE
    DELETE FROM public.user_roles WHERE user_id = p_user AND role = p_role;
  END IF;
  PERFORM public.log_action('role.' || CASE WHEN p_grant THEN 'grant' ELSE 'revoke' END,'user',p_user::text,jsonb_build_object('role',p_role));
END; $$;

CREATE OR REPLACE FUNCTION public.set_user_suspended(p_user uuid, p_suspended boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
  UPDATE public.profiles SET suspended = p_suspended WHERE id = p_user;
  PERFORM public.log_action(CASE WHEN p_suspended THEN 'user.suspend' ELSE 'user.restore' END,'user',p_user::text,'{}'::jsonb);
END; $$;

-- ===== misc =====
CREATE OR REPLACE FUNCTION public.increment_reads(p_book_id uuid)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.books SET reads_count = reads_count + 1 WHERE id = p_book_id AND status='approved';
$$;

CREATE OR REPLACE FUNCTION public.mark_all_notifications_read()
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.notifications SET read = true WHERE user_id = auth.uid() AND NOT read;
$$;

CREATE OR REPLACE FUNCTION public.reviews_rating_sync()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.books SET rating_sum = rating_sum + NEW.rating, rating_count = rating_count + 1 WHERE id = NEW.book_id;
  ELSIF TG_OP = 'UPDATE' THEN
    UPDATE public.books SET rating_sum = rating_sum - OLD.rating + NEW.rating WHERE id = NEW.book_id;
  ELSE
    UPDATE public.books SET rating_sum = rating_sum - OLD.rating, rating_count = rating_count - 1 WHERE id = OLD.book_id;
  END IF;
  RETURN NULL;
END; $$;
CREATE TRIGGER reviews_rating_sync_trg AFTER INSERT OR UPDATE OR DELETE ON public.reviews
FOR EACH ROW EXECUTE FUNCTION public.reviews_rating_sync();

CREATE OR REPLACE FUNCTION public.admin_stats()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _r jsonb;
BEGIN
  IF NOT public.is_staff(auth.uid()) THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
  SELECT jsonb_build_object(
    'total_users',(SELECT count(*) FROM public.profiles),
    'active_users',(SELECT count(DISTINCT user_id) FROM public.reading_progress WHERE last_read_at > now() - interval '30 days'),
    'total_books',(SELECT count(*) FROM public.books),
    'approved_books',(SELECT count(*) FROM public.books WHERE status='approved'),
    'pending_books',(SELECT count(*) FROM public.books WHERE status IN ('submitted','under_review')),
    'free_books',(SELECT count(*) FROM public.books WHERE status='approved' AND is_free),
    'paid_books',(SELECT count(*) FROM public.books WHERE status='approved' AND NOT is_free),
    'total_sales',(SELECT count(*) FROM public.purchases),
    'gross_sales_kobo',(SELECT COALESCE(sum(amount_kobo),0) FROM public.purchases),
    'platform_revenue_kobo',(SELECT COALESCE(sum(platform_fee_kobo),0) FROM public.purchases),
    'author_earnings_kobo',(SELECT COALESCE(sum(author_earning_kobo),0) FROM public.purchases),
    'pending_deposits',(SELECT count(*) FROM public.deposits WHERE status='PENDING'),
    'deposits_kobo',(SELECT COALESCE(sum(amount_kobo),0) FROM public.deposits WHERE status='APPROVED'),
    'pending_withdrawals',(SELECT count(*) FROM public.withdrawals WHERE status IN ('REQUESTED','PROCESSING')),
    'withdrawals_kobo',(SELECT COALESCE(sum(amount_kobo),0) FROM public.withdrawals WHERE status='COMPLETED'),
    'open_reports',(SELECT count(*) FROM public.reports WHERE status IN ('OPEN','REVIEWING')),
    'referrals',(SELECT count(*) FROM public.referrals),
    'sales_series',(SELECT COALESCE(jsonb_agg(x ORDER BY x->>'day'),'[]'::jsonb) FROM (
        SELECT jsonb_build_object('day', to_char(d.day,'Mon DD'), 'amount', COALESCE(sum(p.amount_kobo),0)/100.0) AS x
        FROM generate_series(current_date - interval '13 days', current_date, interval '1 day') d(day)
        LEFT JOIN public.purchases p ON date_trunc('day',p.created_at) = d.day
        GROUP BY d.day) s)
  ) INTO _r;
  RETURN _r;
END; $$;

CREATE OR REPLACE FUNCTION public.author_stats(p_author uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() <> p_author AND NOT public.is_staff(auth.uid()) THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
  RETURN (SELECT jsonb_build_object(
    'books',(SELECT count(*) FROM public.books WHERE author_id=p_author),
    'published',(SELECT count(*) FROM public.books WHERE author_id=p_author AND status='approved'),
    'reads',(SELECT COALESCE(sum(reads_count),0) FROM public.books WHERE author_id=p_author),
    'sales',(SELECT count(*) FROM public.purchases WHERE author_id=p_author),
    'revenue_kobo',(SELECT COALESCE(sum(author_earning_kobo),0) FROM public.purchases WHERE author_id=p_author),
    'followers',(SELECT count(*) FROM public.follows WHERE author_id=p_author),
    'earnings_kobo',(SELECT COALESCE(earnings_kobo,0) FROM public.wallets WHERE user_id=p_author),
    'total_earnings_kobo',(SELECT COALESCE(total_earnings_kobo,0) FROM public.wallets WHERE user_id=p_author)
  ));
END; $$;