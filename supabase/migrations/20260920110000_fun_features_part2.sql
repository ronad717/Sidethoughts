-- ============================================================================
-- 6) Achievements — separate from streak flairs (those already cover "showed up N days
-- running"). These reward doing things across the site: diary, prompts, games, friends,
-- kindness wall, time capsules. Display metadata (label/emoji/description) lives client-side;
-- the server only needs to know the criteria for each key.
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.account_achievements (
  account_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  achievement_key text NOT NULL,
  earned_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (account_id, achievement_key)
);
ALTER TABLE public.account_achievements ENABLE ROW LEVEL SECURITY;
CREATE POLICY "account_achievements_no_direct_access" ON public.account_achievements FOR ALL USING (false) WITH CHECK (false);
GRANT ALL ON public.account_achievements TO service_role;

CREATE OR REPLACE FUNCTION public.check_achievements(_caller_code text)
RETURNS TABLE(achievement_key text, earned_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid; msg_count int; diary_count int; prompt_count int; game_count int;
  friend_count int; kindness_count int; best_hearts int; capsule_count int; mood_count int; has_night_msg boolean;
BEGIN
  me := (public._caller(_caller_code)).id;

  SELECT count(*) INTO msg_count FROM public.messages WHERE account_id = me;
  SELECT count(*) INTO diary_count FROM public.diary_entries WHERE account_id = me AND length(content) > 0;
  SELECT count(*) INTO prompt_count FROM public.diary_prompt_answers WHERE account_id = me AND length(answer) > 0;
  SELECT count(DISTINCT slug) INTO game_count FROM public.game_states WHERE account_id = me;
  SELECT count(*) INTO friend_count FROM public.friend_requests WHERE (from_id = me OR to_id = me) AND status = 'accepted';
  SELECT count(*) INTO kindness_count FROM public.kindness_notes WHERE account_id = me;
  SELECT COALESCE(max(hearts), 0) INTO best_hearts FROM public.kindness_notes WHERE account_id = me;
  SELECT count(*) INTO capsule_count FROM public.time_capsules WHERE account_id = me;
  SELECT count(*) INTO mood_count FROM public.diary_entries WHERE account_id = me AND mood IS NOT NULL;
  SELECT EXISTS(SELECT 1 FROM public.messages WHERE account_id = me AND extract(hour FROM created_at) BETWEEN 0 AND 4) INTO has_night_msg;

  INSERT INTO public.account_achievements(account_id, achievement_key)
  SELECT me, k FROM (VALUES
    ('first_message', msg_count >= 1),
    ('first_diary_entry', diary_count >= 1),
    ('prompt_explorer', prompt_count >= 5),
    ('prompt_master', prompt_count >= 20),
    ('game_explorer', game_count >= 3),
    ('game_enthusiast', game_count >= 8),
    ('friend_maker', friend_count >= 1),
    ('social_butterfly', friend_count >= 5),
    ('kind_soul', kindness_count >= 1),
    ('kindness_regular', kindness_count >= 10),
    ('beloved_note', best_hearts >= 5),
    ('time_traveler', capsule_count >= 1),
    ('mood_tracker', mood_count >= 7),
    ('night_owl', has_night_msg)
  ) AS c(k, met) WHERE met
  ON CONFLICT (account_id, achievement_key) DO NOTHING;

  RETURN QUERY SELECT a.achievement_key, a.earned_at FROM public.account_achievements a WHERE a.account_id = me ORDER BY a.earned_at ASC;
END $$;
GRANT EXECUTE ON FUNCTION public.check_achievements(text) TO anon, authenticated;

-- Read-only listing (no criteria re-check) for viewing without side effects, e.g. from a
-- lightweight badge-count display elsewhere in the UI.
CREATE OR REPLACE FUNCTION public.list_achievements(_caller_code text)
RETURNS TABLE(achievement_key text, earned_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid;
BEGIN
  me := (public._caller(_caller_code)).id;
  RETURN QUERY SELECT a.achievement_key, a.earned_at FROM public.account_achievements a WHERE a.account_id = me ORDER BY a.earned_at ASC;
END $$;
GRANT EXECUTE ON FUNCTION public.list_achievements(text) TO anon, authenticated;

-- ============================================================================
-- 7) Co-op / party game: Trivia Duel. Same invite → accept/decline → play shape as chess
-- (send_chess_invite / respond_chess_invite), so it reuses a pattern that's already proven —
-- one invite per hour per sender, refunded on accept, invitable from DMs and chat.
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.trivia_matches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  host_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  guest_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  host_username text NOT NULL,
  guest_username text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'done', 'declined')),
  questions jsonb NOT NULL,
  host_answers jsonb NOT NULL DEFAULT '[]'::jsonb,
  guest_answers jsonb NOT NULL DEFAULT '[]'::jsonb,
  host_score int NOT NULL DEFAULT 0,
  guest_score int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.trivia_matches ENABLE ROW LEVEL SECURITY;
CREATE POLICY "trivia_matches_no_direct_access" ON public.trivia_matches FOR ALL USING (false) WITH CHECK (false);
GRANT ALL ON public.trivia_matches TO service_role;
ALTER TABLE public.accounts ADD COLUMN IF NOT EXISTS last_trivia_invite_at timestamptz;

CREATE OR REPLACE FUNCTION public.send_trivia_invite(_caller_code text, _to_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE caller public.accounts; target public.accounts; mid uuid; wait_secs int;
  bank jsonb := '[
    {"q":"Which planet is known as the Red Planet?","options":["Venus","Mars","Jupiter","Saturn"],"a":1},
    {"q":"How many strings does a standard guitar have?","options":["4","5","6","7"],"a":2},
    {"q":"What is the largest ocean on Earth?","options":["Atlantic","Indian","Arctic","Pacific"],"a":3},
    {"q":"Which animal is known as the King of the Jungle?","options":["Tiger","Lion","Elephant","Bear"],"a":1},
    {"q":"How many continents are there?","options":["5","6","7","8"],"a":2},
    {"q":"What color do you get mixing blue and yellow?","options":["Purple","Orange","Green","Brown"],"a":2},
    {"q":"Which fruit is famous for keeping the doctor away?","options":["Banana","Apple","Grape","Mango"],"a":1},
    {"q":"What''s the fastest land animal?","options":["Lion","Cheetah","Horse","Ostrich"],"a":1},
    {"q":"How many sides does a hexagon have?","options":["5","6","7","8"],"a":1},
    {"q":"Which gas do plants absorb from the air?","options":["Oxygen","Nitrogen","Carbon dioxide","Hydrogen"],"a":2},
    {"q":"What''s the smallest prime number?","options":["0","1","2","3"],"a":2},
    {"q":"Which instrument has 88 keys?","options":["Guitar","Piano","Violin","Flute"],"a":1},
    {"q":"What do bees make?","options":["Silk","Honey","Wax only","Milk"],"a":1},
    {"q":"How many hearts does an octopus have?","options":["1","2","3","4"],"a":2},
    {"q":"Which season comes right after spring?","options":["Winter","Summer","Autumn","Fall equinox"],"a":1},
    {"q":"What shape is a stop sign?","options":["Triangle","Hexagon","Octagon","Square"],"a":2},
    {"q":"Which is the closest star to Earth?","options":["Proxima Centauri","The Sun","Sirius","Polaris"],"a":1},
    {"q":"How many legs does a spider have?","options":["6","8","10","12"],"a":1},
    {"q":"What''s the main ingredient in guacamole?","options":["Tomato","Avocado","Onion","Lime"],"a":1},
    {"q":"Which country is home to the kangaroo?","options":["South Africa","Australia","Brazil","India"],"a":1}
  ]'::jsonb;
  picked jsonb;
BEGIN
  caller := public._caller(_caller_code);
  SELECT * INTO target FROM public.accounts WHERE id = _to_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'unknown user'; END IF;
  IF target.id = caller.id THEN RAISE EXCEPTION 'cannot invite yourself'; END IF;
  SELECT id INTO mid FROM public.trivia_matches
    WHERE status IN ('pending','active') AND ((host_id = caller.id AND guest_id = _to_id) OR (host_id = _to_id AND guest_id = caller.id))
    ORDER BY created_at DESC LIMIT 1;
  IF mid IS NOT NULL THEN RETURN mid; END IF;
  IF caller.last_trivia_invite_at IS NOT NULL AND caller.last_trivia_invite_at > now() - interval '1 hour' THEN
    wait_secs := ceil(extract(epoch FROM (caller.last_trivia_invite_at + interval '1 hour' - now())));
    RAISE EXCEPTION 'You can only send one trivia invite per hour. Try again in % minutes.', GREATEST(1, wait_secs / 60);
  END IF;
  SELECT jsonb_agg(elem ORDER BY random()) INTO picked FROM (SELECT elem FROM jsonb_array_elements(bank) elem ORDER BY random() LIMIT 8) s;
  INSERT INTO public.trivia_matches(host_id, guest_id, host_username, guest_username, questions)
    VALUES (caller.id, _to_id, caller.username, target.username, picked) RETURNING id INTO mid;
  PERFORM set_config('app.privileged', 'on', true);
  UPDATE public.accounts SET last_trivia_invite_at = now() WHERE id = caller.id;
  INSERT INTO public.notifications(account_id, content) VALUES (_to_id, caller.username || ' invited you to a trivia duel. Open Games → Trivia Duel to play.');
  RETURN mid;
END $$;
GRANT EXECUTE ON FUNCTION public.send_trivia_invite(text, uuid) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.respond_trivia_invite(_caller_code text, _match_id uuid, _accept boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid; m public.trivia_matches;
BEGIN
  me := (public._caller(_caller_code)).id;
  SELECT * INTO m FROM public.trivia_matches WHERE id = _match_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'unknown match'; END IF;
  IF m.guest_id <> me THEN RAISE EXCEPTION 'not your invite'; END IF;
  PERFORM set_config('app.privileged', 'on', true);
  UPDATE public.trivia_matches SET status = CASE WHEN _accept THEN 'active' ELSE 'declined' END, updated_at = now() WHERE id = _match_id;
  IF _accept THEN
    UPDATE public.accounts SET last_trivia_invite_at = NULL WHERE id = m.host_id;
    INSERT INTO public.notifications(account_id, content) VALUES (m.host_id, m.guest_username || ' accepted your trivia duel invite.');
  END IF;
END $$;
GRANT EXECUTE ON FUNCTION public.respond_trivia_invite(text, uuid, boolean) TO anon, authenticated;

-- Answers accumulate one at a time; once both players have answered all 8, scores are computed
-- and the match closes.
CREATE OR REPLACE FUNCTION public.submit_trivia_answer(_caller_code text, _match_id uuid, _question_index int, _answer_index int)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid; m public.trivia_matches; is_host boolean; my_answers jsonb; q_count int;
BEGIN
  me := (public._caller(_caller_code)).id;
  SELECT * INTO m FROM public.trivia_matches WHERE id = _match_id AND status = 'active';
  IF NOT FOUND THEN RAISE EXCEPTION 'match not active'; END IF;
  IF me <> m.host_id AND me <> m.guest_id THEN RAISE EXCEPTION 'not your match'; END IF;
  is_host := (me = m.host_id);
  my_answers := CASE WHEN is_host THEN m.host_answers ELSE m.guest_answers END;
  q_count := jsonb_array_length(m.questions);
  IF _question_index < 0 OR _question_index >= q_count THEN RAISE EXCEPTION 'bad question index'; END IF;

  -- Rebuild the answers array up to the needed length, preserving whatever was already
  -- answered and padding any still-unanswered slots with JSON null — this handles answering
  -- out of order correctly, unlike a plain jsonb_set (which only supports appending exactly
  -- one element past the current end, not creating arbitrary gaps).
  SELECT jsonb_agg(
    CASE
      WHEN gs = _question_index THEN to_jsonb(_answer_index)
      WHEN gs < jsonb_array_length(my_answers) THEN my_answers -> gs
      ELSE 'null'::jsonb
    END ORDER BY gs
  ) INTO my_answers
  FROM generate_series(0, GREATEST(_question_index, jsonb_array_length(my_answers) - 1)) AS gs;

  PERFORM set_config('app.privileged', 'on', true);
  IF is_host THEN
    UPDATE public.trivia_matches SET host_answers = my_answers, updated_at = now() WHERE id = _match_id;
  ELSE
    UPDATE public.trivia_matches SET guest_answers = my_answers, updated_at = now() WHERE id = _match_id;
  END IF;
  -- Re-fetch and finish the match if both sides have now answered every question (no JSON
  -- null slots left in either array).
  SELECT * INTO m FROM public.trivia_matches WHERE id = _match_id;
  IF jsonb_array_length(m.host_answers) >= q_count AND jsonb_array_length(m.guest_answers) >= q_count
     AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(m.host_answers) e WHERE e = 'null'::jsonb)
     AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(m.guest_answers) e WHERE e = 'null'::jsonb) THEN
    UPDATE public.trivia_matches SET
      status = 'done', updated_at = now(),
      host_score = (SELECT count(*) FROM jsonb_array_elements(m.questions) WITH ORDINALITY q(val, idx)
                    WHERE (m.host_answers -> (idx - 1)::int) = (val -> 'a')),
      guest_score = (SELECT count(*) FROM jsonb_array_elements(m.questions) WITH ORDINALITY q(val, idx)
                    WHERE (m.guest_answers -> (idx - 1)::int) = (val -> 'a'))
    WHERE id = _match_id;
    INSERT INTO public.notifications(account_id, content) VALUES (m.host_id, 'Your trivia duel with ' || m.guest_username || ' is finished — see who won!');
    INSERT INTO public.notifications(account_id, content) VALUES (m.guest_id, 'Your trivia duel with ' || m.host_username || ' is finished — see who won!');
  END IF;
END $$;
GRANT EXECUTE ON FUNCTION public.submit_trivia_answer(text, uuid, int, int) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.list_trivia_matches(_caller_code text)
RETURNS TABLE(id uuid, host_id uuid, guest_id uuid, host_username text, guest_username text, status text, questions jsonb, host_answers jsonb, guest_answers jsonb, host_score int, guest_score int, created_at timestamptz, updated_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid;
BEGIN
  me := (public._caller(_caller_code)).id;
  RETURN QUERY SELECT m.id, m.host_id, m.guest_id, m.host_username, m.guest_username, m.status,
    -- Hide the answer key from a match that's still in progress, so no one can peek at the
    -- correct answers mid-game by reading the network response.
    CASE WHEN m.status = 'done' THEN m.questions ELSE (
      SELECT jsonb_agg(jsonb_build_object('q', e -> 'q', 'options', e -> 'options')) FROM jsonb_array_elements(m.questions) e
    ) END,
    m.host_answers, m.guest_answers, m.host_score, m.guest_score, m.created_at, m.updated_at
  FROM public.trivia_matches m WHERE m.host_id = me OR m.guest_id = me
  ORDER BY m.updated_at DESC LIMIT 30;
END $$;
GRANT EXECUTE ON FUNCTION public.list_trivia_matches(text) TO anon, authenticated;
