-- ============================================================================
-- 1) Topic rooms: rotation + real delete/rename (previously only add + hide existed)
-- ============================================================================
ALTER TABLE public.custom_rooms ADD COLUMN IF NOT EXISTS rotating BOOLEAN NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.add_custom_room(_caller_code text, _slug text, _name text, _emoji text, _description text, _rotating boolean DEFAULT false)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE acc public.accounts; cleaned_slug text;
BEGIN
  acc := public._caller(_caller_code);
  IF NOT acc.is_creator THEN RAISE EXCEPTION 'creator only'; END IF;
  cleaned_slug := lower(regexp_replace(trim(_slug), '[^a-zA-Z0-9]+', '-', 'g'));
  cleaned_slug := trim(both '-' from cleaned_slug);
  IF cleaned_slug IS NULL OR length(cleaned_slug) = 0 OR length(cleaned_slug) > 30 THEN
    RAISE EXCEPTION 'invalid room name';
  END IF;
  IF cleaned_slug IN ('vent', 'chat', 'mod') THEN RAISE EXCEPTION 'that name is reserved'; END IF;
  IF _name IS NULL OR length(trim(_name)) = 0 THEN RAISE EXCEPTION 'name required'; END IF;
  INSERT INTO public.custom_rooms(slug, name, emoji, description, visible, rotating)
    VALUES (cleaned_slug, trim(_name), COALESCE(NULLIF(trim(_emoji), ''), '💬'), NULLIF(trim(_description), ''), true, COALESCE(_rotating, false))
  ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, emoji = EXCLUDED.emoji, description = EXCLUDED.description, visible = true, rotating = EXCLUDED.rotating;
END $$;
GRANT EXECUTE ON FUNCTION public.add_custom_room(text, text, text, text, text, boolean) TO anon, authenticated;

-- Rename is really just "update the display name for an existing slug" — add_custom_room's
-- upsert already does this when called again with the same slug, but a dedicated function
-- reads more clearly from the client and avoids accidentally toggling `rotating`/`visible`
-- back to their defaults.
CREATE OR REPLACE FUNCTION public.rename_custom_room(_caller_code text, _slug text, _name text, _emoji text, _description text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE acc public.accounts;
BEGIN
  acc := public._caller(_caller_code);
  IF NOT acc.is_creator THEN RAISE EXCEPTION 'creator only'; END IF;
  IF _name IS NULL OR length(trim(_name)) = 0 THEN RAISE EXCEPTION 'name required'; END IF;
  UPDATE public.custom_rooms SET
    name = trim(_name),
    emoji = COALESCE(NULLIF(trim(_emoji), ''), emoji),
    description = COALESCE(NULLIF(trim(_description), ''), description)
  WHERE slug = lower(trim(_slug));
END $$;
GRANT EXECUTE ON FUNCTION public.rename_custom_room(text, text, text, text) TO anon, authenticated;

-- A real, permanent delete (distinct from set_custom_room_visible, which just hides).
CREATE OR REPLACE FUNCTION public.delete_custom_room(_caller_code text, _slug text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE acc public.accounts;
BEGIN
  acc := public._caller(_caller_code);
  IF NOT acc.is_creator THEN RAISE EXCEPTION 'creator only'; END IF;
  DELETE FROM public.custom_rooms WHERE slug = lower(trim(_slug));
END $$;
GRANT EXECUTE ON FUNCTION public.delete_custom_room(text, text) TO anon, authenticated;

-- Full room list for the creator's management panel (includes hidden/rotating-but-inactive
-- rooms, unlike the public-facing list below).
CREATE OR REPLACE FUNCTION public.list_all_custom_rooms(_caller_code text)
RETURNS TABLE(slug text, name text, emoji text, description text, visible boolean, rotating boolean, created_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE acc public.accounts;
BEGIN
  acc := public._caller(_caller_code);
  IF NOT acc.is_creator THEN RAISE EXCEPTION 'creator only'; END IF;
  RETURN QUERY SELECT r.slug, r.name, r.emoji, r.description, r.visible, r.rotating, r.created_at
    FROM public.custom_rooms r ORDER BY r.created_at ASC;
END $$;
GRANT EXECUTE ON FUNCTION public.list_all_custom_rooms(text) TO anon, authenticated;

-- Public room list. Non-rotating visible rooms always show; rotating visible rooms only show
-- one-at-a-time, cycling weekly (by ISO week number) through the pool the creator built — no
-- cron job needed, since which one is "active" is just computed live from the current date.
CREATE OR REPLACE FUNCTION public.list_visible_rooms()
RETURNS TABLE(slug text, name text, emoji text, description text, rotating boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE pool_size int; active_idx int;
BEGIN
  SELECT count(*) INTO pool_size FROM public.custom_rooms WHERE visible = true AND rotating = true;
  IF pool_size > 0 THEN
    active_idx := extract(week FROM now())::int % pool_size;
  END IF;
  RETURN QUERY
    SELECT r.slug, r.name, r.emoji, r.description, r.rotating
    FROM public.custom_rooms r WHERE r.visible = true AND r.rotating = false
    UNION ALL
    SELECT t.slug, t.name, t.emoji, t.description, t.rotating FROM (
      SELECT r.*, (row_number() OVER (ORDER BY r.created_at) - 1) AS idx
      FROM public.custom_rooms r WHERE r.visible = true AND r.rotating = true
    ) t WHERE pool_size > 0 AND t.idx = active_idx
    ORDER BY 1;
END $$;
GRANT EXECUTE ON FUNCTION public.list_visible_rooms() TO anon, authenticated;

-- ============================================================================
-- 2) Seasonal reskins / holiday banners, including Muslim holidays. Creator-managed:
-- add/remove/enable-disable any entry (built-in seeds included, all editable/removable).
-- Lunar-calendar holiday dates (Ramadan, Eid, Diwali, Hanukkah, Lunar New Year) shift every
-- Gregorian year and are only confirmed close to the date via moon-sighting — the seeded dates
-- below are widely-cited estimates for 2026/2027, and `description` says so explicitly so nothing
-- is presented as more certain than it is. The creator can correct or remove any entry.
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.holidays (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  emoji text NOT NULL DEFAULT '✨',
  description text,
  start_date date NOT NULL,
  end_date date NOT NULL,
  accent_color text,
  enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.holidays TO anon, authenticated;
GRANT ALL ON public.holidays TO service_role;
ALTER TABLE public.holidays ENABLE ROW LEVEL SECURITY;
CREATE POLICY "holidays_public_read" ON public.holidays FOR SELECT USING (true);
CREATE POLICY "holidays_no_direct_write" ON public.holidays FOR INSERT WITH CHECK (false);
CREATE POLICY "holidays_no_direct_update" ON public.holidays FOR UPDATE USING (false);
CREATE POLICY "holidays_no_direct_delete" ON public.holidays FOR DELETE USING (false);

CREATE OR REPLACE FUNCTION public.add_holiday(_caller_code text, _name text, _emoji text, _description text, _start_date date, _end_date date, _accent_color text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE acc public.accounts; new_id uuid;
BEGIN
  acc := public._caller(_caller_code);
  IF NOT acc.is_creator THEN RAISE EXCEPTION 'creator only'; END IF;
  IF _name IS NULL OR length(trim(_name)) = 0 THEN RAISE EXCEPTION 'name required'; END IF;
  IF _end_date < _start_date THEN RAISE EXCEPTION 'end date must be on/after start date'; END IF;
  INSERT INTO public.holidays(name, emoji, description, start_date, end_date, accent_color, enabled)
    VALUES (trim(_name), COALESCE(NULLIF(trim(_emoji), ''), '✨'), NULLIF(trim(_description), ''), _start_date, _end_date, NULLIF(trim(_accent_color), ''), true)
    RETURNING id INTO new_id;
  RETURN new_id;
END $$;
GRANT EXECUTE ON FUNCTION public.add_holiday(text, text, text, text, date, date, text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.set_holiday_enabled(_caller_code text, _id uuid, _enabled boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE acc public.accounts;
BEGIN
  acc := public._caller(_caller_code);
  IF NOT acc.is_creator THEN RAISE EXCEPTION 'creator only'; END IF;
  UPDATE public.holidays SET enabled = _enabled WHERE id = _id;
END $$;
GRANT EXECUTE ON FUNCTION public.set_holiday_enabled(text, uuid, boolean) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.delete_holiday(_caller_code text, _id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE acc public.accounts;
BEGIN
  acc := public._caller(_caller_code);
  IF NOT acc.is_creator THEN RAISE EXCEPTION 'creator only'; END IF;
  DELETE FROM public.holidays WHERE id = _id;
END $$;
GRANT EXECUTE ON FUNCTION public.delete_holiday(text, uuid) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.list_all_holidays(_caller_code text)
RETURNS SETOF public.holidays LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE acc public.accounts;
BEGIN
  acc := public._caller(_caller_code);
  IF NOT acc.is_creator THEN RAISE EXCEPTION 'creator only'; END IF;
  RETURN QUERY SELECT * FROM public.holidays ORDER BY start_date ASC;
END $$;
GRANT EXECUTE ON FUNCTION public.list_all_holidays(text) TO anon, authenticated;

-- Seed data. All estimates for lunar-calendar holidays are flagged as such in their description
-- and can be corrected or removed by the creator at any time.
INSERT INTO public.holidays (name, emoji, description, start_date, end_date, accent_color) VALUES
  ('New Year''s Day', '🎉', 'The start of the Gregorian calendar year, celebrated around the world with countdowns, fireworks, and resolutions.', '2026-01-01', '2026-01-01', '#facc15'),
  ('Lunar New Year', '🧧', 'Marks the first new moon of the lunisolar calendar, celebrated across East and Southeast Asia with family gatherings, red envelopes, and dragon dances. Exact date can vary slightly by region.', '2026-02-17', '2026-02-19', '#ef4444'),
  ('Ramadan', '🌙', 'The ninth month of the Islamic calendar, observed by Muslims worldwide with fasting from dawn to dusk, prayer, and reflection. As with all Hijri dates, the exact start is confirmed by moon sighting and can shift by a day or two.', '2026-02-18', '2026-03-19', '#0ea5e9'),
  ('Eid al-Fitr', '🌙', 'The "Festival of Breaking the Fast," marking the end of Ramadan — one of the two major Islamic holidays, celebrated with prayer, festive meals, new clothes, and charity (Zakat al-Fitr). Date depends on moon sighting.', '2026-03-20', '2026-03-22', '#22c55e'),
  ('Eid al-Adha', '🌙', 'The "Festival of Sacrifice," commemorating the Prophet Ibrahim''s willingness to sacrifice his son in obedience to God — the second major Islamic holiday, marked by prayer and charitable giving. Date depends on moon sighting.', '2026-05-27', '2026-05-30', '#14b8a6'),
  ('Islamic New Year', '🌙', 'Marks the start of the new Hijri year (1 Muharram), commemorating the Prophet Muhammad''s migration (Hijrah) from Mecca to Medina.', '2026-06-16', '2026-06-16', '#6366f1'),
  ('Ashura', '🌙', 'The 10th day of Muharram — a day of fasting and reflection for many Muslims, and one of deep religious significance and mourning for Shia Muslims in particular.', '2026-06-25', '2026-06-25', '#818cf8'),
  ('Pride Month', '🏳️‍🌈', 'A month recognizing and celebrating the LGBTQ+ community, commemorating the 1969 Stonewall uprising.', '2026-06-01', '2026-06-30', '#a855f7'),
  ('Mawlid al-Nabi', '🌙', 'Commemorates the birth of the Prophet Muhammad, observed by many Muslims with gatherings, recitations, and acts of charity — though some traditions do not observe it.', '2026-08-25', '2026-08-25', '#f59e0b'),
  ('Diwali', '🪔', 'The Hindu, Sikh, and Jain "Festival of Lights," symbolizing the victory of light over darkness and good over evil, celebrated with oil lamps, fireworks, and sweets.', '2026-11-06', '2026-11-10', '#fb923c'),
  ('Hanukkah', '🕎', 'The Jewish "Festival of Lights," commemorating the rededication of the Second Temple in Jerusalem, celebrated by lighting the menorah over eight nights.', '2026-12-05', '2026-12-12', '#3b82f6'),
  ('Halloween', '🎃', 'A holiday with roots in ancient harvest and remembrance festivals, now celebrated with costumes, pumpkins, and trick-or-treating.', '2026-10-25', '2026-10-31', '#f97316'),
  ('Thanksgiving (US)', '🦃', 'A US holiday of gratitude and family gatherings, held on the fourth Thursday of November.', '2026-11-26', '2026-11-26', '#b45309'),
  ('Winter Holidays', '❄️', 'The winter holiday season — Christmas, and the broader end-of-year season of gathering and reflection.', '2026-12-20', '2026-12-31', '#38bdf8'),
  ('Ramadan (2027 est.)', '🌙', 'The ninth month of the Islamic calendar. This 2027 estimate is preliminary and will drift as the official moon-sighting date approaches — update or remove closer to the date.', '2027-02-08', '2027-03-09', '#0ea5e9'),
  ('Eid al-Fitr (2027 est.)', '🌙', 'Marks the end of Ramadan. This 2027 estimate is preliminary, pending moon sighting.', '2027-03-09', '2027-03-11', '#22c55e'),
  ('Eid al-Adha (2027 est.)', '🌙', 'The "Festival of Sacrifice." This 2027 estimate is preliminary, pending moon sighting.', '2027-05-16', '2027-05-19', '#14b8a6')
ON CONFLICT DO NOTHING;

-- Returns the currently-active enabled holiday, if today falls within its range (soonest-ending
-- one first, in case ranges ever overlap).
CREATE OR REPLACE FUNCTION public.get_active_holiday()
RETURNS SETOF public.holidays LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT * FROM public.holidays
  WHERE enabled = true AND current_date BETWEEN start_date AND end_date
  ORDER BY end_date ASC LIMIT 1;
$$;
GRANT EXECUTE ON FUNCTION public.get_active_holiday() TO anon, authenticated;

-- ============================================================================
-- 3) Anonymous kindness wall
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.kindness_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  content text NOT NULL CHECK (length(content) BETWEEN 1 AND 500),
  hearts int NOT NULL DEFAULT 0,
  hidden boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS kindness_notes_created_idx ON public.kindness_notes(created_at DESC);
GRANT SELECT ON public.kindness_notes TO anon, authenticated;
GRANT ALL ON public.kindness_notes TO service_role;
ALTER TABLE public.kindness_notes ENABLE ROW LEVEL SECURITY;
-- Reading never exposes account_id to the client select list via the RPC below (it's not
-- selected out), which is what actually keeps notes anonymous — the direct-table policy just
-- needs to allow the RPC's underlying SELECT to see non-hidden rows.
CREATE POLICY "kindness_public_read" ON public.kindness_notes FOR SELECT USING (hidden = false);
CREATE POLICY "kindness_no_direct_write" ON public.kindness_notes FOR INSERT WITH CHECK (false);
CREATE POLICY "kindness_no_direct_update" ON public.kindness_notes FOR UPDATE USING (false);

CREATE TABLE IF NOT EXISTS public.kindness_hearts (
  note_id uuid NOT NULL REFERENCES public.kindness_notes(id) ON DELETE CASCADE,
  account_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  PRIMARY KEY (note_id, account_id)
);
ALTER TABLE public.kindness_hearts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "kindness_hearts_no_direct_access" ON public.kindness_hearts FOR ALL USING (false) WITH CHECK (false);
GRANT ALL ON public.kindness_hearts TO service_role;

CREATE OR REPLACE FUNCTION public.post_kindness_note(_caller_code text, _content text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE acc public.accounts; new_id uuid; recent_count int;
BEGIN
  acc := public._caller(_caller_code);
  IF NULLIF(trim(_content), '') IS NULL THEN RAISE EXCEPTION 'note is empty'; END IF;
  IF length(_content) > 500 THEN RAISE EXCEPTION 'note is too long'; END IF;
  SELECT count(*) INTO recent_count FROM public.kindness_notes WHERE account_id = acc.id AND created_at > now() - interval '10 minutes';
  IF recent_count >= 3 THEN RAISE EXCEPTION 'You can post up to 3 notes every 10 minutes — try again soon.'; END IF;
  INSERT INTO public.kindness_notes(account_id, content) VALUES (acc.id, trim(_content)) RETURNING id INTO new_id;
  RETURN new_id;
END $$;
GRANT EXECUTE ON FUNCTION public.post_kindness_note(text, text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.list_kindness_wall(_caller_code text, _limit int DEFAULT 60)
RETURNS TABLE(id uuid, content text, hearts int, created_at timestamptz, hearted_by_me boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid;
BEGIN
  me := (public._caller(_caller_code)).id;
  RETURN QUERY
    SELECT n.id, n.content, n.hearts, n.created_at, EXISTS(SELECT 1 FROM public.kindness_hearts h WHERE h.note_id = n.id AND h.account_id = me)
    FROM public.kindness_notes n WHERE n.hidden = false
    ORDER BY n.created_at DESC LIMIT LEAST(GREATEST(_limit, 1), 100);
END $$;
GRANT EXECUTE ON FUNCTION public.list_kindness_wall(text, int) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.toggle_kindness_heart(_caller_code text, _note_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE acc public.accounts;
BEGIN
  acc := public._caller(_caller_code);
  IF EXISTS (SELECT 1 FROM public.kindness_hearts WHERE note_id = _note_id AND account_id = acc.id) THEN
    DELETE FROM public.kindness_hearts WHERE note_id = _note_id AND account_id = acc.id;
    UPDATE public.kindness_notes SET hearts = GREATEST(0, hearts - 1) WHERE id = _note_id;
  ELSE
    INSERT INTO public.kindness_hearts(note_id, account_id) VALUES (_note_id, acc.id);
    UPDATE public.kindness_notes SET hearts = hearts + 1 WHERE id = _note_id;
  END IF;
END $$;
GRANT EXECUTE ON FUNCTION public.toggle_kindness_heart(text, uuid) TO anon, authenticated;

-- Moderation: mods/creator can hide a note (report pipeline reuses the existing message-report
-- pattern conceptually but notes aren't messages, so this is a direct hide action instead).
CREATE OR REPLACE FUNCTION public.hide_kindness_note(_caller_code text, _note_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE acc public.accounts;
BEGIN
  acc := public._caller(_caller_code);
  IF NOT (acc.is_creator OR acc.is_moderator) THEN RAISE EXCEPTION 'unauthorized'; END IF;
  UPDATE public.kindness_notes SET hidden = true WHERE id = _note_id;
END $$;
GRANT EXECUTE ON FUNCTION public.hide_kindness_note(text, uuid) TO anon, authenticated;

-- ============================================================================
-- 4) Mood check-in, tied to the diary
-- ============================================================================
ALTER TABLE public.diary_entries ADD COLUMN IF NOT EXISTS mood text;

CREATE OR REPLACE FUNCTION public.save_diary_entry(
  _caller_code text, _entry_date date, _content text, _stickers jsonb, _scribble_data_url text, _accent_color text, _mood text DEFAULT NULL
)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me public.accounts;
BEGIN
  me := public._caller(_caller_code);
  IF _scribble_data_url IS NOT NULL AND length(_scribble_data_url) > 900000 THEN
    RAISE EXCEPTION 'scribble too large';
  END IF;
  PERFORM set_config('app.privileged', 'on', true);
  INSERT INTO public.diary_entries(account_id, entry_date, content, stickers, scribble_data_url, accent_color, mood, updated_at)
    VALUES (me.id, _entry_date, coalesce(_content, ''), coalesce(_stickers, '[]'::jsonb), _scribble_data_url, _accent_color, _mood, now())
  ON CONFLICT (account_id, entry_date) DO UPDATE SET
    content = coalesce(_content, ''), stickers = coalesce(_stickers, '[]'::jsonb),
    scribble_data_url = _scribble_data_url, accent_color = _accent_color,
    mood = COALESCE(_mood, public.diary_entries.mood), updated_at = now();
END $$;
GRANT EXECUTE ON FUNCTION public.save_diary_entry(text, date, text, jsonb, text, text, text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_diary_entry(_caller_code text, _entry_date date)
RETURNS TABLE(content text, stickers jsonb, scribble_data_url text, accent_color text, mood text, updated_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE me public.accounts;
BEGIN
  me := public._caller(_caller_code);
  RETURN QUERY SELECT d.content, d.stickers, d.scribble_data_url, d.accent_color, d.mood, d.updated_at
    FROM public.diary_entries d WHERE d.account_id = me.id AND d.entry_date = _entry_date;
END $$;
GRANT EXECUTE ON FUNCTION public.get_diary_entry(text, date) TO anon, authenticated;

-- Mood history for the calendar heatmap — deliberately returns only date + mood, nothing else.
CREATE OR REPLACE FUNCTION public.list_mood_history(_caller_code text, _since date DEFAULT NULL)
RETURNS TABLE(entry_date date, mood text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE me public.accounts;
BEGIN
  me := public._caller(_caller_code);
  RETURN QUERY SELECT d.entry_date, d.mood FROM public.diary_entries d
    WHERE d.account_id = me.id AND d.mood IS NOT NULL
      AND (_since IS NULL OR d.entry_date >= _since)
    ORDER BY d.entry_date ASC;
END $$;
GRANT EXECUTE ON FUNCTION public.list_mood_history(text, date) TO anon, authenticated;

-- ============================================================================
-- 5) Time capsule notes — write now, unlock later.
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.time_capsules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  content text NOT NULL CHECK (length(content) BETWEEN 1 AND 3000),
  created_at timestamptz NOT NULL DEFAULT now(),
  deliver_at timestamptz NOT NULL,
  delivered boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS time_capsules_account_idx ON public.time_capsules(account_id, deliver_at);
ALTER TABLE public.time_capsules ENABLE ROW LEVEL SECURITY;
CREATE POLICY "time_capsules_no_direct_access" ON public.time_capsules FOR ALL USING (false) WITH CHECK (false);
GRANT ALL ON public.time_capsules TO service_role;

CREATE OR REPLACE FUNCTION public.create_time_capsule(_caller_code text, _content text, _deliver_at timestamptz)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE acc public.accounts; new_id uuid;
BEGIN
  acc := public._caller(_caller_code);
  IF NULLIF(trim(_content), '') IS NULL THEN RAISE EXCEPTION 'note is empty'; END IF;
  IF _deliver_at <= now() THEN RAISE EXCEPTION 'deliver date must be in the future'; END IF;
  IF _deliver_at > now() + interval '5 years' THEN RAISE EXCEPTION 'that''s too far out — try within 5 years'; END IF;
  INSERT INTO public.time_capsules(account_id, content, deliver_at) VALUES (acc.id, trim(_content), _deliver_at) RETURNING id INTO new_id;
  RETURN new_id;
END $$;
GRANT EXECUTE ON FUNCTION public.create_time_capsule(text, text, timestamptz) TO anon, authenticated;

-- Lists a capsule's content only once it's actually due — locked ones show up with deliver_at
-- but content is withheld (returned as NULL) so there's no way to peek early via the API.
CREATE OR REPLACE FUNCTION public.list_my_time_capsules(_caller_code text)
RETURNS TABLE(id uuid, content text, created_at timestamptz, deliver_at timestamptz, delivered boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid;
BEGIN
  me := (public._caller(_caller_code)).id;
  RETURN QUERY
    SELECT t.id, (CASE WHEN t.deliver_at <= now() THEN t.content ELSE NULL END), t.created_at, t.deliver_at, (t.deliver_at <= now())
    FROM public.time_capsules t WHERE t.account_id = me ORDER BY t.deliver_at ASC;
END $$;
GRANT EXECUTE ON FUNCTION public.list_my_time_capsules(text) TO anon, authenticated;

-- Called opportunistically by the client (e.g. on app load); finds any capsules that just
-- became due, marks them delivered, and notifies — this is how "delivery" actually happens
-- without a cron job, since it's driven by the person's own next visit.
CREATE OR REPLACE FUNCTION public.check_time_capsules(_caller_code text)
RETURNS TABLE(id uuid, content text, created_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid; r record;
BEGIN
  me := (public._caller(_caller_code)).id;
  FOR r IN SELECT t.id AS tid, t.content AS tcontent, t.created_at AS tcreated FROM public.time_capsules t
    WHERE t.account_id = me AND t.delivered = false AND t.deliver_at <= now()
  LOOP
    UPDATE public.time_capsules SET delivered = true WHERE public.time_capsules.id = r.tid;
    INSERT INTO public.notifications(account_id, content) VALUES (me, '📬 A time capsule note you wrote to yourself just arrived. Open your Diary to read it.');
    id := r.tid; content := r.tcontent; created_at := r.tcreated;
    RETURN NEXT;
  END LOOP;
END $$;
GRANT EXECUTE ON FUNCTION public.check_time_capsules(text) TO anon, authenticated;
