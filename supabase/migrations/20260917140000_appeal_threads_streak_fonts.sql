-- 1) Ban appeals: keep every reply, not just the latest one. moderator_reply/replied_by/
--    replied_at were a single mutable slot that got overwritten by each new reply, so a
--    creator/mod could never see earlier replies once a newer one was sent. A proper thread
--    table keeps the full history; the old single-slot columns are left in place (still kept
--    up to date) purely so anything already reading them keeps working.
CREATE TABLE IF NOT EXISTS public.ban_appeal_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  appeal_id uuid NOT NULL REFERENCES public.ban_appeals(id) ON DELETE CASCADE,
  author text NOT NULL,
  is_creator boolean NOT NULL DEFAULT false,
  content text NOT NULL CHECK (length(content) <= 3000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ban_appeal_messages_appeal_idx ON public.ban_appeal_messages(appeal_id, created_at);
ALTER TABLE public.ban_appeal_messages ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ban_appeal_messages_no_direct_access ON public.ban_appeal_messages;
CREATE POLICY ban_appeal_messages_no_direct_access ON public.ban_appeal_messages FOR ALL USING (false) WITH CHECK (false);
GRANT ALL ON public.ban_appeal_messages TO service_role;
GRANT SELECT ON public.ban_appeal_messages TO anon, authenticated;

-- Backfill: turn any already-existing single reply into the first thread message so nothing
-- already sent looks like it's missing.
INSERT INTO public.ban_appeal_messages (appeal_id, author, is_creator, content, created_at)
SELECT id, COALESCE(replied_by, 'a moderator'), false, moderator_reply, COALESCE(replied_at, created_at)
FROM public.ban_appeals
WHERE moderator_reply IS NOT NULL
ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION public.reply_ban_appeal(
  _caller_code text, _appeal_id uuid, _reply text
)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE caller public.accounts; target uuid;
BEGIN
  caller := public._caller(_caller_code);
  IF NOT (caller.is_creator OR caller.is_moderator) THEN RAISE EXCEPTION 'unauthorized'; END IF;
  IF NULLIF(trim(_reply), '') IS NULL THEN RAISE EXCEPTION 'reply is required'; END IF;
  SELECT account_id INTO target FROM public.ban_appeals WHERE id = _appeal_id;
  IF target IS NULL THEN RAISE EXCEPTION 'appeal not found'; END IF;
  PERFORM set_config('app.privileged', 'on', true);
  INSERT INTO public.ban_appeal_messages(appeal_id, author, is_creator, content)
    VALUES (_appeal_id, caller.username, caller.is_creator, trim(_reply));
  UPDATE public.ban_appeals
    SET moderator_reply = trim(_reply), replied_by = caller.username, replied_at = now()
    WHERE id = _appeal_id;
  INSERT INTO public.notifications(account_id, content)
    VALUES (target, 'A moderator replied to your ban appeal. Open the ban screen to read the reply.');
END $$;
GRANT EXECUTE ON FUNCTION public.reply_ban_appeal(text, uuid, text) TO anon, authenticated;

-- list_ban_appeals now also reports who last handled it (reply or decision), and the full
-- reply thread as jsonb, so the creator/mod tooling can show every reply, not just the latest.
CREATE OR REPLACE FUNCTION public.list_ban_appeals(_caller_code text)
RETURNS TABLE(
  id uuid, username text, content text, status text, created_at timestamptz,
  ban_id uuid, moderator_reply text, replied_by text, replied_at timestamptz,
  messages jsonb
)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE caller public.accounts;
BEGIN
  caller := public._caller(_caller_code);
  IF NOT (caller.is_creator OR caller.is_moderator) THEN RAISE EXCEPTION 'Not authorized'; END IF;
  RETURN QUERY
    SELECT a.id, a.username, a.content, a.status, a.created_at, a.ban_id, a.moderator_reply,
           a.replied_by, a.replied_at,
           COALESCE((
             SELECT jsonb_agg(jsonb_build_object('author', m.author, 'is_creator', m.is_creator, 'content', m.content, 'created_at', m.created_at) ORDER BY m.created_at)
             FROM public.ban_appeal_messages m WHERE m.appeal_id = a.id
           ), '[]'::jsonb)
    FROM public.ban_appeals a
    ORDER BY a.created_at DESC LIMIT 50;
END $$;
GRANT EXECUTE ON FUNCTION public.list_ban_appeals(text) TO anon, authenticated;

-- list_my_ban_appeals: the banned user should also see every reply, not just the latest.
CREATE OR REPLACE FUNCTION public.list_my_ban_appeals(_caller_code text)
RETURNS TABLE(
  id uuid, ban_id uuid, content text, status text,
  moderator_reply text, replied_by text, replied_at timestamptz, created_at timestamptz,
  messages jsonb
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE me public.accounts;
BEGIN
  me := public._caller(_caller_code);
  RETURN QUERY
    SELECT ba.id, ba.ban_id, ba.content, ba.status, ba.moderator_reply,
           ba.replied_by, ba.replied_at, ba.created_at,
           COALESCE((
             SELECT jsonb_agg(jsonb_build_object('author', m.author, 'is_creator', m.is_creator, 'content', m.content, 'created_at', m.created_at) ORDER BY m.created_at)
             FROM public.ban_appeal_messages m WHERE m.appeal_id = ba.id
           ), '[]'::jsonb)
    FROM public.ban_appeals ba
    WHERE ba.account_id = me.id
    ORDER BY ba.created_at DESC;
END $$;
GRANT EXECUTE ON FUNCTION public.list_my_ban_appeals(text) TO anon, authenticated;

-- 2) Streak flair tiers: the client already offered 💎 (60 days) and 🏆 (100 days), but the
--    server's set_account_flair only recognized the first four — so equipping either of those
--    two always failed with "unknown flair". Also adding two longer-haul badges as requested.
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
    WHEN '💎' THEN 60
    WHEN '🏆' THEN 100
    WHEN '🌌' THEN 150
    WHEN '🐉' THEN 365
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

-- 3) Username colors: slow the unlock cadence from every 3 days to every 5, and add ten more
--    colors for normal users to work toward (creator is unaffected — the color wheel below
--    gives them any hex color immediately).
-- 4) Fonts: a brand new streak-gated unlock, one font every 12 days for everyone except the
--    creator (who can always use any font). Deliberately slower than colors, per request.
ALTER TABLE public.accounts ADD COLUMN IF NOT EXISTS font_family text;

CREATE OR REPLACE FUNCTION public.update_profile(_caller_code text, _username text, _pronouns text, _dms_consent boolean, _age integer, _text_color text)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE caller public.accounts; longest int; required int;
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
  IF _age IS NOT NULL AND caller.age IS NOT NULL AND _age <> caller.age THEN
    RAISE EXCEPTION 'age cannot be changed once set';
  END IF;

  -- The creator can also submit any arbitrary hex value here (their color wheel) — only
  -- non-creator accounts are checked against the preset, streak-gated palette below.
  IF _text_color IS NOT NULL AND _text_color <> '' AND NOT caller.is_creator THEN
    required := CASE lower(_text_color)
      WHEN '#ff5fa2' THEN 5    -- pink
      WHEN '#ffe066' THEN 10   -- yellow
      WHEN '#40e0d0' THEN 15   -- turquoise
      WHEN '#ffffff' THEN 20   -- white
      WHEN '#60a5fa' THEN 25   -- blue
      WHEN '#4c6ef5' THEN 30   -- navy blue
      WHEN '#ef4444' THEN 35   -- red
      WHEN '#e11d48' THEN 40   -- cherry red
      WHEN '#ffb3c6' THEN 45   -- light pink
      WHEN '#ffd1dc' THEN 50   -- baby pink
      WHEN '#a2d2ff' THEN 55   -- baby blue
      WHEN '#22c55e' THEN 60   -- green
      WHEN '#86efac' THEN 65   -- light green
      WHEN '#22d3ee' THEN 70   -- cyan
      WHEN '#ffb997' THEN 75   -- peach
      WHEN '#fb923c' THEN 80   -- orange
      WHEN '#a855f7' THEN 85   -- purple
      WHEN '#d8b4fe' THEN 90   -- light purple
      WHEN '#cbd5e1' THEN 95   -- grey
      WHEN '#facc15' THEN 100  -- gold
      WHEN '#fb7185' THEN 105  -- rose
      WHEN '#2dd4bf' THEN 110  -- teal
      WHEN '#818cf8' THEN 115  -- indigo
      WHEN '#f472b6' THEN 120  -- bubblegum
      WHEN '#a3e635' THEN 125  -- lime
      WHEN '#fbbf24' THEN 130  -- amber
      WHEN '#38bdf8' THEN 135  -- sky
      WHEN '#c084fc' THEN 140  -- lavender
      WHEN '#f87171' THEN 145  -- coral
      ELSE NULL
    END;
    IF required IS NULL THEN
      RAISE EXCEPTION 'unknown or unlisted color';
    END IF;
    SELECT longest_streak INTO longest FROM public.login_streaks WHERE account_id = caller.id;
    IF COALESCE(longest, 0) < required THEN
      RAISE EXCEPTION 'that color is not unlocked yet';
    END IF;
  END IF;

  PERFORM set_config('app.privileged', 'on', true);
  UPDATE public.accounts SET
    username    = COALESCE(_username, username),
    pronouns    = COALESCE(_pronouns, pronouns),
    dms_consent = COALESCE(_dms_consent, dms_consent),
    age         = COALESCE(_age, age),
    text_color  = COALESCE(_text_color, text_color)
  WHERE id = caller.id;
END $function$;
-- Every prior version of this function across the project's history was missing this grant too
-- (it works anyway, since Postgres grants EXECUTE to PUBLIC by default unless revoked, and
-- nothing revokes it here) — added anyway to match this file's own more defensive pattern and
-- remove any doubt.
GRANT EXECUTE ON FUNCTION public.update_profile(text, text, text, boolean, integer, text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.set_account_font(_caller_code text, _font text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE caller public.accounts; longest int; required int;
BEGIN
  caller := public._caller(_caller_code);
  IF _font IS NULL OR _font = '' THEN
    PERFORM set_config('app.privileged', 'on', true);
    UPDATE public.accounts SET font_family = NULL WHERE id = caller.id;
    RETURN;
  END IF;
  IF NOT caller.is_creator THEN
    required := CASE _font
      WHEN 'Inter' THEN 0
      WHEN 'Poppins' THEN 12
      WHEN 'Comic Neue' THEN 24
      WHEN 'Caveat' THEN 36
      WHEN 'Press Start 2P' THEN 48
      WHEN 'Playfair Display' THEN 60
      WHEN 'Pacifico' THEN 72
      ELSE NULL
    END;
    IF required IS NULL THEN RAISE EXCEPTION 'unknown or unlisted font'; END IF;
    SELECT longest_streak INTO longest FROM public.login_streaks WHERE account_id = caller.id;
    IF COALESCE(longest, 0) < required THEN RAISE EXCEPTION 'that font is not unlocked yet'; END IF;
  END IF;
  PERFORM set_config('app.privileged', 'on', true);
  UPDATE public.accounts SET font_family = _font WHERE id = caller.id;
END $$;
GRANT EXECUTE ON FUNCTION public.set_account_font(text, text) TO anon, authenticated;

-- Messages also carry the sender's chosen font, the same way they already carry text_color,
-- so a chat bubble renders in the font the sender picked.
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS font_family text;
ALTER TABLE public.mod_messages ADD COLUMN IF NOT EXISTS font_family text;

CREATE OR REPLACE FUNCTION public.send_mod_message(_caller_code text, _content text, _gif_url text, _reply_to_id uuid, _reply_username text, _reply_snippet text)
 RETURNS TABLE(id uuid, room text, account_id uuid, username text, content text, gif_url text, is_creator boolean, is_moderator boolean, reactions jsonb, created_at timestamp with time zone, reply_to_id uuid, reply_snippet text, reply_username text, text_color text, hidden_by_ban boolean, pronouns text, font_family text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE caller public.accounts; new_id uuid;
BEGIN
  caller := public._caller(_caller_code);
  IF NOT (caller.is_creator OR caller.is_moderator) THEN RAISE EXCEPTION 'unauthorized'; END IF;
  INSERT INTO public.mod_messages (
    account_id, username, content, gif_url, is_creator, is_moderator,
    reactions, reply_to_id, reply_username, reply_snippet, text_color, pronouns, font_family
  ) VALUES (
    caller.id, caller.username, _content, _gif_url, caller.is_creator, caller.is_moderator,
    '{}'::jsonb, _reply_to_id, _reply_username, _reply_snippet, caller.text_color, caller.pronouns, caller.font_family
  ) RETURNING mod_messages.id INTO new_id;
  RETURN QUERY SELECT m.id, 'mod'::text, m.account_id, m.username, m.content, m.gif_url, m.is_creator, m.is_moderator, m.reactions, m.created_at, m.reply_to_id, m.reply_snippet, m.reply_username, m.text_color, m.hidden_by_ban, m.pronouns, m.font_family
    FROM public.mod_messages m WHERE m.id = new_id;
END $function$;
GRANT EXECUTE ON FUNCTION public.send_mod_message(text, text, text, uuid, text, text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_account_by_code(_code text)
RETURNS TABLE(id uuid, username text, pronouns text, dms_consent boolean, is_creator boolean, is_moderator boolean, ban_count integer, age integer, created_at timestamp with time zone, fingerprint text, strikes integer, text_color text, age_edit_available boolean, flair text, bio text, is_anonymous boolean, date_of_birth date, font_family text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  RETURN QUERY
  SELECT a.id, a.username, a.pronouns, a.dms_consent, a.is_creator, a.is_moderator, a.ban_count,
    CASE WHEN a.date_of_birth IS NOT NULL THEN date_part('year', age(current_date, a.date_of_birth))::int ELSE a.age END,
    a.created_at, a.fingerprint, a.strikes, a.text_color, a.age_edit_available, a.flair, a.bio, a.is_anonymous, a.date_of_birth, a.font_family
  FROM public.accounts a WHERE a.account_number = _code;
END $$;
GRANT EXECUTE ON FUNCTION public.get_account_by_code(text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.create_anon_account(_username text, _fingerprint text DEFAULT NULL, _ip text DEFAULT NULL)
 RETURNS TABLE(id uuid, account_number text, username text, pronouns text, dms_consent boolean, is_creator boolean, is_moderator boolean, ban_count integer, age integer, created_at timestamp with time zone, fingerprint text, strikes integer, text_color text, age_edit_available boolean, font_family text)
 LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE new_code text; new_id uuid; tries int := 0; uname text := _username; uname_tries int := 0;
BEGIN
  IF _fingerprint IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.bans b WHERE b.fingerprint = _fingerprint AND b.active = true AND b.lift_at > now()
  ) THEN RAISE EXCEPTION 'device is currently banned' USING ERRCODE = 'P0001'; END IF;
  IF _ip IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.bans b WHERE b.ip = _ip AND b.active = true AND b.lift_at > now()
  ) THEN RAISE EXCEPTION 'device is currently banned' USING ERRCODE = 'P0001'; END IF;
  LOOP
    new_code := lpad(floor(random() * 9000000000 + 1000000000)::bigint::text, 10, '0');
    EXIT WHEN NOT EXISTS(SELECT 1 FROM public.accounts WHERE account_number = new_code);
    tries := tries + 1;
    IF tries > 12 THEN RAISE EXCEPTION 'could not generate unique code'; END IF;
  END LOOP;
  WHILE EXISTS (SELECT 1 FROM public.accounts a WHERE a.username = uname) LOOP
    uname := _username || '-' || floor(random() * 9000 + 1000)::int;
    uname_tries := uname_tries + 1;
    IF uname_tries > 25 THEN RAISE EXCEPTION 'could not generate unique username'; END IF;
  END LOOP;
  PERFORM set_config('app.privileged', 'on', true);
  INSERT INTO public.accounts(account_number, username, dms_consent, fingerprint, ip)
    VALUES (new_code, uname, false, _fingerprint, _ip)
    RETURNING accounts.id INTO new_id;
  RETURN QUERY
    SELECT a.id, a.account_number, a.username, a.pronouns, a.dms_consent, a.is_creator, a.is_moderator, a.ban_count, a.age, a.created_at, a.fingerprint, a.strikes, a.text_color, a.age_edit_available, a.font_family
    FROM public.accounts a WHERE a.id = new_id;
END $function$;
GRANT EXECUTE ON FUNCTION public.create_anon_account(text, text, text) TO anon, authenticated;
