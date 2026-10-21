
-- Presence RPCs (SECURITY DEFINER so no SELECT-on-presence needed)
CREATE OR REPLACE FUNCTION public.upsert_presence(_caller_code text, _room text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE acc public.accounts;
BEGIN
  acc := public._caller(_caller_code);
  IF _room NOT IN ('vent','chat') THEN RAISE EXCEPTION 'invalid room'; END IF;
  INSERT INTO public.presence(account_id, room, last_seen)
    VALUES (acc.id, _room, now())
  ON CONFLICT (account_id) DO UPDATE SET room = EXCLUDED.room, last_seen = EXCLUDED.last_seen;
END $$;

CREATE OR REPLACE FUNCTION public.clear_presence(_caller_code text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE acc public.accounts;
BEGIN
  acc := public._caller(_caller_code);
  DELETE FROM public.presence WHERE account_id = acc.id;
END $$;

-- Site visits tracking
CREATE TABLE IF NOT EXISTS public.site_visits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fingerprint text UNIQUE,
  visit_count int NOT NULL DEFAULT 1,
  first_at timestamptz NOT NULL DEFAULT now(),
  last_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.site_visits TO service_role;
ALTER TABLE public.site_visits ENABLE ROW LEVEL SECURITY;
CREATE POLICY "no direct site_visits" ON public.site_visits FOR SELECT USING (false);

CREATE OR REPLACE FUNCTION public.record_visit(_fingerprint text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF _fingerprint IS NULL OR length(_fingerprint) = 0 THEN RETURN; END IF;
  INSERT INTO public.site_visits(fingerprint) VALUES (_fingerprint)
  ON CONFLICT (fingerprint) DO UPDATE SET visit_count = site_visits.visit_count + 1, last_at = now();
END $$;

CREATE OR REPLACE FUNCTION public.get_visit_stats(_caller_code text)
RETURNS TABLE(unique_visitors int, total_visits bigint) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE caller public.accounts;
BEGIN
  caller := public._caller(_caller_code);
  IF NOT caller.is_creator THEN RAISE EXCEPTION 'only creator'; END IF;
  RETURN QUERY SELECT count(*)::int, COALESCE(sum(visit_count),0)::bigint FROM public.site_visits;
END $$;
