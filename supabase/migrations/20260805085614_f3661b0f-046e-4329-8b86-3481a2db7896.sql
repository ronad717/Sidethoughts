CREATE TABLE IF NOT EXISTS public.game_saves (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  slug text NOT NULL,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (account_id, slug)
);

GRANT ALL ON public.game_saves TO service_role;
ALTER TABLE public.game_saves ENABLE ROW LEVEL SECURITY;
CREATE POLICY gs_no_direct_access ON public.game_saves FOR ALL USING (false) WITH CHECK (false);

CREATE OR REPLACE FUNCTION public.save_game_state(_caller_code text, _slug text, _data jsonb)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_id uuid;
BEGIN
  SELECT a.id INTO v_id FROM public.accounts a WHERE a.account_number = _caller_code;
  IF v_id IS NULL THEN RETURN; END IF;
  INSERT INTO public.game_saves (account_id, slug, data, updated_at)
  VALUES (v_id, _slug, COALESCE(_data, '{}'::jsonb), now())
  ON CONFLICT (account_id, slug)
  DO UPDATE SET data = EXCLUDED.data, updated_at = now();
END;
$$;

CREATE OR REPLACE FUNCTION public.load_game_states(_caller_code text)
RETURNS TABLE (slug text, data jsonb, updated_at timestamptz)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT g.slug, g.data, g.updated_at
  FROM public.game_saves g
  JOIN public.accounts a ON a.id = g.account_id
  WHERE a.account_number = _caller_code;
$$;