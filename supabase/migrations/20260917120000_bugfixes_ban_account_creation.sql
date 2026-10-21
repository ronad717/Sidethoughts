-- Bug fixes:
-- 1) The age gate calls self_ban with reason 'age under 13', but self_ban's CHECK only ever
--    allowed 'slur detected' / 'age under 15' — so every "No, I'm younger than 13" click raised
--    'invalid self-ban reason' and the client showed "couldn't save your response to the server".
-- 2) create_anon_account / create_account generate a random animal-username but never checked it
--    against the UNIQUE constraint on accounts.username before inserting. A collision (increasingly
--    likely as the user base grows) raised a unique_violation that the client didn't retry —
--    this is what caused "does not allow me to create a new account" AND the site getting stuck on
--    the anonymous-account bootstrap (account stays null forever, header shows "loading..." forever
--    even though the loading flag itself clears). Both functions now retry with a numeric suffix
--    until they find a free username, mirroring the retry loop already used for account_number.
-- 3) create_account (used by the "Create a new account" button) never accepted or checked an IP,
--    unlike create_anon_account — so a device banned only by IP (fingerprint not yet recorded, e.g.
--    a browser that randomizes canvas fingerprinting) could explicitly create a fresh account and
--    walk straight past the ban. It now takes an optional _ip and checks it the same way.

CREATE OR REPLACE FUNCTION public.self_ban(_caller_code text, _reason text, _lift_at timestamptz)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE caller public.accounts; ban_id uuid;
BEGIN
  caller := public._caller(_caller_code);
  IF caller.is_creator THEN RETURN NULL; END IF;
  IF _reason NOT IN ('slur detected', 'age under 13', 'age under 15') THEN RAISE EXCEPTION 'invalid self-ban reason'; END IF;
  PERFORM set_config('app.privileged', 'on', true);
  INSERT INTO public.bans(account_id, reason, banned_by, lift_at, fingerprint, ip, active)
    VALUES (caller.id, _reason, 'system', _lift_at, caller.fingerprint, caller.ip, true) RETURNING id INTO ban_id;
  UPDATE public.accounts SET ban_count = coalesce(ban_count, 0) + 1 WHERE id = caller.id;
  RETURN ban_id;
END $$;
GRANT EXECUTE ON FUNCTION public.self_ban(text, text, timestamptz) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.create_anon_account(_username text, _fingerprint text DEFAULT NULL, _ip text DEFAULT NULL)
 RETURNS TABLE(id uuid, account_number text, username text, pronouns text, dms_consent boolean, is_creator boolean, is_moderator boolean, ban_count integer, age integer, created_at timestamp with time zone, fingerprint text, strikes integer, text_color text, age_edit_available boolean)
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
    SELECT a.id, a.account_number, a.username, a.pronouns, a.dms_consent, a.is_creator, a.is_moderator, a.ban_count, a.age, a.created_at, a.fingerprint, a.strikes, a.text_color, a.age_edit_available
    FROM public.accounts a WHERE a.id = new_id;
END $function$;
GRANT EXECUTE ON FUNCTION public.create_anon_account(text, text, text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.create_account(_code text, _username text, _fingerprint text DEFAULT NULL::text, _ip text DEFAULT NULL::text)
 RETURNS TABLE(id uuid, account_number text, username text, pronouns text, dms_consent boolean, is_creator boolean, is_moderator boolean, ban_count integer, age integer, created_at timestamp with time zone, fingerprint text, strikes integer, text_color text, age_edit_available boolean)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE new_id uuid; uname text := _username; uname_tries int := 0;
BEGIN
  IF _fingerprint IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.bans b WHERE b.fingerprint = _fingerprint AND b.active = true AND b.lift_at > now()
  ) THEN
    RAISE EXCEPTION 'device is currently banned' USING ERRCODE = 'P0001';
  END IF;
  IF _ip IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.bans b WHERE b.ip = _ip AND b.active = true AND b.lift_at > now()
  ) THEN
    RAISE EXCEPTION 'device is currently banned' USING ERRCODE = 'P0001';
  END IF;
  IF EXISTS (SELECT 1 FROM public.accounts WHERE account_number = _code) THEN
    RAISE EXCEPTION 'account code already exists';
  END IF;
  WHILE EXISTS (SELECT 1 FROM public.accounts a WHERE a.username = uname) LOOP
    uname := _username || '-' || floor(random() * 9000 + 1000)::int;
    uname_tries := uname_tries + 1;
    IF uname_tries > 25 THEN RAISE EXCEPTION 'could not generate unique username'; END IF;
  END LOOP;
  PERFORM set_config('app.privileged', 'on', true);
  INSERT INTO public.accounts(account_number, username, dms_consent, fingerprint, ip)
    VALUES (_code, uname, false, _fingerprint, _ip)
    RETURNING accounts.id INTO new_id;
  RETURN QUERY
    SELECT a.id, a.account_number, a.username, a.pronouns, a.dms_consent, a.is_creator, a.is_moderator, a.ban_count, a.age, a.created_at, a.fingerprint, a.strikes, a.text_color, a.age_edit_available
    FROM public.accounts a WHERE a.id = new_id;
END $function$;
GRANT EXECUTE ON FUNCTION public.create_account(text, text, text, text) TO anon, authenticated;

-- get_settings_badges: add a feedback_new count (mirroring the existing mod_inbox_new
-- last-seen pattern) so the "Feedback inbox" row can show a +N badge instead of never showing
-- one at all — feedback still played an alert sound with nothing counting it anywhere visible.
CREATE OR REPLACE FUNCTION public.get_settings_badges(
  _caller_code text,
  _mod_inbox_last_seen timestamp with time zone DEFAULT NULL,
  _feedback_last_seen timestamp with time zone DEFAULT NULL
)
 RETURNS TABLE(pending_friend_requests integer, open_reports integer, pending_appeals integer, mod_inbox_new integer, feedback_new integer)
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE caller public.accounts;
BEGIN
  caller := public._caller(_caller_code);
  pending_friend_requests := (SELECT count(*)::int FROM public.friend_requests WHERE to_id = caller.id AND status = 'pending');
  IF caller.is_creator OR caller.is_moderator THEN
    open_reports := (SELECT count(*)::int FROM public.reports WHERE status = 'open');
    pending_appeals := (SELECT count(*)::int FROM public.ban_appeals WHERE status = 'pending');
    mod_inbox_new := (SELECT count(*)::int FROM public.mod_team_messages
                       WHERE _mod_inbox_last_seen IS NULL OR created_at > _mod_inbox_last_seen);
  ELSE
    open_reports := 0; pending_appeals := 0; mod_inbox_new := 0;
  END IF;
  IF caller.is_creator THEN
    feedback_new := (SELECT count(*)::int FROM public.feedback
                      WHERE _feedback_last_seen IS NULL OR created_at > _feedback_last_seen);
  ELSE
    feedback_new := 0;
  END IF;
  RETURN NEXT;
END $function$;
GRANT EXECUTE ON FUNCTION public.get_settings_badges(text, timestamp with time zone, timestamp with time zone) TO anon, authenticated;

-- Presence: shrink the "how recent counts as online" window from 45s to 20s so the room-member
-- counts and any per-game activity counts drop stale members faster. Client heartbeats were
-- also sped up (8s) to comfortably stay inside this new window.
CREATE OR REPLACE FUNCTION public.get_room_counts()
RETURNS TABLE(room text, count integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.room, count(*)::int
  FROM public.presence p
  WHERE p.last_seen >= now() - interval '20 seconds'
    AND (p.room IN ('vent', 'chat') OR p.room IN (SELECT slug FROM public.custom_rooms WHERE visible = true))
  GROUP BY p.room;
$$;
GRANT EXECUTE ON FUNCTION public.get_room_counts() TO anon, authenticated;
