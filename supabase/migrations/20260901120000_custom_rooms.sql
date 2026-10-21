-- Custom chatrooms: real rooms beyond vent/chat/mod, that the AI website editor can add or
-- hide. Messages keep using the same `messages` table (room is just a text value), but the
-- old hardcoded CHECK constraint can't do a table lookup, so it's replaced with a trigger
-- that also allows any slug present in custom_rooms.

CREATE TABLE IF NOT EXISTS public.custom_rooms (
  slug TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  emoji TEXT NOT NULL DEFAULT '💬',
  description TEXT,
  visible BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.custom_rooms TO anon, authenticated;
GRANT ALL ON public.custom_rooms TO service_role;
ALTER TABLE public.custom_rooms ENABLE ROW LEVEL SECURITY;
CREATE POLICY "custom_rooms_public_read" ON public.custom_rooms FOR SELECT USING (true);
CREATE POLICY "custom_rooms_no_direct_insert" ON public.custom_rooms FOR INSERT WITH CHECK (false);
CREATE POLICY "custom_rooms_no_direct_update" ON public.custom_rooms FOR UPDATE USING (false);
CREATE POLICY "custom_rooms_no_direct_delete" ON public.custom_rooms FOR DELETE USING (false);

CREATE OR REPLACE FUNCTION public.add_custom_room(_caller_code text, _slug text, _name text, _emoji text, _description text)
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
  INSERT INTO public.custom_rooms(slug, name, emoji, description, visible)
    VALUES (cleaned_slug, trim(_name), COALESCE(NULLIF(trim(_emoji), ''), '💬'), NULLIF(trim(_description), ''), true)
  ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, emoji = EXCLUDED.emoji, description = EXCLUDED.description, visible = true;
END $$;
GRANT EXECUTE ON FUNCTION public.add_custom_room(text, text, text, text, text) TO anon, authenticated;

-- Matches by slug or by display name, so the AI editor can pass whatever the creator typed.
CREATE OR REPLACE FUNCTION public.set_custom_room_visible(_caller_code text, _slug text, _visible boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE acc public.accounts;
BEGIN
  acc := public._caller(_caller_code);
  IF NOT acc.is_creator THEN RAISE EXCEPTION 'creator only'; END IF;
  UPDATE public.custom_rooms SET visible = _visible
    WHERE slug = lower(trim(_slug)) OR lower(name) = lower(trim(_slug));
END $$;
GRANT EXECUTE ON FUNCTION public.set_custom_room_visible(text, text, boolean) TO anon, authenticated;

-- Room validation moves from a static CHECK constraint to a trigger, since only a trigger can
-- look custom room slugs up in another table.
ALTER TABLE public.messages DROP CONSTRAINT IF EXISTS messages_room_check;
CREATE OR REPLACE FUNCTION public.validate_message_room()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.room NOT IN ('vent', 'chat', 'mod') AND NOT EXISTS (SELECT 1 FROM public.custom_rooms WHERE slug = NEW.room) THEN
    RAISE EXCEPTION 'invalid room';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_messages_validate_room ON public.messages;
CREATE TRIGGER trg_messages_validate_room BEFORE INSERT OR UPDATE ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.validate_message_room();

DROP POLICY IF EXISTS msg_sel ON public.messages;
CREATE POLICY msg_sel ON public.messages FOR SELECT
  USING ((room IN ('vent', 'chat') OR room IN (SELECT slug FROM public.custom_rooms WHERE visible = true)) AND hidden_by_ban = false);

DROP POLICY IF EXISTS msg_ins ON public.messages;
CREATE POLICY msg_ins ON public.messages FOR INSERT
  WITH CHECK (
    account_id IS NOT NULL
    AND (room IN ('vent', 'chat', 'mod') OR room IN (SELECT slug FROM public.custom_rooms WHERE visible = true))
    AND (
      room <> 'mod'
      OR EXISTS (SELECT 1 FROM public.accounts a WHERE a.id = account_id AND (a.is_creator OR a.is_moderator))
    )
  );

-- Presence/activity counts extend the same way.
CREATE OR REPLACE FUNCTION public.upsert_presence(_caller_code text, _room text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE acc public.accounts;
BEGIN
  acc := public._caller(_caller_code);
  IF _room NOT IN ('vent', 'chat') AND NOT EXISTS (SELECT 1 FROM public.custom_rooms WHERE slug = _room AND visible = true) THEN
    RAISE EXCEPTION 'invalid room';
  END IF;
  INSERT INTO public.presence(account_id, room, last_seen)
    VALUES (acc.id, _room, now())
  ON CONFLICT (account_id) DO UPDATE SET room = EXCLUDED.room, last_seen = EXCLUDED.last_seen;
END $$;

CREATE OR REPLACE FUNCTION public.get_room_counts()
RETURNS TABLE(room text, count integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.room, count(*)::int
  FROM public.presence p
  WHERE p.last_seen >= now() - interval '45 seconds'
    AND (p.room IN ('vent', 'chat') OR p.room IN (SELECT slug FROM public.custom_rooms WHERE visible = true))
  GROUP BY p.room;
$$;
