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