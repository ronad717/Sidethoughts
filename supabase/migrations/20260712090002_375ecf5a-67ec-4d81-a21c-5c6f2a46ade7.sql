
-- Enforce moderator/creator protections and age immutability
CREATE OR REPLACE FUNCTION public.create_ban(_caller_code text, _target_id uuid, _reason text, _lift_at timestamp with time zone)
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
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
  INSERT INTO public.bans(account_id, reason, banned_by, lift_at, fingerprint, active)
    VALUES (_target_id, _reason, caller.username, _lift_at, target.fingerprint, true) RETURNING id INTO ban_id;
  UPDATE public.accounts SET ban_count = coalesce(ban_count, 0) + 1 WHERE id = _target_id;
  RETURN ban_id;
END $function$;

CREATE OR REPLACE FUNCTION public.add_strike(_caller_code text, _target_id uuid)
 RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE caller public.accounts; target public.accounts; new_count int; has_active_ban boolean;
BEGIN
  caller := public._caller(_caller_code);
  IF NOT (caller.is_creator OR caller.is_moderator) THEN RAISE EXCEPTION 'unauthorized'; END IF;
  SELECT * INTO target FROM public.accounts WHERE id = _target_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'unknown target'; END IF;
  IF target.is_creator THEN RAISE EXCEPTION 'the creator cannot receive strikes'; END IF;
  IF target.is_moderator AND NOT caller.is_creator THEN
    RAISE EXCEPTION 'only the creator can strike a moderator';
  END IF;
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
END $function$;

-- Age can't be changed once set
CREATE OR REPLACE FUNCTION public.update_profile(_caller_code text, _username text, _pronouns text, _dms_consent boolean, _age integer, _text_color text)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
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
  IF _age IS NOT NULL AND caller.age IS NOT NULL AND _age <> caller.age THEN
    RAISE EXCEPTION 'age cannot be changed once set';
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

-- Return the moderation team (creator + moderators)
CREATE OR REPLACE FUNCTION public.list_mod_team()
 RETURNS TABLE(id uuid, username text, is_creator boolean, is_moderator boolean)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
  SELECT a.id, a.username, a.is_creator, a.is_moderator
  FROM public.accounts a
  WHERE a.is_creator OR a.is_moderator
  ORDER BY a.is_creator DESC, a.username ASC;
$function$;

-- Count pending ban appeals for badge
CREATE OR REPLACE FUNCTION public.count_pending_appeals(_caller_code text)
 RETURNS integer LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE caller public.accounts; n int;
BEGIN
  caller := public._caller(_caller_code);
  IF NOT (caller.is_creator OR caller.is_moderator) THEN RETURN 0; END IF;
  SELECT count(*) INTO n FROM public.ban_appeals WHERE status = 'pending';
  RETURN COALESCE(n, 0);
END $function$;
