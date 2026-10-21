-- Creator-controlled live website configuration used by the website editor agent.
ALTER TABLE public.site_settings
  ADD COLUMN IF NOT EXISTS site_agent_config jsonb NOT NULL DEFAULT '{}'::jsonb;

INSERT INTO public.site_settings(id, announcement) VALUES (1, '') ON CONFLICT (id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.get_public_site_config()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(site_agent_config, '{}'::jsonb)
  FROM public.site_settings
  WHERE id = 1;
$$;

CREATE OR REPLACE FUNCTION public.update_site_agent_config(_caller_code text, _config jsonb)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE caller public.accounts;
BEGIN
  caller := public._caller(_caller_code);
  IF NOT caller.is_creator THEN RAISE EXCEPTION 'only the creator can edit website settings'; END IF;
  IF jsonb_typeof(_config) <> 'object' THEN RAISE EXCEPTION 'invalid website configuration'; END IF;
  PERFORM set_config('app.privileged', 'on', true);
  UPDATE public.site_settings
  SET site_agent_config = _config, updated_at = now()
  WHERE id = 1;
END $$;

GRANT EXECUTE ON FUNCTION public.get_public_site_config() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.update_site_agent_config(text, jsonb) TO anon, authenticated;
