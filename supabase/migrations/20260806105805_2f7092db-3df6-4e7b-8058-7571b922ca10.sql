CREATE TABLE IF NOT EXISTS public.chess_matches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  host_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  guest_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  host_username text NOT NULL,
  guest_username text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  board jsonb NOT NULL DEFAULT '[]'::jsonb,
  turn text NOT NULL DEFAULT 'w',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT ALL ON public.chess_matches TO service_role;
ALTER TABLE public.chess_matches ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.send_chess_invite(_caller_code text, _to_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE caller public.accounts; target public.accounts; mid uuid;
BEGIN
  caller := public._caller(_caller_code);
  SELECT * INTO target FROM public.accounts WHERE id = _to_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'unknown user'; END IF;
  IF target.id = caller.id THEN RAISE EXCEPTION 'cannot invite yourself'; END IF;
  SELECT id INTO mid FROM public.chess_matches
    WHERE status IN ('pending','active')
      AND ((host_id = caller.id AND guest_id = _to_id) OR (host_id = _to_id AND guest_id = caller.id))
    ORDER BY created_at DESC LIMIT 1;
  IF mid IS NOT NULL THEN RETURN mid; END IF;
  INSERT INTO public.chess_matches(host_id, guest_id, host_username, guest_username)
    VALUES (caller.id, _to_id, caller.username, target.username) RETURNING id INTO mid;
  INSERT INTO public.notifications(account_id, content)
    VALUES (_to_id, caller.username || ' invited you to a game of chess. Open Quiet Space then Chess to play.');
  RETURN mid;
END $$;

CREATE OR REPLACE FUNCTION public.list_chess_matches(_caller_code text)
RETURNS TABLE(id uuid, host_id uuid, guest_id uuid, host_username text, guest_username text,
              status text, board jsonb, turn text, updated_at timestamptz, i_am_host boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE me uuid;
BEGIN
  me := (public._caller(_caller_code)).id;
  RETURN QUERY SELECT m.id, m.host_id, m.guest_id, m.host_username, m.guest_username,
    m.status, m.board, m.turn, m.updated_at, (m.host_id = me)
  FROM public.chess_matches m
  WHERE (m.host_id = me OR m.guest_id = me) AND m.status IN ('pending','active')
  ORDER BY m.updated_at DESC LIMIT 25;
END $$;

CREATE OR REPLACE FUNCTION public.respond_chess_invite(_caller_code text, _match_id uuid, _accept boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE me uuid; m public.chess_matches;
BEGIN
  me := (public._caller(_caller_code)).id;
  SELECT * INTO m FROM public.chess_matches WHERE id = _match_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'unknown match'; END IF;
  IF m.guest_id <> me THEN RAISE EXCEPTION 'not your invite'; END IF;
  UPDATE public.chess_matches
    SET status = CASE WHEN _accept THEN 'active' ELSE 'declined' END, updated_at = now()
    WHERE id = _match_id;
  IF _accept THEN
    INSERT INTO public.notifications(account_id, content)
      VALUES (m.host_id, m.guest_username || ' accepted your chess invite.');
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.play_chess_move(_caller_code text, _match_id uuid, _board jsonb, _turn text, _status text DEFAULT 'active')
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE me uuid; m public.chess_matches; my_color text;
BEGIN
  me := (public._caller(_caller_code)).id;
  SELECT * INTO m FROM public.chess_matches WHERE id = _match_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'unknown match'; END IF;
  IF me NOT IN (m.host_id, m.guest_id) THEN RAISE EXCEPTION 'not your match'; END IF;
  IF m.status <> 'active' THEN RAISE EXCEPTION 'match is not active'; END IF;
  my_color := CASE WHEN m.host_id = me THEN 'w' ELSE 'b' END;
  IF m.turn <> my_color THEN RAISE EXCEPTION 'not your turn'; END IF;
  IF _status NOT IN ('active','done') THEN RAISE EXCEPTION 'invalid status'; END IF;
  UPDATE public.chess_matches
    SET board = _board, turn = _turn, status = _status, updated_at = now()
    WHERE id = _match_id;
END $$;

CREATE OR REPLACE FUNCTION public.end_chess_match(_caller_code text, _match_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE me uuid;
BEGIN
  me := (public._caller(_caller_code)).id;
  UPDATE public.chess_matches SET status = 'done', updated_at = now()
    WHERE id = _match_id AND (host_id = me OR guest_id = me);
END $$;