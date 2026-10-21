-- Username colors unlock progressively every 3 days of an account's longest login streak,
-- matching the client's TEXT_COLORS order exactly (index 0 = "default", always free).
-- This mirrors set_account_flair's server-side enforcement so the "gift" can't be bypassed
-- by calling update_profile directly instead of going through the Settings UI.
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

  IF _text_color IS NOT NULL AND _text_color <> '' AND NOT caller.is_creator THEN
    required := CASE _text_color
      WHEN '#ff5fa2' THEN 3   -- pink
      WHEN '#ffe066' THEN 6   -- yellow
      WHEN '#40e0d0' THEN 9   -- turquoise
      WHEN '#ffffff' THEN 12  -- white
      WHEN '#60a5fa' THEN 15  -- blue
      WHEN '#4c6ef5' THEN 18  -- navy blue
      WHEN '#ef4444' THEN 21  -- red
      WHEN '#e11d48' THEN 24  -- cherry red
      WHEN '#ffb3c6' THEN 27  -- light pink
      WHEN '#ffd1dc' THEN 30  -- baby pink
      WHEN '#a2d2ff' THEN 33  -- baby blue
      WHEN '#22c55e' THEN 36  -- green
      WHEN '#86efac' THEN 39  -- light green
      WHEN '#22d3ee' THEN 42  -- cyan
      WHEN '#ffb997' THEN 45  -- peach
      WHEN '#fb923c' THEN 48  -- orange
      WHEN '#a855f7' THEN 51  -- purple
      WHEN '#d8b4fe' THEN 54  -- light purple
      WHEN '#cbd5e1' THEN 57  -- grey
      ELSE NULL
    END;
    IF required IS NOT NULL THEN
      SELECT longest_streak INTO longest FROM public.login_streaks WHERE account_id = caller.id;
      IF COALESCE(longest, 0) < required THEN
        RAISE EXCEPTION 'that color is not unlocked yet';
      END IF;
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
