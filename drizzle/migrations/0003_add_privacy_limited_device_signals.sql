CREATE TABLE public.device_signals (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  device_hash text NOT NULL CHECK (char_length(device_hash) = 64),
  first_seen timestamptz NOT NULL DEFAULT now(),
  last_seen timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, device_hash)
);
GRANT SELECT, INSERT, UPDATE ON public.device_signals TO authenticated;
GRANT ALL ON public.device_signals TO service_role;
ALTER TABLE public.device_signals ENABLE ROW LEVEL SECURITY;
CREATE POLICY "device signals own read" ON public.device_signals FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "device signals staff read" ON public.device_signals FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));
CREATE POLICY "device signals own insert" ON public.device_signals FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "device signals own update" ON public.device_signals FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE INDEX device_signals_hash_idx ON public.device_signals(device_hash);