-- Clearing transaction history now also clears the user's recent deposits.
CREATE OR REPLACE FUNCTION public.clear_my_transactions()
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  DELETE FROM public.wallet_transactions WHERE user_id = auth.uid();
  DELETE FROM public.deposits WHERE user_id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.admin_clear_transactions()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
  DELETE FROM public.wallet_transactions;
  DELETE FROM public.deposits;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.clear_my_transactions() FROM anon, public;
GRANT EXECUTE ON FUNCTION public.clear_my_transactions() TO authenticated;
REVOKE EXECUTE ON FUNCTION public.admin_clear_transactions() FROM anon, public;
GRANT EXECUTE ON FUNCTION public.admin_clear_transactions() TO authenticated;

-- A user can clear all their notifications at once.
CREATE OR REPLACE FUNCTION public.clear_my_notifications()
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  DELETE FROM public.notifications WHERE user_id = auth.uid();
$$;
REVOKE EXECUTE ON FUNCTION public.clear_my_notifications() FROM anon, public;
GRANT EXECUTE ON FUNCTION public.clear_my_notifications() TO authenticated;

-- Notify an author whenever someone new follows them.
CREATE OR REPLACE FUNCTION public.follow_notify()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _name text;
  _username text;
BEGIN
  SELECT full_name, username INTO _name, _username
  FROM public.profiles WHERE id = NEW.follower_id;
  PERFORM public.notify(
    NEW.author_id,
    'NEW_FOLLOWER',
    coalesce(_name, _username, 'Someone') || ' started following you',
    '@' || coalesce(_username, 'a reader') || ' is now following your author page.',
    '/author/' || NEW.follower_id::text
  );
  RETURN NEW;
END;
$$;

CREATE TRIGGER follow_notify_trigger
AFTER INSERT ON public.follows
FOR EACH ROW EXECUTE FUNCTION public.follow_notify();
