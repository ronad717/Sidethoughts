
ALTER TABLE public.messages DROP CONSTRAINT IF EXISTS messages_room_check;
ALTER TABLE public.messages ADD CONSTRAINT messages_room_check CHECK (room = ANY (ARRAY['vent'::text, 'chat'::text, 'mod'::text]));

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

  IF NOT (target.is_creator OR target.is_moderator) THEN
    IF target.age IS NULL THEN
      RAISE EXCEPTION 'target-no-age: you can not friend this user because they do not have their age entered.';
    END IF;
    -- 20+ cannot friend anyone under 18; under-18 cannot friend anyone 20+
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
