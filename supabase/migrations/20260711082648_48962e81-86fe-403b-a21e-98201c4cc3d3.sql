
-- Fix ambiguous "fingerprint" column reference in anon account creation RPCs.
-- Also make _fingerprint optional (nullable, defaulted).
-- Add pronouns column to messages so we can show it inline.

ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS pronouns text;

CREATE OR REPLACE FUNCTION public.messages_enforce_badges()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE acc record;
BEGIN
  SELECT is_creator, is_moderator, username, pronouns INTO acc FROM public.accounts WHERE id = NEW.account_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'unknown account'; END IF;
  NEW.is_creator := coalesce(acc.is_creator, false);
  NEW.is_moderator := coalesce(acc.is_moderator, false);
  NEW.username := acc.username;
  NEW.pronouns := acc.pronouns;
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.create_anon_account(_username text, _fingerprint text DEFAULT NULL)
 RETURNS TABLE(id uuid, account_number text, username text, pronouns text, dms_consent boolean, is_creator boolean, is_moderator boolean, ban_count integer, age integer, created_at timestamp with time zone, fingerprint text, strikes integer, text_color text)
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
    SELECT a.id, a.account_number, a.username, a.pronouns, a.dms_consent, a.is_creator, a.is_moderator, a.ban_count, a.age, a.created_at, a.fingerprint, a.strikes, a.text_color
    FROM public.accounts a WHERE a.id = new_id;
END $function$;

CREATE OR REPLACE FUNCTION public.create_account(_code text, _username text, _fingerprint text DEFAULT NULL)
 RETURNS TABLE(id uuid, account_number text, username text, pronouns text, dms_consent boolean, is_creator boolean, is_moderator boolean, ban_count integer, age integer, created_at timestamp with time zone, fingerprint text, strikes integer, text_color text)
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
    SELECT a.id, a.account_number, a.username, a.pronouns, a.dms_consent, a.is_creator, a.is_moderator, a.ban_count, a.age, a.created_at, a.fingerprint, a.strikes, a.text_color
    FROM public.accounts a WHERE a.id = new_id;
END $function$;
