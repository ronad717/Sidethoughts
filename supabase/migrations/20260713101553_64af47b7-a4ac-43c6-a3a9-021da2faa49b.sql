ALTER TABLE public.accounts
  ADD COLUMN IF NOT EXISTS age_edit_available boolean NOT NULL DEFAULT false;

ALTER TABLE public.site_settings
  ADD COLUMN IF NOT EXISTS creator_notes text NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS public.mod_messages (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  account_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  username text NOT NULL,
  content text,
  gif_url text,
  is_creator boolean NOT NULL DEFAULT false,
  is_moderator boolean NOT NULL DEFAULT false,
  reactions jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  reply_to_id uuid,
  reply_snippet text,
  reply_username text,
  text_color text,
  hidden_by_ban boolean NOT NULL DEFAULT false,
  pronouns text,
  CONSTRAINT mod_messages_content_len CHECK ((content IS NULL) OR (length(content) <= 3000))
);
GRANT ALL ON public.mod_messages TO service_role;
ALTER TABLE public.mod_messages ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS mod_messages_no_direct_access ON public.mod_messages;
CREATE POLICY mod_messages_no_direct_access ON public.mod_messages FOR ALL TO public USING (false) WITH CHECK (false);

CREATE TABLE IF NOT EXISTS public.mod_team_messages (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  account_id uuid REFERENCES public.accounts(id) ON DELETE SET NULL,
  username text,
  content text NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);
GRANT ALL ON public.mod_team_messages TO service_role;
ALTER TABLE public.mod_team_messages ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS mod_team_messages_no_direct_access ON public.mod_team_messages;
CREATE POLICY mod_team_messages_no_direct_access ON public.mod_team_messages FOR ALL TO public USING (false) WITH CHECK (false);

CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  account_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  content text NOT NULL,
  read boolean NOT NULL DEFAULT false,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);
GRANT ALL ON public.notifications TO service_role;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS notifications_no_direct_access ON public.notifications;
CREATE POLICY notifications_no_direct_access ON public.notifications FOR ALL TO public USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS blk_sel ON public.blocks;
CREATE POLICY blk_sel ON public.blocks FOR SELECT TO public USING (false);

DROP FUNCTION IF EXISTS public.get_account_by_code(text);
DROP FUNCTION IF EXISTS public.create_anon_account(text, text);
DROP FUNCTION IF EXISTS public.create_account(text, text, text);
DROP FUNCTION IF EXISTS public.search_users(text, text);
DROP FUNCTION IF EXISTS public.list_mod_messages(text);
DROP FUNCTION IF EXISTS public.send_mod_message(text, text, text, uuid, text, text);

CREATE OR REPLACE FUNCTION public.get_account_by_code(_code text)
 RETURNS TABLE(id uuid, username text, pronouns text, dms_consent boolean, is_creator boolean, is_moderator boolean, ban_count integer, age integer, created_at timestamp with time zone, fingerprint text, strikes integer, text_color text, age_edit_available boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  RETURN QUERY
  SELECT a.id, a.username, a.pronouns, a.dms_consent, a.is_creator, a.is_moderator, a.ban_count, a.age, a.created_at, a.fingerprint, a.strikes, a.text_color, a.age_edit_available
  FROM public.accounts a WHERE a.account_number = _code;
END $function$;

CREATE OR REPLACE FUNCTION public.create_anon_account(_username text, _fingerprint text DEFAULT NULL::text)
 RETURNS TABLE(id uuid, account_number text, username text, pronouns text, dms_consent boolean, is_creator boolean, is_moderator boolean, ban_count integer, age integer, created_at timestamp with time zone, fingerprint text, strikes integer, text_color text, age_edit_available boolean)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE new_code text; new_id uuid;
BEGIN
  IF _fingerprint IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.bans b WHERE b.fingerprint = _fingerprint AND b.active = true AND b.lift_at > now()
  ) THEN
    RAISE EXCEPTION 'device is currently banned' USING ERRCODE = 'P0001';
  END IF;
  new_code := 'anon-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 12);
  PERFORM set_config('app.privileged', 'on', true);
  INSERT INTO public.accounts(account_number, username, dms_consent, fingerprint)
    VALUES (new_code, _username, false, _fingerprint)
    RETURNING accounts.id INTO new_id;
  RETURN QUERY
    SELECT a.id, a.account_number, a.username, a.pronouns, a.dms_consent, a.is_creator, a.is_moderator, a.ban_count, a.age, a.created_at, a.fingerprint, a.strikes, a.text_color, a.age_edit_available
    FROM public.accounts a WHERE a.id = new_id;
END $function$;

CREATE OR REPLACE FUNCTION public.create_account(_code text, _username text, _fingerprint text DEFAULT NULL::text)
 RETURNS TABLE(id uuid, account_number text, username text, pronouns text, dms_consent boolean, is_creator boolean, is_moderator boolean, ban_count integer, age integer, created_at timestamp with time zone, fingerprint text, strikes integer, text_color text, age_edit_available boolean)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE new_id uuid;
BEGIN
  IF _fingerprint IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.bans b WHERE b.fingerprint = _fingerprint AND b.active = true AND b.lift_at > now()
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
    SELECT a.id, a.account_number, a.username, a.pronouns, a.dms_consent, a.is_creator, a.is_moderator, a.ban_count, a.age, a.created_at, a.fingerprint, a.strikes, a.text_color, a.age_edit_available
    FROM public.accounts a WHERE a.id = new_id;
END $function$;

CREATE OR REPLACE FUNCTION public.set_age_from_birthdate(_caller_code text, _birth_year integer, _birth_month integer, _birth_day integer)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  caller public.accounts;
  dob date;
  age_years integer;
  lift timestamp with time zone;
BEGIN
  caller := public._caller(_caller_code);
  IF _birth_year IS NULL OR _birth_month IS NULL OR _birth_day IS NULL THEN RAISE EXCEPTION 'date of birth required'; END IF;
  IF _birth_year < 1900 OR _birth_year > EXTRACT(YEAR FROM now())::integer THEN RAISE EXCEPTION 'invalid date of birth'; END IF;
  BEGIN
    dob := make_date(_birth_year, _birth_month, _birth_day);
  EXCEPTION WHEN others THEN
    RAISE EXCEPTION 'invalid date of birth';
  END;
  IF dob > current_date THEN RAISE EXCEPTION 'invalid date of birth'; END IF;
  age_years := date_part('year', age(current_date, dob))::integer;
  IF age_years > 120 THEN RAISE EXCEPTION 'invalid date of birth'; END IF;

  IF age_years < 15 AND NOT caller.is_creator THEN
    lift := now() + interval '10 years';
    PERFORM set_config('app.privileged', 'on', true);
    INSERT INTO public.bans(account_id, reason, banned_by, lift_at, fingerprint, active)
      VALUES (caller.id, 'age under 15', 'system', lift, caller.fingerprint, true);
    UPDATE public.accounts SET ban_count = coalesce(ban_count, 0) + 1 WHERE id = caller.id;
    RETURN age_years;
  END IF;

  IF caller.age IS NOT NULL AND caller.age <> age_years AND NOT caller.age_edit_available THEN
    RAISE EXCEPTION 'age cannot be changed once set';
  END IF;

  PERFORM set_config('app.privileged', 'on', true);
  UPDATE public.accounts
    SET age = age_years,
        age_edit_available = CASE WHEN caller.age IS NOT NULL AND caller.age <> age_years THEN false ELSE age_edit_available END
    WHERE id = caller.id;
  RETURN age_years;
END $function$;

CREATE OR REPLACE FUNCTION public.grant_age_edit(_caller_code text, _target_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE caller public.accounts;
BEGIN
  caller := public._caller(_caller_code);
  IF NOT caller.is_creator THEN RAISE EXCEPTION 'only creator'; END IF;
  PERFORM set_config('app.privileged', 'on', true);
  UPDATE public.accounts SET age_edit_available = true WHERE id = _target_id AND is_creator = false;
END $function$;

CREATE OR REPLACE FUNCTION public.send_friend_request(_caller_code text, _to_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE caller public.accounts; target public.accounts; req_id uuid;
BEGIN
  caller := public._caller(_caller_code);
  IF caller.age IS NULL THEN RAISE EXCEPTION 'age required'; END IF;
  SELECT * INTO target FROM public.accounts WHERE id = _to_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'unknown user'; END IF;
  IF target.id = caller.id THEN RAISE EXCEPTION 'cannot friend yourself'; END IF;
  IF public.are_friends(caller.id, _to_id) THEN
    RAISE EXCEPTION 'already-friends: you are already friends with this user. You can message them now though the DMS section.';
  END IF;

  IF NOT (target.is_creator OR target.is_moderator) THEN
    IF target.age IS NULL THEN
      RAISE EXCEPTION 'target-no-age: you can not friend this user because they do not have their age entered.';
    END IF;
    IF (caller.age >= 20 AND target.age < 18) OR (target.age >= 20 AND caller.age < 18) THEN
      RAISE EXCEPTION 'community-guideline: age gap not allowed';
    END IF;
  END IF;

  INSERT INTO public.friend_requests(from_id, to_id, status)
    VALUES (caller.id, _to_id, 'pending')
    ON CONFLICT (from_id, to_id) DO UPDATE
      SET status = 'pending', updated_at = now()
    RETURNING id INTO req_id;
  RETURN req_id;
END $function$;

CREATE OR REPLACE FUNCTION public.respond_friend_request(_caller_code text, _request_id uuid, _accept boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE caller public.accounts; req public.friend_requests; requester public.accounts;
BEGIN
  caller := public._caller(_caller_code);
  SELECT * INTO req FROM public.friend_requests WHERE id = _request_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'unknown request'; END IF;
  IF req.to_id <> caller.id THEN RAISE EXCEPTION 'not your request'; END IF;
  SELECT * INTO requester FROM public.accounts WHERE id = req.from_id;
  UPDATE public.friend_requests
    SET status = CASE WHEN _accept THEN 'accepted' ELSE 'denied' END,
        updated_at = now()
    WHERE id = _request_id;
  IF _accept THEN
    INSERT INTO public.notifications(account_id, content) VALUES
      (caller.id, 'You and ' || requester.username || ' can now message each other through the DMs section.'),
      (requester.id, caller.username || ' accepted your friend request. You can now message each other through the DMs section.');
  END IF;
END $function$;

CREATE OR REPLACE FUNCTION public.list_my_friends(_caller_code text)
 RETURNS TABLE(id uuid, username text, is_banned boolean, ban_lift_at timestamp with time zone, last_at timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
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
  ), active_bans AS (
    SELECT b.account_id, max(b.lift_at) AS lift_at
    FROM public.bans b
    WHERE b.active = true AND b.lift_at > now()
    GROUP BY b.account_id
  )
  SELECT a.id, a.username, (ab.account_id IS NOT NULL), ab.lift_at,
         COALESCE(ld.last_dm_at, fr.friend_at) AS last_at
  FROM friend_rows fr
  JOIN public.accounts a ON a.id = fr.friend_id
  LEFT JOIN latest_dm ld ON ld.friend_id = fr.friend_id
  LEFT JOIN active_bans ab ON ab.account_id = fr.friend_id
  ORDER BY COALESCE(ld.last_dm_at, fr.friend_at) DESC;
END $function$;

CREATE OR REPLACE FUNCTION public.list_my_notifications(_caller_code text)
 RETURNS TABLE(id uuid, content text, created_at timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE me uuid;
BEGIN
  me := (public._caller(_caller_code)).id;
  RETURN QUERY SELECT n.id, n.content, n.created_at
    FROM public.notifications n
    WHERE n.account_id = me AND n.read = false
    ORDER BY n.created_at ASC LIMIT 10;
END $function$;

CREATE OR REPLACE FUNCTION public.mark_notifications_read(_caller_code text, _ids uuid[])
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE me uuid;
BEGIN
  me := (public._caller(_caller_code)).id;
  UPDATE public.notifications SET read = true WHERE account_id = me AND id = ANY(_ids);
END $function$;

CREATE OR REPLACE FUNCTION public.list_mod_messages(_caller_code text)
 RETURNS TABLE(id uuid, room text, account_id uuid, username text, content text, gif_url text, is_creator boolean, is_moderator boolean, reactions jsonb, created_at timestamp with time zone, reply_to_id uuid, reply_snippet text, reply_username text, text_color text, hidden_by_ban boolean, pronouns text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE caller public.accounts;
BEGIN
  caller := public._caller(_caller_code);
  IF NOT (caller.is_creator OR caller.is_moderator) THEN RAISE EXCEPTION 'unauthorized'; END IF;
  RETURN QUERY SELECT m.id, 'mod'::text, m.account_id, m.username, m.content, m.gif_url, m.is_creator, m.is_moderator, m.reactions, m.created_at, m.reply_to_id, m.reply_snippet, m.reply_username, m.text_color, m.hidden_by_ban, m.pronouns
    FROM public.mod_messages m
    ORDER BY m.created_at DESC LIMIT 35;
END $function$;

CREATE OR REPLACE FUNCTION public.send_mod_message(_caller_code text, _content text, _gif_url text, _reply_to_id uuid, _reply_username text, _reply_snippet text)
 RETURNS TABLE(id uuid, room text, account_id uuid, username text, content text, gif_url text, is_creator boolean, is_moderator boolean, reactions jsonb, created_at timestamp with time zone, reply_to_id uuid, reply_snippet text, reply_username text, text_color text, hidden_by_ban boolean, pronouns text)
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
    reactions, reply_to_id, reply_username, reply_snippet, text_color, pronouns
  ) VALUES (
    caller.id, caller.username, _content, _gif_url, caller.is_creator, caller.is_moderator,
    '{}'::jsonb, _reply_to_id, _reply_username, _reply_snippet, caller.text_color, caller.pronouns
  ) RETURNING mod_messages.id INTO new_id;
  RETURN QUERY SELECT m.id, 'mod'::text, m.account_id, m.username, m.content, m.gif_url, m.is_creator, m.is_moderator, m.reactions, m.created_at, m.reply_to_id, m.reply_snippet, m.reply_username, m.text_color, m.hidden_by_ban, m.pronouns
    FROM public.mod_messages m WHERE m.id = new_id;
END $function$;

CREATE OR REPLACE FUNCTION public.toggle_reaction(_caller_code text, _message_id uuid, _emoji text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  caller public.accounts;
  cur jsonb;
  new_map jsonb := '{}'::jsonb;
  k text;
  arr jsonb;
  filtered jsonb;
  had_same boolean := false;
  target_arr jsonb;
  is_mod_message boolean := false;
BEGIN
  caller := public._caller(_caller_code);
  SELECT COALESCE(reactions, '{}'::jsonb) INTO cur FROM public.messages WHERE id = _message_id;
  IF cur IS NULL THEN
    SELECT COALESCE(reactions, '{}'::jsonb) INTO cur FROM public.mod_messages WHERE id = _message_id;
    IF cur IS NULL THEN RETURN; END IF;
    is_mod_message := true;
    IF NOT (caller.is_creator OR caller.is_moderator) THEN RAISE EXCEPTION 'unauthorized'; END IF;
  END IF;

  FOR k IN SELECT jsonb_object_keys(cur) LOOP
    arr := cur -> k;
    SELECT COALESCE(jsonb_agg(v), '[]'::jsonb) INTO filtered
      FROM jsonb_array_elements_text(arr) v WHERE v <> caller.id::text;
    IF (arr - caller.id::text) IS DISTINCT FROM arr THEN
      IF k = _emoji THEN had_same := true; END IF;
    END IF;
    IF jsonb_array_length(filtered) > 0 THEN
      new_map := new_map || jsonb_build_object(k, filtered);
    END IF;
  END LOOP;

  IF _emoji IS NOT NULL AND _emoji <> '' AND NOT had_same THEN
    target_arr := COALESCE(new_map -> _emoji, '[]'::jsonb) || to_jsonb(caller.id::text);
    new_map := new_map || jsonb_build_object(_emoji, target_arr);
  END IF;

  PERFORM set_config('app.privileged', 'on', true);
  IF is_mod_message THEN
    UPDATE public.mod_messages SET reactions = new_map WHERE id = _message_id;
  ELSE
    UPDATE public.messages SET reactions = new_map WHERE id = _message_id;
  END IF;
END $function$;

CREATE OR REPLACE FUNCTION public.delete_message(_caller_code text, _message_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE caller public.accounts;
BEGIN
  caller := public._caller(_caller_code);
  IF NOT caller.is_creator THEN RAISE EXCEPTION 'only creator can delete messages'; END IF;
  PERFORM set_config('app.privileged', 'on', true);
  DELETE FROM public.messages WHERE id = _message_id;
  DELETE FROM public.mod_messages WHERE id = _message_id;
END $function$;

CREATE OR REPLACE FUNCTION public.send_mod_team_message(_caller_code text, _content text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE caller public.accounts; msg_id uuid;
BEGIN
  caller := public._caller(_caller_code);
  IF _content IS NULL OR length(trim(_content)) = 0 THEN RAISE EXCEPTION 'message required'; END IF;
  IF length(_content) > 3000 THEN RAISE EXCEPTION 'message too long'; END IF;
  INSERT INTO public.mod_team_messages(account_id, username, content)
    VALUES (caller.id, caller.username, trim(_content)) RETURNING id INTO msg_id;
  RETURN msg_id;
END $function$;

CREATE OR REPLACE FUNCTION public.list_mod_team_messages(_caller_code text)
 RETURNS TABLE(id uuid, username text, content text, created_at timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE caller public.accounts;
BEGIN
  caller := public._caller(_caller_code);
  IF NOT (caller.is_creator OR caller.is_moderator) THEN RAISE EXCEPTION 'unauthorized'; END IF;
  RETURN QUERY SELECT m.id, m.username, m.content, m.created_at
    FROM public.mod_team_messages m
    ORDER BY m.created_at DESC LIMIT 100;
END $function$;

CREATE OR REPLACE FUNCTION public.get_creator_notes(_caller_code text)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE caller public.accounts; notes text;
BEGIN
  caller := public._caller(_caller_code);
  IF NOT caller.is_creator THEN RAISE EXCEPTION 'only creator'; END IF;
  SELECT creator_notes INTO notes FROM public.site_settings WHERE id = 1;
  RETURN COALESCE(notes, '');
END $function$;

CREATE OR REPLACE FUNCTION public.update_creator_notes(_caller_code text, _notes text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE caller public.accounts;
BEGIN
  caller := public._caller(_caller_code);
  IF NOT caller.is_creator THEN RAISE EXCEPTION 'only creator'; END IF;
  UPDATE public.site_settings SET creator_notes = COALESCE(_notes, ''), updated_at = now() WHERE id = 1;
END $function$;

CREATE OR REPLACE FUNCTION public.search_users(_caller_code text, _q text)
 RETURNS TABLE(id uuid, username text, is_creator boolean, is_moderator boolean, ban_count integer, strikes integer, age integer, created_at timestamp with time zone, age_edit_available boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE caller public.accounts;
BEGIN
  caller := public._caller(_caller_code);
  IF NOT (caller.is_creator OR caller.is_moderator) THEN RAISE EXCEPTION 'unauthorized'; END IF;
  IF _q IS NULL OR length(_q) = 0 THEN
    RETURN QUERY SELECT a.id, a.username, a.is_creator, a.is_moderator, a.ban_count, a.strikes, a.age, a.created_at, a.age_edit_available
      FROM public.accounts a ORDER BY a.created_at DESC LIMIT 30;
  ELSE
    RETURN QUERY SELECT a.id, a.username, a.is_creator, a.is_moderator, a.ban_count, a.strikes, a.age, a.created_at, a.age_edit_available
      FROM public.accounts a WHERE a.username ILIKE '%' || _q || '%'
      ORDER BY a.username ASC LIMIT 50;
  END IF;
END $function$;