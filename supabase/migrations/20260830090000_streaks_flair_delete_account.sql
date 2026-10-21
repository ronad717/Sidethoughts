-- Daily login streaks, unlockable flair rewards, and account deletion.

ALTER TABLE public.accounts ADD COLUMN IF NOT EXISTS flair TEXT;
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS flair TEXT;

CREATE TABLE IF NOT EXISTS public.login_streaks (
  account_id UUID PRIMARY KEY REFERENCES public.accounts(id) ON DELETE CASCADE,
  current_streak INT NOT NULL DEFAULT 0,
  longest_streak INT NOT NULL DEFAULT 0,
  last_login_date DATE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.login_streaks TO anon, authenticated;
GRANT ALL ON public.login_streaks TO service_role;
ALTER TABLE public.login_streaks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "login_streaks_no_direct_access" ON public.login_streaks FOR ALL USING (false) WITH CHECK (false);

-- Bumps the caller's streak at most once per UTC calendar day. Safe to call on every
-- app load: same-day calls are a no-op, a gap of more than one day resets the streak
-- (longest_streak is never reduced), and a consecutive day extends it.
CREATE OR REPLACE FUNCTION public.bump_login_streak(_caller_code text)
RETURNS TABLE(current_streak int, longest_streak int, is_new_day boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE acc public.accounts; row public.login_streaks; today date := (now() AT TIME ZONE 'utc')::date;
BEGIN
  acc := public._caller(_caller_code);
  SELECT * INTO row FROM public.login_streaks WHERE account_id = acc.id;

  IF NOT FOUND THEN
    INSERT INTO public.login_streaks(account_id, current_streak, longest_streak, last_login_date)
    VALUES (acc.id, 1, 1, today)
    RETURNING * INTO row;
    RETURN QUERY SELECT row.current_streak, row.longest_streak, true;
    RETURN;
  END IF;

  IF row.last_login_date = today THEN
    RETURN QUERY SELECT row.current_streak, row.longest_streak, false;
    RETURN;
  ELSIF row.last_login_date = today - 1 THEN
    UPDATE public.login_streaks
      SET current_streak = row.current_streak + 1,
          longest_streak = GREATEST(row.longest_streak, row.current_streak + 1),
          last_login_date = today, updated_at = now()
      WHERE account_id = acc.id
      RETURNING * INTO row;
  ELSE
    UPDATE public.login_streaks
      SET current_streak = 1,
          longest_streak = GREATEST(row.longest_streak, 1),
          last_login_date = today, updated_at = now()
      WHERE account_id = acc.id
      RETURNING * INTO row;
  END IF;
  RETURN QUERY SELECT row.current_streak, row.longest_streak, true;
END $$;
GRANT EXECUTE ON FUNCTION public.bump_login_streak(text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_my_streak(_caller_code text)
RETURNS TABLE(current_streak int, longest_streak int, flair text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE acc public.accounts;
BEGIN
  acc := public._caller(_caller_code);
  RETURN QUERY
    SELECT COALESCE(ls.current_streak, 0), COALESCE(ls.longest_streak, 0), acc.flair
    FROM (SELECT 1) x
    LEFT JOIN public.login_streaks ls ON ls.account_id = acc.id;
END $$;
GRANT EXECUTE ON FUNCTION public.get_my_streak(text) TO anon, authenticated;

-- Flairs are earned permanently by longest_streak, never lost if the current streak breaks.
CREATE OR REPLACE FUNCTION public.set_account_flair(_caller_code text, _flair text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE acc public.accounts; longest int; required int;
BEGIN
  acc := public._caller(_caller_code);
  IF _flair IS NULL OR _flair = '' THEN
    UPDATE public.accounts SET flair = NULL WHERE id = acc.id;
    RETURN;
  END IF;
  SELECT longest_streak INTO longest FROM public.login_streaks WHERE account_id = acc.id;
  longest := COALESCE(longest, 0);
  required := CASE _flair
    WHEN '🌱' THEN 3
    WHEN '🔥' THEN 7
    WHEN '⭐' THEN 14
    WHEN '👑' THEN 30
    ELSE NULL
  END;
  IF required IS NULL THEN
    RAISE EXCEPTION 'unknown flair';
  END IF;
  IF longest < required THEN
    RAISE EXCEPTION 'flair not unlocked yet';
  END IF;
  UPDATE public.accounts SET flair = _flair WHERE id = acc.id;
END $$;
GRANT EXECUTE ON FUNCTION public.set_account_flair(text, text) TO anon, authenticated;

-- Permanently deletes the caller's own account. Every table referencing accounts.id is
-- already ON DELETE CASCADE or ON DELETE SET NULL, so this cleanly removes messages, DMs,
-- friendships, blocks, presence, game saves, streaks, and chess matches with it.
CREATE OR REPLACE FUNCTION public.delete_account(_caller_code text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE acc public.accounts;
BEGIN
  acc := public._caller(_caller_code);
  DELETE FROM public.accounts WHERE id = acc.id;
END $$;
GRANT EXECUTE ON FUNCTION public.delete_account(text) TO anon, authenticated;

-- Include the new flair column when hydrating an existing account (matches every prior
-- column of get_account_by_code exactly, just with flair appended).
CREATE OR REPLACE FUNCTION public.get_account_by_code(_code text)
RETURNS TABLE(id uuid, username text, pronouns text, dms_consent boolean, is_creator boolean, is_moderator boolean, ban_count integer, age integer, created_at timestamp with time zone, fingerprint text, strikes integer, text_color text, age_edit_available boolean, flair text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  RETURN QUERY
  SELECT a.id, a.username, a.pronouns, a.dms_consent, a.is_creator, a.is_moderator, a.ban_count, a.age, a.created_at, a.fingerprint, a.strikes, a.text_color, a.age_edit_available, a.flair
  FROM public.accounts a WHERE a.account_number = _code;
END $$;
GRANT EXECUTE ON FUNCTION public.get_account_by_code(text) TO anon, authenticated;
