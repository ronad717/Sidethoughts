
-- Dedupe: for each lower(username), keep the earliest, suffix the rest.
WITH ranked AS (
  SELECT id, username,
    row_number() OVER (PARTITION BY lower(username) ORDER BY created_at ASC, id ASC) AS rn
  FROM public.accounts
  WHERE username IS NOT NULL AND username NOT LIKE 'anonymous-%'
)
UPDATE public.accounts a
SET username = a.username || '-' || substr(a.id::text, 1, 4)
FROM ranked r
WHERE a.id = r.id AND r.rn > 1;

-- Case-insensitive unique username (excludes ephemeral anon-*)
CREATE UNIQUE INDEX IF NOT EXISTS accounts_username_ci_uniq
  ON public.accounts (lower(username))
  WHERE username IS NOT NULL AND username NOT LIKE 'anonymous-%';

-- Anonymous account creation
CREATE OR REPLACE FUNCTION public.create_anon_account(_username text, _fingerprint text)
RETURNS TABLE(id uuid, account_number text, username text, pronouns text, dms_consent boolean, is_creator boolean, is_moderator boolean, ban_count integer, age integer, created_at timestamptz, fingerprint text, strikes integer, text_color text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE new_code text; new_id uuid;
BEGIN
  IF _fingerprint IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.bans WHERE fingerprint = _fingerprint AND active = true AND lift_at > now()
  ) THEN
    RAISE EXCEPTION 'device is currently banned' USING ERRCODE = 'P0001';
  END IF;
  new_code := 'anon-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 12);
  PERFORM set_config('app.privileged', 'on', true);
  INSERT INTO public.accounts(account_number, username, dms_consent, fingerprint)
    VALUES (new_code, _username, false, _fingerprint)
    RETURNING accounts.id INTO new_id;
  RETURN QUERY
    SELECT a.id, a.account_number, a.username, a.pronouns, a.dms_consent, a.is_creator, a.is_moderator, a.ban_count, a.age, a.created_at, a.fingerprint, a.strikes, a.text_color
    FROM public.accounts a WHERE a.id = new_id;
END $$;

CREATE OR REPLACE FUNCTION public.create_account(_code text, _username text, _fingerprint text)
RETURNS TABLE(id uuid, account_number text, username text, pronouns text, dms_consent boolean, is_creator boolean, is_moderator boolean, ban_count integer, age integer, created_at timestamptz, fingerprint text, strikes integer, text_color text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE new_id uuid;
BEGIN
  IF _fingerprint IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.bans WHERE fingerprint = _fingerprint AND active = true AND lift_at > now()
  ) THEN
    RAISE EXCEPTION 'device is currently banned' USING ERRCODE = 'P0001';
  END IF;
  IF EXISTS (SELECT 1 FROM public.accounts WHERE account_number = _code) THEN
    RAISE EXCEPTION 'account code already exists';
  END IF;
  PERFORM set_config('app.privileged', 'on', true);
  INSERT INTO public.accounts(account_number, username, dms_consent, fingerprint)
    VALUES (_code, _username, false, _fingerprint)
    RETURNING accounts.id INTO new_id;
  RETURN QUERY
    SELECT a.id, a.account_number, a.username, a.pronouns, a.dms_consent, a.is_creator, a.is_moderator, a.ban_count, a.age, a.created_at, a.fingerprint, a.strikes, a.text_color
    FROM public.accounts a WHERE a.id = new_id;
END $$;

CREATE OR REPLACE FUNCTION public.check_fingerprint_ban(_fingerprint text)
RETURNS TABLE(id uuid, reason text, banned_by text, lift_at timestamptz, active boolean, created_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT b.id, b.reason, b.banned_by, b.lift_at, b.active, b.created_at
  FROM public.bans b
  WHERE b.fingerprint = _fingerprint AND b.active = true AND b.lift_at > now()
  ORDER BY b.lift_at DESC LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.get_my_active_ban(_caller_code text)
RETURNS TABLE(id uuid, reason text, banned_by text, lift_at timestamptz, active boolean, created_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE me uuid; is_c boolean;
BEGIN
  SELECT a.id, a.is_creator INTO me, is_c FROM public.accounts a WHERE a.account_number = _caller_code;
  IF me IS NULL OR is_c THEN RETURN; END IF;
  RETURN QUERY
    SELECT b.id, b.reason, b.banned_by, b.lift_at, b.active, b.created_at
    FROM public.bans b
    WHERE b.account_id = me AND b.active = true AND b.lift_at > now()
    ORDER BY b.lift_at DESC LIMIT 1;
END $$;

CREATE OR REPLACE FUNCTION public.list_my_blocks(_caller_code text)
RETURNS TABLE(id uuid, blocked_id uuid, blocked_username text, created_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE me uuid;
BEGIN
  me := (public._caller(_caller_code)).id;
  RETURN QUERY SELECT b.id, b.blocked_id, b.blocked_username, b.created_at
    FROM public.blocks b WHERE b.blocker_id = me ORDER BY b.created_at DESC;
END $$;

CREATE OR REPLACE FUNCTION public.list_active_bans(_caller_code text)
RETURNS TABLE(id uuid, account_id uuid, username text, reason text, banned_by text, lift_at timestamptz, created_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE caller public.accounts;
BEGIN
  caller := public._caller(_caller_code);
  IF NOT (caller.is_creator OR caller.is_moderator) THEN RAISE EXCEPTION 'unauthorized'; END IF;
  RETURN QUERY
    SELECT b.id, b.account_id, a.username, b.reason, b.banned_by, b.lift_at, b.created_at
    FROM public.bans b LEFT JOIN public.accounts a ON a.id = b.account_id
    WHERE b.active = true AND b.lift_at > now()
    ORDER BY b.lift_at DESC;
END $$;

CREATE OR REPLACE FUNCTION public.update_ban_duration(_caller_code text, _ban_id uuid, _lift_at timestamptz)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE caller public.accounts;
BEGIN
  caller := public._caller(_caller_code);
  IF NOT (caller.is_creator OR caller.is_moderator) THEN RAISE EXCEPTION 'unauthorized'; END IF;
  IF _lift_at <= now() THEN RAISE EXCEPTION 'lift_at must be in the future'; END IF;
  PERFORM set_config('app.privileged', 'on', true);
  UPDATE public.bans SET lift_at = _lift_at, active = true WHERE id = _ban_id;
END $$;

CREATE OR REPLACE FUNCTION public.messages_rate_limit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE acc record; recent_msgs int; recent_gifs int; word_count int;
BEGIN
  SELECT is_creator, strikes INTO acc FROM public.accounts WHERE id = NEW.account_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'unknown account'; END IF;
  IF acc.is_creator THEN RETURN NEW; END IF;

  IF COALESCE(acc.strikes, 0) >= 3 THEN
    RAISE EXCEPTION 'you have 3 or more strikes and cannot send messages';
  END IF;

  IF NEW.content IS NOT NULL AND NEW.content <> '' THEN
    word_count := array_length(regexp_split_to_array(trim(NEW.content), '\s+'), 1);
    IF word_count > 500 THEN RAISE EXCEPTION 'message exceeds 500 words'; END IF;
  END IF;

  IF NEW.gif_url IS NULL THEN
    SELECT count(*) INTO recent_msgs FROM public.messages
      WHERE account_id = NEW.account_id AND gif_url IS NULL
        AND created_at > now() - interval '7 seconds';
    IF recent_msgs >= 3 THEN RAISE EXCEPTION 'rate: max 3 messages per 7 seconds'; END IF;
  ELSE
    SELECT count(*) INTO recent_gifs FROM public.messages
      WHERE account_id = NEW.account_id AND gif_url IS NOT NULL
        AND created_at > now() - interval '10 minutes';
    IF recent_gifs >= 3 THEN RAISE EXCEPTION 'rate: max 3 GIFs per 10 minutes'; END IF;
  END IF;

  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.add_strike(_caller_code text, _target_id uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE caller public.accounts; target public.accounts; new_count int; has_active_ban boolean;
BEGIN
  caller := public._caller(_caller_code);
  IF NOT (caller.is_creator OR caller.is_moderator) THEN RAISE EXCEPTION 'unauthorized'; END IF;
  SELECT * INTO target FROM public.accounts WHERE id = _target_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'unknown target'; END IF;
  IF target.is_creator THEN RAISE EXCEPTION 'cannot strike creator'; END IF;
  SELECT EXISTS(SELECT 1 FROM public.bans WHERE account_id = _target_id AND active = true AND lift_at > now())
    INTO has_active_ban;
  IF has_active_ban THEN RAISE EXCEPTION 'user is currently banned; strikes not accepted'; END IF;

  PERFORM set_config('app.privileged', 'on', true);
  UPDATE public.accounts SET strikes = COALESCE(strikes,0) + 1 WHERE id = _target_id
    RETURNING strikes INTO new_count;

  IF new_count >= 3 THEN
    INSERT INTO public.bans(account_id, reason, banned_by, lift_at, fingerprint, active)
      VALUES (_target_id, 'auto: 3 strikes', 'system', now() + interval '1 hour', target.fingerprint, true);
    UPDATE public.accounts SET ban_count = COALESCE(ban_count,0) + 1 WHERE id = _target_id;
  END IF;

  RETURN new_count;
END $$;

CREATE OR REPLACE FUNCTION public.lift_ban(_caller_code text, _ban_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE caller public.accounts; tgt uuid;
BEGIN
  caller := public._caller(_caller_code);
  IF NOT (caller.is_creator OR caller.is_moderator) THEN RAISE EXCEPTION 'unauthorized'; END IF;
  SELECT account_id INTO tgt FROM public.bans WHERE id = _ban_id;
  PERFORM set_config('app.privileged', 'on', true);
  UPDATE public.bans SET active = false, lift_at = now() WHERE id = _ban_id;
  IF tgt IS NOT NULL THEN
    UPDATE public.accounts SET strikes = 0 WHERE id = tgt;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.decide_ban_appeal(_caller_code text, _appeal_id uuid, _approve boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE caller public.accounts; ban_ref uuid; tgt uuid;
BEGIN
  caller := public._caller(_caller_code);
  IF NOT (caller.is_creator OR caller.is_moderator) THEN RAISE EXCEPTION 'unauthorized'; END IF;
  SELECT ban_id INTO ban_ref FROM public.ban_appeals WHERE id = _appeal_id;
  UPDATE public.ban_appeals
    SET status = CASE WHEN _approve THEN 'approved' ELSE 'denied' END
    WHERE id = _appeal_id;
  IF _approve AND ban_ref IS NOT NULL THEN
    SELECT account_id INTO tgt FROM public.bans WHERE id = ban_ref;
    PERFORM set_config('app.privileged', 'on', true);
    UPDATE public.bans SET active = false, lift_at = now() WHERE id = ban_ref;
    IF tgt IS NOT NULL THEN
      UPDATE public.accounts SET strikes = 0 WHERE id = tgt;
    END IF;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.update_profile(_caller_code text, _username text, _pronouns text, _dms_consent boolean, _age integer, _text_color text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE caller public.accounts;
BEGIN
  caller := public._caller(_caller_code);
  IF _username IS NOT NULL AND (length(_username) < 3 OR length(_username) > 30) THEN
    RAISE EXCEPTION 'username length invalid';
  END IF;
  IF _username IS NOT NULL AND lower(_username) <> lower(caller.username) THEN
    IF EXISTS (SELECT 1 FROM public.accounts WHERE lower(username) = lower(_username) AND id <> caller.id) THEN
      RAISE EXCEPTION 'username already taken';
    END IF;
  END IF;
  IF _age IS NOT NULL AND (_age < 13 OR _age > 120) THEN
    RAISE EXCEPTION 'age invalid';
  END IF;
  PERFORM set_config('app.privileged', 'on', true);
  UPDATE public.accounts SET
    username    = COALESCE(_username, username),
    pronouns    = COALESCE(_pronouns, pronouns),
    dms_consent = COALESCE(_dms_consent, dms_consent),
    age         = COALESCE(_age, age),
    text_color  = COALESCE(_text_color, text_color)
  WHERE id = caller.id;
END $$;
