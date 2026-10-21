-- A private diary. No SELECT policy exists at all — not even the creator/moderators can read
-- these through the database directly — every access goes through a SECURITY DEFINER RPC that
-- hard-checks account_id = caller.id, so "nobody else can ever see this" is actually true, not
-- just a promise in the UI copy.
CREATE TABLE IF NOT EXISTS public.diary_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  entry_date date NOT NULL,
  content text NOT NULL DEFAULT '' CHECK (length(content) <= 20000),
  stickers jsonb NOT NULL DEFAULT '[]'::jsonb,
  scribble_data_url text,
  accent_color text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(account_id, entry_date)
);
CREATE INDEX IF NOT EXISTS diary_entries_account_idx ON public.diary_entries(account_id, entry_date DESC);
ALTER TABLE public.diary_entries ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS diary_entries_no_direct_access ON public.diary_entries;
CREATE POLICY diary_entries_no_direct_access ON public.diary_entries FOR ALL USING (false) WITH CHECK (false);
GRANT ALL ON public.diary_entries TO service_role;

CREATE TABLE IF NOT EXISTS public.diary_prompt_answers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  prompt_index int NOT NULL,
  answer text NOT NULL DEFAULT '' CHECK (length(answer) <= 5000),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(account_id, prompt_index)
);
ALTER TABLE public.diary_prompt_answers ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS diary_prompt_answers_no_direct_access ON public.diary_prompt_answers;
CREATE POLICY diary_prompt_answers_no_direct_access ON public.diary_prompt_answers FOR ALL USING (false) WITH CHECK (false);
GRANT ALL ON public.diary_prompt_answers TO service_role;

CREATE OR REPLACE FUNCTION public.get_diary_entry(_caller_code text, _entry_date date)
RETURNS TABLE(content text, stickers jsonb, scribble_data_url text, accent_color text, updated_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE me public.accounts;
BEGIN
  me := public._caller(_caller_code);
  RETURN QUERY SELECT d.content, d.stickers, d.scribble_data_url, d.accent_color, d.updated_at
    FROM public.diary_entries d WHERE d.account_id = me.id AND d.entry_date = _entry_date;
END $$;
GRANT EXECUTE ON FUNCTION public.get_diary_entry(text, date) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.list_diary_dates(_caller_code text)
RETURNS TABLE(entry_date date, has_content boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE me public.accounts;
BEGIN
  me := public._caller(_caller_code);
  RETURN QUERY SELECT d.entry_date, (length(d.content) > 0 OR d.scribble_data_url IS NOT NULL)
    FROM public.diary_entries d WHERE d.account_id = me.id ORDER BY d.entry_date DESC LIMIT 400;
END $$;
GRANT EXECUTE ON FUNCTION public.list_diary_dates(text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.save_diary_entry(
  _caller_code text, _entry_date date, _content text, _stickers jsonb, _scribble_data_url text, _accent_color text
)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me public.accounts;
BEGIN
  me := public._caller(_caller_code);
  IF _scribble_data_url IS NOT NULL AND length(_scribble_data_url) > 900000 THEN
    RAISE EXCEPTION 'scribble too large';
  END IF;
  PERFORM set_config('app.privileged', 'on', true);
  INSERT INTO public.diary_entries(account_id, entry_date, content, stickers, scribble_data_url, accent_color, updated_at)
    VALUES (me.id, _entry_date, coalesce(_content, ''), coalesce(_stickers, '[]'::jsonb), _scribble_data_url, _accent_color, now())
  ON CONFLICT (account_id, entry_date) DO UPDATE SET
    content = coalesce(_content, ''), stickers = coalesce(_stickers, '[]'::jsonb),
    scribble_data_url = _scribble_data_url, accent_color = _accent_color, updated_at = now();
END $$;
GRANT EXECUTE ON FUNCTION public.save_diary_entry(text, date, text, jsonb, text, text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.delete_diary_entry(_caller_code text, _entry_date date)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me public.accounts;
BEGIN
  me := public._caller(_caller_code);
  PERFORM set_config('app.privileged', 'on', true);
  DELETE FROM public.diary_entries WHERE account_id = me.id AND entry_date = _entry_date;
END $$;
GRANT EXECUTE ON FUNCTION public.delete_diary_entry(text, date) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.list_prompt_answers(_caller_code text)
RETURNS TABLE(prompt_index int, answer text, updated_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE me public.accounts;
BEGIN
  me := public._caller(_caller_code);
  RETURN QUERY SELECT a.prompt_index, a.answer, a.updated_at FROM public.diary_prompt_answers a WHERE a.account_id = me.id;
END $$;
GRANT EXECUTE ON FUNCTION public.list_prompt_answers(text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.save_prompt_answer(_caller_code text, _prompt_index int, _answer text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me public.accounts;
BEGIN
  me := public._caller(_caller_code);
  PERFORM set_config('app.privileged', 'on', true);
  INSERT INTO public.diary_prompt_answers(account_id, prompt_index, answer, updated_at)
    VALUES (me.id, _prompt_index, coalesce(_answer, ''), now())
  ON CONFLICT (account_id, prompt_index) DO UPDATE SET answer = coalesce(_answer, ''), updated_at = now();
END $$;
GRANT EXECUTE ON FUNCTION public.save_prompt_answer(text, int, text) TO anon, authenticated;

-- Chess invites: one outgoing invite per hour per sender, as requested — and accepting an
-- invite immediately refunds the sender's cooldown (rather than making them wait out the full
-- hour just because someone said yes quickly).
ALTER TABLE public.accounts ADD COLUMN IF NOT EXISTS last_chess_invite_at timestamptz;

CREATE OR REPLACE FUNCTION public.send_chess_invite(_caller_code text, _to_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE caller public.accounts; target public.accounts; mid uuid; wait_secs int;
BEGIN
  caller := public._caller(_caller_code);
  SELECT * INTO target FROM public.accounts WHERE id = _to_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'unknown user'; END IF;
  IF target.id = caller.id THEN RAISE EXCEPTION 'cannot invite yourself'; END IF;
  SELECT id INTO mid FROM public.chess_matches
    WHERE status IN ('pending','active')
      AND ((host_id = caller.id AND guest_id = _to_id) OR (host_id = _to_id AND guest_id = caller.id))
    ORDER BY created_at DESC LIMIT 1;
  IF mid IS NOT NULL THEN RETURN mid; END IF;
  IF caller.last_chess_invite_at IS NOT NULL AND caller.last_chess_invite_at > now() - interval '1 hour' THEN
    wait_secs := ceil(extract(epoch FROM (caller.last_chess_invite_at + interval '1 hour' - now())));
    RAISE EXCEPTION 'You can only send one chess invite per hour. Try again in % minutes.', GREATEST(1, wait_secs / 60);
  END IF;
  INSERT INTO public.chess_matches(host_id, guest_id, host_username, guest_username)
    VALUES (caller.id, _to_id, caller.username, target.username) RETURNING id INTO mid;
  PERFORM set_config('app.privileged', 'on', true);
  UPDATE public.accounts SET last_chess_invite_at = now() WHERE id = caller.id;
  INSERT INTO public.notifications(account_id, content)
    VALUES (_to_id, caller.username || ' invited you to a game of chess. Open Quiet Space then Chess to play.');
  RETURN mid;
END $$;
GRANT EXECUTE ON FUNCTION public.send_chess_invite(text, uuid) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.respond_chess_invite(_caller_code text, _match_id uuid, _accept boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE me uuid; m public.chess_matches;
BEGIN
  me := (public._caller(_caller_code)).id;
  SELECT * INTO m FROM public.chess_matches WHERE id = _match_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'unknown match'; END IF;
  IF m.guest_id <> me THEN RAISE EXCEPTION 'not your invite'; END IF;
  PERFORM set_config('app.privileged', 'on', true);
  UPDATE public.chess_matches
    SET status = CASE WHEN _accept THEN 'active' ELSE 'declined' END, updated_at = now()
    WHERE id = _match_id;
  IF _accept THEN
    -- Refund the sender's hourly invite cooldown right away since this one got taken up.
    UPDATE public.accounts SET last_chess_invite_at = NULL WHERE id = m.host_id;
    INSERT INTO public.notifications(account_id, content)
      VALUES (m.host_id, m.guest_username || ' accepted your chess invite.');
  END IF;
END $$;
GRANT EXECUTE ON FUNCTION public.respond_chess_invite(text, uuid, boolean) TO anon, authenticated;
