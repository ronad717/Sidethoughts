-- Creator-authored feature polls with anonymous account voting.
-- Direct table access is blocked; all reads/writes go through validated RPCs.
CREATE TABLE IF NOT EXISTS public.feature_polls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
  description text NOT NULL CHECK (char_length(description) BETWEEN 1 AND 1000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS feature_polls_created_idx ON public.feature_polls(created_at DESC);
ALTER TABLE public.feature_polls ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS feature_polls_no_direct_access ON public.feature_polls;
CREATE POLICY feature_polls_no_direct_access ON public.feature_polls FOR ALL TO public USING (false) WITH CHECK (false);
GRANT ALL ON public.feature_polls TO service_role;

CREATE TABLE IF NOT EXISTS public.feature_poll_options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  poll_id uuid NOT NULL REFERENCES public.feature_polls(id) ON DELETE CASCADE,
  label text NOT NULL CHECK (char_length(label) BETWEEN 1 AND 100),
  position integer NOT NULL CHECK (position BETWEEN 0 AND 7),
  UNIQUE (poll_id, position)
);
ALTER TABLE public.feature_poll_options ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS feature_poll_options_no_direct_access ON public.feature_poll_options;
CREATE POLICY feature_poll_options_no_direct_access ON public.feature_poll_options FOR ALL TO public USING (false) WITH CHECK (false);
GRANT ALL ON public.feature_poll_options TO service_role;

CREATE TABLE IF NOT EXISTS public.feature_poll_votes (
  poll_id uuid NOT NULL REFERENCES public.feature_polls(id) ON DELETE CASCADE,
  option_id uuid NOT NULL REFERENCES public.feature_poll_options(id) ON DELETE CASCADE,
  account_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (poll_id, account_id)
);
ALTER TABLE public.feature_poll_votes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS feature_poll_votes_no_direct_access ON public.feature_poll_votes;
CREATE POLICY feature_poll_votes_no_direct_access ON public.feature_poll_votes FOR ALL TO public USING (false) WITH CHECK (false);
GRANT ALL ON public.feature_poll_votes TO service_role;

CREATE OR REPLACE FUNCTION public.list_feature_polls(_caller_code text)
RETURNS TABLE(id uuid, title text, description text, created_at timestamptz, options jsonb, my_vote uuid)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE caller public.accounts;
BEGIN
  caller := public._caller(_caller_code);
  IF EXISTS (SELECT 1 FROM public.bans b WHERE b.account_id = caller.id AND b.active = true AND b.lift_at > now()) THEN
    RAISE EXCEPTION 'You cannot use feature polls while banned';
  END IF;
  RETURN QUERY
  SELECT p.id, p.title, p.description, p.created_at,
    COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', o.id, 'label', o.label, 'position', o.position,
        'vote_count', (SELECT count(*) FROM public.feature_poll_votes v WHERE v.option_id = o.id),
        'voted_by_me', EXISTS (SELECT 1 FROM public.feature_poll_votes v WHERE v.option_id = o.id AND v.account_id = caller.id)
      ) ORDER BY o.position)
      FROM public.feature_poll_options o WHERE o.poll_id = p.id
    ), '[]'::jsonb),
    (SELECT v.option_id FROM public.feature_poll_votes v WHERE v.poll_id = p.id AND v.account_id = caller.id)
  FROM public.feature_polls p
  ORDER BY p.created_at DESC
  LIMIT 100;
END $$;
GRANT EXECUTE ON FUNCTION public.list_feature_polls(text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.create_feature_poll(_caller_code text, _title text, _description text, _options jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE caller public.accounts; clean_title text; clean_description text; new_poll_id uuid; option_count integer;
BEGIN
  caller := public._caller(_caller_code);
  IF NOT caller.is_creator THEN RAISE EXCEPTION 'Only the creator can publish feature polls'; END IF;
  clean_title := btrim(COALESCE(_title, ''));
  clean_description := btrim(COALESCE(_description, ''));
  IF char_length(clean_title) < 1 OR char_length(clean_title) > 120 THEN RAISE EXCEPTION 'Poll titles must be between 1 and 120 characters'; END IF;
  IF char_length(clean_description) < 1 OR char_length(clean_description) > 1000 THEN RAISE EXCEPTION 'Descriptions must be between 1 and 1000 characters'; END IF;
  IF _options IS NULL OR jsonb_typeof(_options) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Please add at least two options'; END IF;
  option_count := jsonb_array_length(_options);
  IF option_count < 2 OR option_count > 8 THEN RAISE EXCEPTION 'Polls need between 2 and 8 options'; END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(_options) AS item(value)
    WHERE jsonb_typeof(item.value) <> 'string' OR char_length(btrim(item.value #>> '{}')) < 1 OR char_length(btrim(item.value #>> '{}')) > 100
  ) THEN RAISE EXCEPTION 'Each option must have between 1 and 100 characters'; END IF;
  IF (SELECT count(DISTINCT lower(btrim(value))) FROM jsonb_array_elements_text(_options)) <> option_count THEN
    RAISE EXCEPTION 'Poll options must have different names';
  END IF;
  INSERT INTO public.feature_polls(creator_id, title, description)
  VALUES (caller.id, clean_title, clean_description) RETURNING id INTO new_poll_id;
  INSERT INTO public.feature_poll_options(poll_id, label, position)
  SELECT new_poll_id, btrim(value), ordinality::integer - 1
  FROM jsonb_array_elements_text(_options) WITH ORDINALITY;
  RETURN new_poll_id;
END $$;
GRANT EXECUTE ON FUNCTION public.create_feature_poll(text, text, text, jsonb) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.vote_feature_poll(_caller_code text, _poll_id uuid, _option_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE caller public.accounts;
BEGIN
  caller := public._caller(_caller_code);
  IF EXISTS (SELECT 1 FROM public.bans b WHERE b.account_id = caller.id AND b.active = true AND b.lift_at > now()) THEN
    RAISE EXCEPTION 'You cannot vote while banned';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.feature_polls p WHERE p.id = _poll_id) THEN RAISE EXCEPTION 'Poll not found'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.feature_poll_options o WHERE o.id = _option_id AND o.poll_id = _poll_id) THEN
    RAISE EXCEPTION 'That option does not belong to this poll';
  END IF;
  INSERT INTO public.feature_poll_votes(poll_id, option_id, account_id)
  VALUES (_poll_id, _option_id, caller.id)
  ON CONFLICT (poll_id, account_id) DO UPDATE SET option_id = EXCLUDED.option_id, created_at = now();
END $$;
GRANT EXECUTE ON FUNCTION public.vote_feature_poll(text, uuid, uuid) TO anon, authenticated;
