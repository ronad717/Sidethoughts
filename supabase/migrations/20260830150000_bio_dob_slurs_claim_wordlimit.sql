-- 1) Age-gap friending rule: was 20+/18-, now 18+/18- per the creator's updated policy.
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
    IF (caller.age >= 18 AND target.age < 18) OR (target.age >= 18 AND caller.age < 18) THEN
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

-- 2) Birthdate-based age that recalculates itself every year, instead of a one-time integer.
ALTER TABLE public.accounts ADD COLUMN IF NOT EXISTS date_of_birth DATE;
ALTER TABLE public.accounts ADD COLUMN IF NOT EXISTS bio TEXT;
ALTER TABLE public.accounts ADD COLUMN IF NOT EXISTS is_anonymous BOOLEAN NOT NULL DEFAULT true;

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

  IF age_years < 13 AND NOT caller.is_creator THEN
    lift := now() + interval '10 years';
    PERFORM set_config('app.privileged', 'on', true);
    INSERT INTO public.bans(account_id, reason, banned_by, lift_at, fingerprint, active)
      VALUES (caller.id, 'age under 13', 'system', lift, caller.fingerprint, true);
    UPDATE public.accounts SET ban_count = coalesce(ban_count, 0) + 1 WHERE id = caller.id;
    RETURN age_years;
  END IF;

  IF caller.age IS NOT NULL AND caller.age <> age_years AND NOT caller.age_edit_available AND caller.date_of_birth IS NULL THEN
    RAISE EXCEPTION 'age cannot be changed once set';
  END IF;

  PERFORM set_config('app.privileged', 'on', true);
  UPDATE public.accounts
    SET age = age_years,
        date_of_birth = dob,
        age_edit_available = CASE WHEN caller.age IS NOT NULL AND caller.age <> age_years THEN false ELSE age_edit_available END
    WHERE id = caller.id;
  RETURN age_years;
END $function$;

-- Recomputes age from date_of_birth on every read (so it silently ticks up each birthday)
-- while falling back to the stored age for the small number of accounts that set a plain
-- number before birthdates existed.
CREATE OR REPLACE FUNCTION public.get_account_by_code(_code text)
RETURNS TABLE(id uuid, username text, pronouns text, dms_consent boolean, is_creator boolean, is_moderator boolean, ban_count integer, age integer, created_at timestamp with time zone, fingerprint text, strikes integer, text_color text, age_edit_available boolean, flair text, bio text, is_anonymous boolean, date_of_birth date)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  RETURN QUERY
  SELECT a.id, a.username, a.pronouns, a.dms_consent, a.is_creator, a.is_moderator, a.ban_count,
    CASE WHEN a.date_of_birth IS NOT NULL THEN date_part('year', age(current_date, a.date_of_birth))::int ELSE a.age END,
    a.created_at, a.fingerprint, a.strikes, a.text_color, a.age_edit_available, a.flair, a.bio, a.is_anonymous, a.date_of_birth
  FROM public.accounts a WHERE a.account_number = _code;
END $$;
GRANT EXECUTE ON FUNCTION public.get_account_by_code(text) TO anon, authenticated;

-- 3) Bio, viewable by other users from the chat 3-dot menu.
CREATE OR REPLACE FUNCTION public.update_bio(_caller_code text, _bio text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE acc public.accounts;
BEGIN
  acc := public._caller(_caller_code);
  IF _bio IS NOT NULL AND length(_bio) > 300 THEN RAISE EXCEPTION 'bio must be 300 characters or fewer'; END IF;
  UPDATE public.accounts SET bio = NULLIF(trim(_bio), '') WHERE id = acc.id;
END $$;
GRANT EXECUTE ON FUNCTION public.update_bio(text, text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_account_bio(_caller_code text, _target_id uuid)
RETURNS TABLE(username text, bio text, pronouns text, flair text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public._caller(_caller_code);
  RETURN QUERY SELECT a.username, a.bio, a.pronouns, a.flair FROM public.accounts a WHERE a.id = _target_id;
END $$;
GRANT EXECUTE ON FUNCTION public.get_account_bio(text, uuid) TO anon, authenticated;

-- 4) Claiming an anonymous session as a real, permanent account. Anonymous accounts already
-- have an account_number under the hood (needed for every RPC call to identify them), but the
-- app hides it and disables profile editing until this is called, so "create an account" reads
-- as a deliberate, meaningful action rather than something that already silently happened.
CREATE OR REPLACE FUNCTION public.claim_account(_caller_code text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE acc public.accounts;
BEGIN
  acc := public._caller(_caller_code);
  UPDATE public.accounts SET is_anonymous = false WHERE id = acc.id;
END $$;
GRANT EXECUTE ON FUNCTION public.claim_account(text) TO anon, authenticated;

-- 5) A dynamic slur list the AI website editor can extend, instead of a hardcoded array
-- baked into the client bundle at build time.
CREATE TABLE IF NOT EXISTS public.slur_words (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  word TEXT UNIQUE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.slur_words TO anon, authenticated;
GRANT ALL ON public.slur_words TO service_role;
ALTER TABLE public.slur_words ENABLE ROW LEVEL SECURITY;
CREATE POLICY "slur_words_public_read" ON public.slur_words FOR SELECT USING (true);
CREATE POLICY "slur_words_no_direct_write" ON public.slur_words FOR INSERT WITH CHECK (false);
CREATE POLICY "slur_words_no_direct_update" ON public.slur_words FOR UPDATE USING (false);
CREATE POLICY "slur_words_no_direct_delete" ON public.slur_words FOR DELETE USING (false);
INSERT INTO public.slur_words(word) VALUES ('pussy'), ('nigga'), ('retarded'), ('penis'), ('dick')
  ON CONFLICT (word) DO NOTHING;

CREATE OR REPLACE FUNCTION public.add_slur_word(_caller_code text, _word text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE acc public.accounts; cleaned text;
BEGIN
  acc := public._caller(_caller_code);
  IF NOT (acc.is_creator OR acc.is_moderator) THEN RAISE EXCEPTION 'creator or moderator only'; END IF;
  cleaned := lower(trim(_word));
  IF cleaned IS NULL OR length(cleaned) = 0 OR length(cleaned) > 40 THEN RAISE EXCEPTION 'invalid word'; END IF;
  INSERT INTO public.slur_words(word) VALUES (cleaned) ON CONFLICT (word) DO NOTHING;
END $$;
GRANT EXECUTE ON FUNCTION public.add_slur_word(text, text) TO anon, authenticated;

-- 6) A real, server-enforced 300-word cap per message — not just a client-side check that a
-- modified client could skip.
CREATE OR REPLACE FUNCTION public.enforce_word_limit()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.content IS NOT NULL AND array_length(regexp_split_to_array(trim(NEW.content), '\s+'), 1) > 300 THEN
    RAISE EXCEPTION 'messages are limited to 300 words';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_messages_word_limit ON public.messages;
CREATE TRIGGER trg_messages_word_limit BEFORE INSERT OR UPDATE ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.enforce_word_limit();
DROP TRIGGER IF EXISTS trg_dms_word_limit ON public.dms;
CREATE TRIGGER trg_dms_word_limit BEFORE INSERT OR UPDATE ON public.dms
  FOR EACH ROW EXECUTE FUNCTION public.enforce_word_limit();
