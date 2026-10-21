-- Bug found in final review: check_achievements counted DISTINCT slugs in game_states for the
-- game_explorer/game_enthusiast achievements, but only 2 games (Wordle, Plant) actually write to
-- game_states (it's a cloud-save table, not a "games played" log) — so those two achievements
-- were effectively impossible to earn (capped at 2 distinct games, achievements require 3 and 8).
-- This adds a lightweight, universal play-tracker that any game screen can ping once per visit,
-- wired centrally from GamesPanel.tsx so every game counts, not just the ones with cloud saves.
CREATE TABLE IF NOT EXISTS public.game_plays (
  account_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  slug text NOT NULL,
  first_played_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (account_id, slug)
);
ALTER TABLE public.game_plays ENABLE ROW LEVEL SECURITY;
CREATE POLICY "game_plays_no_direct_access" ON public.game_plays FOR ALL USING (false) WITH CHECK (false);
GRANT ALL ON public.game_plays TO service_role;

CREATE OR REPLACE FUNCTION public.record_game_play(_caller_code text, _slug text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE acc public.accounts;
BEGIN
  acc := public._caller(_caller_code);
  IF _slug IS NULL OR length(_slug) = 0 THEN RETURN; END IF;
  INSERT INTO public.game_plays(account_id, slug) VALUES (acc.id, _slug) ON CONFLICT DO NOTHING;
END $$;
GRANT EXECUTE ON FUNCTION public.record_game_play(text, text) TO anon, authenticated;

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
  SELECT count(DISTINCT slug) INTO game_count FROM public.game_plays WHERE account_id = me;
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
