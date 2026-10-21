
DROP FUNCTION IF EXISTS public.search_users(text, text);

-- =========================================================================
-- PHASE 1: backend hardening + new features
-- =========================================================================

-- Rotate creator credential (old plaintext credential is now invalid)
DO $$
DECLARE new_code text := '';
BEGIN
  FOR i IN 1..20 LOOP new_code := new_code || floor(random() * 10)::int::text; END LOOP;
  PERFORM set_config('app.privileged', 'on', true);
  UPDATE public.accounts SET account_number = new_code WHERE is_creator = true;
END $$;

-- Length caps
ALTER TABLE public.messages    DROP CONSTRAINT IF EXISTS msg_content_len;
ALTER TABLE public.messages    ADD  CONSTRAINT msg_content_len    CHECK (content IS NULL OR length(content) <= 3000);
ALTER TABLE public.feedback    DROP CONSTRAINT IF EXISTS fb_content_len;
ALTER TABLE public.feedback    ADD  CONSTRAINT fb_content_len     CHECK (length(content) <= 5000);
ALTER TABLE public.ban_appeals DROP CONSTRAINT IF EXISTS appeal_content_len;
ALTER TABLE public.ban_appeals ADD  CONSTRAINT appeal_content_len CHECK (length(content) <= 3000);
ALTER TABLE public.reports     DROP CONSTRAINT IF EXISTS rep_reason_len;
ALTER TABLE public.reports     ADD  CONSTRAINT rep_reason_len     CHECK (reason IS NULL OR length(reason) <= 1000);

-- Hide-on-ban / restore-on-unban
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS hidden_by_ban boolean NOT NULL DEFAULT false;
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS reactions jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE OR REPLACE FUNCTION public.messages_ban_visibility()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.active = true THEN
      UPDATE public.messages SET hidden_by_ban = true WHERE account_id = NEW.account_id;
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    IF OLD.active = true AND NEW.active = false THEN
      IF NOT EXISTS (
        SELECT 1 FROM public.bans
        WHERE account_id = NEW.account_id AND active = true AND lift_at > now() AND id <> NEW.id
      ) THEN
        UPDATE public.messages SET hidden_by_ban = false WHERE account_id = NEW.account_id;
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_bans_msg_visibility ON public.bans;
CREATE TRIGGER trg_bans_msg_visibility AFTER INSERT OR UPDATE ON public.bans
  FOR EACH ROW EXECUTE FUNCTION public.messages_ban_visibility();

DROP POLICY IF EXISTS msg_sel ON public.messages;
CREATE POLICY msg_sel ON public.messages FOR SELECT
  USING (room IN ('vent','chat') AND hidden_by_ban = false);

-- Lock down loose policies
DROP POLICY IF EXISTS acc_upd ON public.accounts;
CREATE POLICY acc_upd ON public.accounts FOR UPDATE USING (false) WITH CHECK (false);
REVOKE UPDATE ON public.accounts FROM anon, authenticated;

DROP POLICY IF EXISTS msg_upd ON public.messages;
DROP POLICY IF EXISTS msg_del ON public.messages;
CREATE POLICY msg_upd ON public.messages FOR UPDATE USING (false) WITH CHECK (false);
CREATE POLICY msg_del ON public.messages FOR DELETE USING (false);
REVOKE UPDATE, DELETE ON public.messages FROM anon, authenticated;

DROP POLICY IF EXISTS blk_del ON public.blocks;
CREATE POLICY blk_del ON public.blocks FOR DELETE USING (false);
REVOKE DELETE ON public.blocks FROM anon, authenticated;

DROP POLICY IF EXISTS appeal_upd ON public.ban_appeals;
CREATE POLICY appeal_upd ON public.ban_appeals FOR UPDATE USING (false) WITH CHECK (false);
REVOKE UPDATE ON public.ban_appeals FROM anon, authenticated;

-- Random text color assignment
CREATE OR REPLACE FUNCTION public.accounts_assign_color()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE palette text[] := ARRAY[
  '#ff5fa2','#ffe066','#40e0d0','#ffffff','#60a5fa','#4c6ef5',
  '#ef4444','#e11d48','#ffb3c6','#ffd1dc','#a2d2ff','#22c55e',
  '#86efac','#22d3ee','#ffb997','#fb923c','#cbd5e1','#c084fc','#e9d5ff'
];
BEGIN
  IF NEW.text_color IS NULL OR NEW.text_color = '' THEN
    NEW.text_color := palette[1 + floor(random() * array_length(palette,1))::int];
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_accounts_assign_color ON public.accounts;
CREATE TRIGGER trg_accounts_assign_color BEFORE INSERT ON public.accounts
  FOR EACH ROW EXECUTE FUNCTION public.accounts_assign_color();

UPDATE public.accounts SET text_color = (
  ARRAY['#ff5fa2','#ffe066','#40e0d0','#60a5fa','#4c6ef5','#ef4444',
        '#e11d48','#ffb3c6','#a2d2ff','#22c55e','#86efac','#22d3ee',
        '#ffb997','#fb923c','#cbd5e1','#c084fc','#e9d5ff']
)[1 + floor(random()*17)::int]
WHERE text_color IS NULL OR text_color = '';

-- update_profile RPC
CREATE OR REPLACE FUNCTION public.update_profile(
  _caller_code text, _username text, _pronouns text,
  _dms_consent boolean, _age integer, _text_color text
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE caller public.accounts;
BEGIN
  caller := public._caller(_caller_code);
  IF _username IS NOT NULL AND (length(_username) < 3 OR length(_username) > 30) THEN
    RAISE EXCEPTION 'username length invalid';
  END IF;
  IF _age IS NOT NULL AND (_age < 13 OR _age > 120) THEN
    RAISE EXCEPTION 'age invalid';
  END IF;
  PERFORM set_config('app.privileged', 'on', true);
  UPDATE public.accounts SET
    username    = COALESCE(_username, username),
    pronouns    = COALESCE(_pronouns, pronouns),
    dms_consent = COALESCE(_dms_consent, dms_consent),
    age         = COALESCE(_age, age),
    text_color  = COALESCE(_text_color, text_color)
  WHERE id = caller.id;
END $$;

-- Rate limit + word count trigger (creator exempt)
CREATE OR REPLACE FUNCTION public.messages_rate_limit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE acc record; recent_msgs int; recent_gifs int; word_count int;
BEGIN
  SELECT is_creator INTO acc FROM public.accounts WHERE id = NEW.account_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'unknown account'; END IF;
  IF acc.is_creator THEN RETURN NEW; END IF;

  IF NEW.content IS NOT NULL AND NEW.content <> '' THEN
    word_count := array_length(regexp_split_to_array(trim(NEW.content), '\s+'), 1);
    IF word_count > 500 THEN RAISE EXCEPTION 'message exceeds 500 words'; END IF;
  END IF;

  IF NEW.gif_url IS NULL THEN
    SELECT count(*) INTO recent_msgs FROM public.messages
      WHERE account_id = NEW.account_id AND gif_url IS NULL
        AND created_at > now() - interval '7 seconds';
    IF recent_msgs >= 3 THEN RAISE EXCEPTION 'rate: max 3 messages per 7 seconds'; END IF;
  ELSE
    SELECT count(*) INTO recent_gifs FROM public.messages
      WHERE account_id = NEW.account_id AND gif_url IS NOT NULL
        AND created_at > now() - interval '10 minutes';
    IF recent_gifs >= 3 THEN RAISE EXCEPTION 'rate: max 3 GIFs per 10 minutes'; END IF;
  END IF;

  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_messages_rate_limit ON public.messages;
CREATE TRIGGER trg_messages_rate_limit BEFORE INSERT ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.messages_rate_limit();

-- delete_message (creator only)
CREATE OR REPLACE FUNCTION public.delete_message(_caller_code text, _message_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE caller public.accounts;
BEGIN
  caller := public._caller(_caller_code);
  IF NOT caller.is_creator THEN RAISE EXCEPTION 'only creator can delete messages'; END IF;
  PERFORM set_config('app.privileged', 'on', true);
  DELETE FROM public.messages WHERE id = _message_id;
END $$;

-- toggle_reaction (1 emoji per user per message)
CREATE OR REPLACE FUNCTION public.toggle_reaction(_caller_code text, _message_id uuid, _emoji text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE caller public.accounts; existing jsonb; caller_key text;
BEGIN
  caller := public._caller(_caller_code);
  caller_key := caller.id::text;
  SELECT COALESCE(reactions, '{}'::jsonb) INTO existing FROM public.messages WHERE id = _message_id;
  IF existing IS NULL THEN existing := '{}'::jsonb; END IF;
  IF _emoji IS NULL OR _emoji = '' OR (existing ->> caller_key) = _emoji THEN
    existing := existing - caller_key;
  ELSE
    existing := existing || jsonb_build_object(caller_key, _emoji);
  END IF;
  PERFORM set_config('app.privileged', 'on', true);
  UPDATE public.messages SET reactions = existing WHERE id = _message_id;
END $$;

-- Strike escalation
CREATE OR REPLACE FUNCTION public.add_strike(_caller_code text, _target_id uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE caller public.accounts; target public.accounts; new_count int; has_active_ban boolean;
BEGIN
  caller := public._caller(_caller_code);
  IF NOT (caller.is_creator OR caller.is_moderator) THEN RAISE EXCEPTION 'unauthorized'; END IF;
  SELECT * INTO target FROM public.accounts WHERE id = _target_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'unknown target'; END IF;
  IF target.is_creator THEN RAISE EXCEPTION 'cannot strike creator'; END IF;
  SELECT EXISTS(SELECT 1 FROM public.bans WHERE account_id = _target_id AND active = true AND lift_at > now())
    INTO has_active_ban;
  IF has_active_ban THEN RAISE EXCEPTION 'user is currently banned; strikes not accepted'; END IF;

  PERFORM set_config('app.privileged', 'on', true);
  UPDATE public.accounts SET strikes = COALESCE(strikes,0) + 1 WHERE id = _target_id
    RETURNING strikes INTO new_count;

  IF new_count >= 3 THEN
    INSERT INTO public.bans(account_id, reason, banned_by, lift_at, fingerprint, active)
      VALUES (_target_id, 'auto: 3 strikes', 'system', now() + interval '1 hour', target.fingerprint, true);
    UPDATE public.accounts SET ban_count = COALESCE(ban_count,0) + 1, strikes = 0 WHERE id = _target_id;
    new_count := 0;
  END IF;

  RETURN new_count;
END $$;

CREATE OR REPLACE FUNCTION public.remove_strike(_caller_code text, _target_id uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE caller public.accounts; new_count int;
BEGIN
  caller := public._caller(_caller_code);
  IF NOT (caller.is_creator OR caller.is_moderator) THEN RAISE EXCEPTION 'unauthorized'; END IF;
  PERFORM set_config('app.privileged', 'on', true);
  UPDATE public.accounts SET strikes = GREATEST(0, COALESCE(strikes,0) - 1) WHERE id = _target_id
    RETURNING strikes INTO new_count;
  RETURN new_count;
END $$;

-- Friend requests
CREATE TABLE IF NOT EXISTS public.friend_requests (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  from_id    uuid NOT NULL,
  to_id      uuid NOT NULL,
  status     text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','denied')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (from_id, to_id)
);

GRANT SELECT ON public.friend_requests TO anon, authenticated;
GRANT ALL   ON public.friend_requests TO service_role;
ALTER TABLE public.friend_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS fr_sel ON public.friend_requests;
DROP POLICY IF EXISTS fr_ins ON public.friend_requests;
DROP POLICY IF EXISTS fr_upd ON public.friend_requests;
DROP POLICY IF EXISTS fr_del ON public.friend_requests;
CREATE POLICY fr_sel ON public.friend_requests FOR SELECT USING (false);
CREATE POLICY fr_ins ON public.friend_requests FOR INSERT WITH CHECK (false);
CREATE POLICY fr_upd ON public.friend_requests FOR UPDATE USING (false) WITH CHECK (false);
CREATE POLICY fr_del ON public.friend_requests FOR DELETE USING (false);

CREATE OR REPLACE FUNCTION public.send_friend_request(_caller_code text, _to_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE caller public.accounts; target public.accounts; req_id uuid;
BEGIN
  caller := public._caller(_caller_code);
  IF caller.age IS NULL THEN RAISE EXCEPTION 'age required'; END IF;
  SELECT * INTO target FROM public.accounts WHERE id = _to_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'unknown user'; END IF;
  IF target.id = caller.id THEN RAISE EXCEPTION 'cannot friend yourself'; END IF;

  IF NOT (target.is_creator OR target.is_moderator) THEN
    IF target.age IS NULL THEN RAISE EXCEPTION 'target has no age; cannot friend'; END IF;
    IF (caller.age >= 20 AND target.age <= 18) OR (target.age >= 20 AND caller.age <= 18) THEN
      RAISE EXCEPTION 'community-guideline: age gap not allowed';
    END IF;
  END IF;

  INSERT INTO public.friend_requests(from_id, to_id, status)
    VALUES (caller.id, _to_id, 'pending')
    ON CONFLICT (from_id, to_id) DO UPDATE
      SET status = 'pending', updated_at = now()
    RETURNING id INTO req_id;
  RETURN req_id;
END $$;

CREATE OR REPLACE FUNCTION public.respond_friend_request(_caller_code text, _request_id uuid, _accept boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE caller public.accounts; req public.friend_requests;
BEGIN
  caller := public._caller(_caller_code);
  SELECT * INTO req FROM public.friend_requests WHERE id = _request_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'unknown request'; END IF;
  IF req.to_id <> caller.id THEN RAISE EXCEPTION 'not your request'; END IF;
  UPDATE public.friend_requests
    SET status = CASE WHEN _accept THEN 'accepted' ELSE 'denied' END,
        updated_at = now()
    WHERE id = _request_id;
END $$;

DROP FUNCTION IF EXISTS public.list_friend_requests(text);
CREATE OR REPLACE FUNCTION public.list_friend_requests(_caller_code text)
RETURNS TABLE(id uuid, from_id uuid, from_username text, to_id uuid, to_username text, status text, direction text, created_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid;
BEGIN
  me := (public._caller(_caller_code)).id;
  RETURN QUERY
  SELECT r.id, r.from_id, af.username, r.to_id, at2.username, r.status,
         CASE WHEN r.from_id = me THEN 'outgoing' ELSE 'incoming' END,
         r.created_at
  FROM public.friend_requests r
  JOIN public.accounts af  ON af.id  = r.from_id
  JOIN public.accounts at2 ON at2.id = r.to_id
  WHERE r.from_id = me OR r.to_id = me
  ORDER BY r.created_at DESC LIMIT 200;
END $$;

CREATE OR REPLACE FUNCTION public.are_friends(_a uuid, _b uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS(
    SELECT 1 FROM public.friend_requests
    WHERE status = 'accepted'
      AND ((from_id = _a AND to_id = _b) OR (from_id = _b AND to_id = _a))
  );
$$;

CREATE OR REPLACE FUNCTION public.send_dm(_caller_code text, _recipient_id uuid, _content text, _gif_url text DEFAULT NULL::text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE caller public.accounts; recip public.accounts; dm_id uuid;
BEGIN
  caller := public._caller(_caller_code);
  SELECT * INTO recip FROM public.accounts WHERE id = _recipient_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'unknown recipient'; END IF;
  IF NOT recip.dms_consent THEN RAISE EXCEPTION 'recipient has DMs off'; END IF;
  IF NOT public.are_friends(caller.id, _recipient_id) THEN
    RAISE EXCEPTION 'must be friends to DM';
  END IF;
  IF _content IS NOT NULL AND length(_content) > 3000 THEN
    RAISE EXCEPTION 'DM too long';
  END IF;
  PERFORM set_config('app.privileged', 'on', true);
  INSERT INTO public.dms(sender_id, sender_username, recipient_id, content, gif_url)
    VALUES (caller.id, caller.username, _recipient_id, _content, _gif_url) RETURNING id INTO dm_id;
  RETURN dm_id;
END $$;

-- Age privacy: strip age from public column-level grants
REVOKE SELECT (age, fingerprint, account_number) ON public.accounts FROM anon, authenticated;

-- search_users: recreate with new return type (drop above)
CREATE OR REPLACE FUNCTION public.search_users(_caller_code text, _q text)
RETURNS TABLE(id uuid, username text, is_creator boolean, is_moderator boolean, ban_count integer, strikes integer, age integer, created_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE caller public.accounts;
BEGIN
  caller := public._caller(_caller_code);
  IF NOT (caller.is_creator OR caller.is_moderator) THEN RAISE EXCEPTION 'unauthorized'; END IF;
  IF _q IS NULL OR length(_q) = 0 THEN
    RETURN QUERY SELECT a.id, a.username, a.is_creator, a.is_moderator, a.ban_count, a.strikes, a.age, a.created_at
      FROM public.accounts a ORDER BY a.created_at DESC LIMIT 30;
  ELSE
    RETURN QUERY SELECT a.id, a.username, a.is_creator, a.is_moderator, a.ban_count, a.strikes, a.age, a.created_at
      FROM public.accounts a WHERE a.username ILIKE '%' || _q || '%'
      ORDER BY a.username ASC LIMIT 50;
  END IF;
END $$;

-- Realtime for friend_requests (safe if already added)
DO $$ BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.friend_requests;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
END $$;
