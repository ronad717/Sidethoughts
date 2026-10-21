CREATE OR REPLACE FUNCTION public.create_anon_account(_username text, _fingerprint text DEFAULT NULL::text, _ip text DEFAULT NULL::text)
 RETURNS TABLE(id uuid, account_number text, username text, pronouns text, dms_consent boolean, is_creator boolean, is_moderator boolean, ban_count integer, age integer, created_at timestamp with time zone, fingerprint text, strikes integer, text_color text, age_edit_available boolean)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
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
    EXIT WHEN NOT EXISTS(SELECT 1 FROM public.accounts a WHERE a.account_number = new_code);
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