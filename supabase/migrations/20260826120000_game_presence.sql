-- Real, database-backed "who is playing what" presence for the games hub.
-- Mirrors the existing public.presence pattern used for vent/chat room counts:
-- no direct table SELECT, everything goes through SECURITY DEFINER RPCs, and
-- a row only counts as "active" for a short heartbeat window.

CREATE TABLE IF NOT EXISTS public.game_presence (
  account_id UUID PRIMARY KEY REFERENCES public.accounts(id) ON DELETE CASCADE,
  game_slug TEXT NOT NULL,
  last_seen TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.game_presence TO anon, authenticated;
GRANT ALL ON public.game_presence TO service_role;
ALTER TABLE public.game_presence ENABLE ROW LEVEL SECURITY;
CREATE POLICY "game_presence_no_direct_select" ON public.game_presence FOR SELECT USING (false);
CREATE POLICY "game_presence_no_direct_write" ON public.game_presence FOR ALL USING (false) WITH CHECK (false);

CREATE OR REPLACE FUNCTION public.upsert_game_presence(_caller_code text, _game_slug text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE acc public.accounts;
BEGIN
  acc := public._caller(_caller_code);
  IF _game_slug IS NULL OR _game_slug !~ '^[a-z0-9_-]{1,40}$' THEN
    RAISE EXCEPTION 'invalid game slug';
  END IF;
  INSERT INTO public.game_presence(account_id, game_slug, last_seen)
    VALUES (acc.id, _game_slug, now())
  ON CONFLICT (account_id) DO UPDATE SET game_slug = EXCLUDED.game_slug, last_seen = EXCLUDED.last_seen;
END $$;
GRANT EXECUTE ON FUNCTION public.upsert_game_presence(text, text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.clear_game_presence(_caller_code text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE acc public.accounts;
BEGIN
  acc := public._caller(_caller_code);
  DELETE FROM public.game_presence WHERE account_id = acc.id;
END $$;
GRANT EXECUTE ON FUNCTION public.clear_game_presence(text) TO anon, authenticated;

-- Per-game counts, active in the last 45 seconds (same window as get_room_counts).
CREATE OR REPLACE FUNCTION public.get_game_activity()
RETURNS TABLE(game_slug text, count integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.game_slug, count(*)::int
  FROM public.game_presence p
  WHERE p.last_seen >= now() - interval '45 seconds'
  GROUP BY p.game_slug;
$$;
GRANT EXECUTE ON FUNCTION public.get_game_activity() TO anon, authenticated;
