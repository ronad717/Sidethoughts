
DROP FUNCTION IF EXISTS public.list_my_friends(text);
DROP FUNCTION IF EXISTS public.create_anon_account(text, text);
DROP FUNCTION IF EXISTS public.create_anon_account(text, text, text);

-- send_friend_request: creator/mod age exempt
CREATE OR REPLACE FUNCTION public.send_friend_request(_caller_code text, _to_id uuid)
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE caller public.accounts; target public.accounts; req_id uuid;
BEGIN
  caller := public._caller(_caller_code);
  IF NOT (caller.is_creator OR caller.is_moderator) AND caller.age IS NULL THEN
    RAISE EXCEPTION 'age required';
  END IF;
  SELECT * INTO target FROM public.accounts WHERE id = _to_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'unknown user'; END IF;
  IF target.id = caller.id THEN RAISE EXCEPTION 'cannot friend yourself'; END IF;
  IF public.are_friends(caller.id, _to_id) THEN
    RAISE EXCEPTION 'already-friends: you are already friends with this user. You can message them now though the DMS section.';
  END IF;
  IF NOT (target.is_creator OR target.is_moderator OR caller.is_creator OR caller.is_moderator) THEN
    IF target.age IS NULL THEN
      RAISE EXCEPTION 'target-no-age: you can not friend this user because they do not have their age entered.';
    END IF;
    IF (caller.age >= 20 AND target.age < 18) OR (target.age >= 20 AND caller.age < 18) THEN
      RAISE EXCEPTION 'community-guideline: age gap not allowed';
    END IF;
  END IF;
  INSERT INTO public.friend_requests(from_id, to_id, status)
    VALUES (caller.id, _to_id, 'pending')
    ON CONFLICT (from_id, to_id) DO UPDATE SET status = 'pending', updated_at = now()
    RETURNING id INTO req_id;
  INSERT INTO public.notifications(account_id, content)
    VALUES (_to_id, caller.username || ' sent you a friend request.');
  RETURN req_id;
END $function$;

-- submit_ban_appeal
CREATE OR REPLACE FUNCTION public.submit_ban_appeal(_caller_code text, _ban_id uuid, _content text)
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE caller public.accounts; b public.bans; appeal_id uuid;
BEGIN
  caller := public._caller(_caller_code);
  IF _content IS NULL OR length(trim(_content)) = 0 THEN RAISE EXCEPTION 'appeal content required'; END IF;
  SELECT * INTO b FROM public.bans WHERE id = _ban_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'unknown ban'; END IF;
  IF b.account_id <> caller.id THEN RAISE EXCEPTION 'not your ban'; END IF;
  INSERT INTO public.ban_appeals(ban_id, account_id, username, content, status)
    VALUES (_ban_id, caller.id, caller.username, trim(_content), 'pending')
    RETURNING id INTO appeal_id;
  RETURN appeal_id;
END $function$;

-- IP columns
ALTER TABLE public.accounts ADD COLUMN IF NOT EXISTS ip text;
ALTER TABLE public.bans     ADD COLUMN IF NOT EXISTS ip text;
CREATE INDEX IF NOT EXISTS accounts_ip_idx ON public.accounts(ip);
CREATE INDEX IF NOT EXISTS bans_ip_idx ON public.bans(ip);

CREATE OR REPLACE FUNCTION public.accounts_protect_fields()
 RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public'
AS $function$
DECLARE privileged boolean := coalesce(current_setting('app.privileged', true), '') = 'on';
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NOT privileged THEN
      NEW.is_creator := false; NEW.is_moderator := false;
      NEW.ban_count := 0; NEW.strikes := 0;
    END IF;
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF NOT privileged THEN
      NEW.is_creator := OLD.is_creator;
      NEW.is_moderator := OLD.is_moderator;
      NEW.account_number := OLD.account_number;
      NEW.ban_count := OLD.ban_count;
      NEW.fingerprint := OLD.fingerprint;
      NEW.ip := OLD.ip;
      NEW.strikes := OLD.strikes;
    END IF;
    RETURN NEW;
  END IF;
  RETURN NEW;
END $function$;

-- 10-digit anon account
CREATE OR REPLACE FUNCTION public.create_anon_account(_username text, _fingerprint text DEFAULT NULL, _ip text DEFAULT NULL)
 RETURNS TABLE(id uuid, account_number text, username text, pronouns text, dms_consent boolean, is_creator boolean, is_moderator boolean, ban_count integer, age integer, created_at timestamp with time zone, fingerprint text, strikes integer, text_color text, age_edit_available boolean)
 LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE new_code text; new_id uuid; tries int := 0;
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
  PERFORM set_config('app.privileged', 'on', true);
  INSERT INTO public.accounts(account_number, username, dms_consent, fingerprint, ip)
    VALUES (new_code, _username, false, _fingerprint, _ip)
    RETURNING accounts.id INTO new_id;
  RETURN QUERY
    SELECT a.id, a.account_number, a.username, a.pronouns, a.dms_consent, a.is_creator, a.is_moderator, a.ban_count, a.age, a.created_at, a.fingerprint, a.strikes, a.text_color, a.age_edit_available
    FROM public.accounts a WHERE a.id = new_id;
END $function$;

CREATE OR REPLACE FUNCTION public.update_ip(_code text, _ip text)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE acc public.accounts;
BEGIN
  acc := public._caller(_code);
  IF _ip IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.bans b WHERE b.ip = _ip AND b.active = true AND b.lift_at > now()
  ) THEN RAISE EXCEPTION 'device is currently banned' USING ERRCODE = 'P0001'; END IF;
  PERFORM set_config('app.privileged', 'on', true);
  UPDATE public.accounts SET ip = _ip WHERE id = acc.id;
END $function$;

CREATE OR REPLACE FUNCTION public.check_ip_ban(_ip text)
 RETURNS TABLE(id uuid, reason text, banned_by text, lift_at timestamp with time zone, active boolean, created_at timestamp with time zone)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT b.id, b.reason, b.banned_by, b.lift_at, b.active, b.created_at
  FROM public.bans b
  WHERE b.ip = _ip AND b.active = true AND b.lift_at > now()
  ORDER BY b.lift_at DESC LIMIT 1;
$function$;

-- create_ban stamps target's IP too
CREATE OR REPLACE FUNCTION public.create_ban(_caller_code text, _target_id uuid, _reason text, _lift_at timestamp with time zone)
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE caller public.accounts; target public.accounts; ban_id uuid;
BEGIN
  caller := public._caller(_caller_code);
  IF NOT (caller.is_creator OR caller.is_moderator) THEN RAISE EXCEPTION 'unauthorized'; END IF;
  SELECT * INTO target FROM public.accounts WHERE id = _target_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'unknown target'; END IF;
  IF target.is_creator THEN RAISE EXCEPTION 'the creator cannot be banned'; END IF;
  IF target.is_moderator AND NOT caller.is_creator THEN
    RAISE EXCEPTION 'only the creator can ban a moderator';
  END IF;
  PERFORM set_config('app.privileged', 'on', true);
  INSERT INTO public.bans(account_id, reason, banned_by, lift_at, fingerprint, ip, active)
    VALUES (_target_id, _reason, caller.username, _lift_at, target.fingerprint, target.ip, true) RETURNING id INTO ban_id;
  UPDATE public.accounts SET ban_count = coalesce(ban_count, 0) + 1 WHERE id = _target_id;
  RETURN ban_id;
END $function$;

-- friends list with unread count per friend
CREATE OR REPLACE FUNCTION public.list_my_friends(_caller_code text)
 RETURNS TABLE(id uuid, username text, is_banned boolean, ban_lift_at timestamp with time zone, last_at timestamp with time zone, unread_count integer)
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE me uuid;
BEGIN
  me := (public._caller(_caller_code)).id;
  RETURN QUERY
  WITH friend_rows AS (
    SELECT CASE WHEN fr.from_id = me THEN fr.to_id ELSE fr.from_id END AS friend_id,
           GREATEST(fr.created_at, fr.updated_at) AS friend_at
    FROM public.friend_requests fr
    WHERE fr.status = 'accepted' AND (fr.from_id = me OR fr.to_id = me)
  ), latest_dm AS (
    SELECT CASE WHEN d.sender_id = me THEN d.recipient_id ELSE d.sender_id END AS friend_id,
           max(d.created_at) AS last_dm_at
    FROM public.dms d
    WHERE d.sender_id = me OR d.recipient_id = me
    GROUP BY 1
  ), unread AS (
    SELECT d.sender_id AS friend_id, count(*)::int AS n
    FROM public.dms d
    WHERE d.recipient_id = me AND d.read = false
    GROUP BY d.sender_id
  ), active_bans AS (
    SELECT b.account_id, max(b.lift_at) AS lift_at
    FROM public.bans b
    WHERE b.active = true AND b.lift_at > now()
    GROUP BY b.account_id
  )
  SELECT a.id, a.username, (ab.account_id IS NOT NULL), ab.lift_at,
         COALESCE(ld.last_dm_at, fr.friend_at), COALESCE(u.n, 0)
  FROM friend_rows fr
  JOIN public.accounts a ON a.id = fr.friend_id
  LEFT JOIN latest_dm ld ON ld.friend_id = fr.friend_id
  LEFT JOIN unread u ON u.friend_id = fr.friend_id
  LEFT JOIN active_bans ab ON ab.account_id = fr.friend_id
  ORDER BY COALESCE(ld.last_dm_at, fr.friend_at) DESC;
END $function$;

CREATE OR REPLACE FUNCTION public.get_settings_badges(_caller_code text, _mod_inbox_last_seen timestamp with time zone DEFAULT NULL)
 RETURNS TABLE(pending_friend_requests integer, open_reports integer, pending_appeals integer, mod_inbox_new integer)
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
  RETURN NEXT;
END $function$;
