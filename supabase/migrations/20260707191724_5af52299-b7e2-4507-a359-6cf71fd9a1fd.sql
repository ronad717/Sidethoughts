
-- ===== accounts: strikes + text_color =====
ALTER TABLE public.accounts ADD COLUMN IF NOT EXISTS strikes int NOT NULL DEFAULT 0;
ALTER TABLE public.accounts ADD COLUMN IF NOT EXISTS text_color text;

GRANT SELECT (id, username, pronouns, dms_consent, is_creator, is_moderator, ban_count, age, created_at, strikes, text_color)
  ON public.accounts TO anon, authenticated;
GRANT UPDATE (username, pronouns, dms_consent, age, text_color) ON public.accounts TO anon, authenticated;

-- Update protect trigger to also protect strikes
CREATE OR REPLACE FUNCTION public.accounts_protect_fields()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE privileged boolean := coalesce(current_setting('app.privileged', true), '') = 'on';
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NOT privileged THEN
      NEW.is_creator := false;
      NEW.is_moderator := false;
      NEW.ban_count := 0;
      NEW.strikes := 0;
    END IF;
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF NOT privileged THEN
      NEW.is_creator := OLD.is_creator;
      NEW.is_moderator := OLD.is_moderator;
      NEW.account_number := OLD.account_number;
      NEW.ban_count := OLD.ban_count;
      NEW.fingerprint := OLD.fingerprint;
      NEW.strikes := OLD.strikes;
    END IF;
    RETURN NEW;
  END IF;
  RETURN NEW;
END $$;

-- ===== Fingerprint ban-evasion block on new account creation =====
CREATE OR REPLACE FUNCTION public.accounts_block_banned_fp()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.fingerprint IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.bans
      WHERE fingerprint = NEW.fingerprint AND active = true AND lift_at > now()
  ) THEN
    RAISE EXCEPTION 'device is currently banned' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_accounts_block_banned_fp ON public.accounts;
CREATE TRIGGER trg_accounts_block_banned_fp BEFORE INSERT ON public.accounts
FOR EACH ROW EXECUTE FUNCTION public.accounts_block_banned_fp();

-- ===== messages: reply + color + mod room =====
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS reply_to_id uuid;
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS reply_snippet text;
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS reply_username text;
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS text_color text;

DROP POLICY IF EXISTS msg_ins ON public.messages;
CREATE POLICY msg_ins ON public.messages FOR INSERT
  WITH CHECK (
    account_id IS NOT NULL
    AND room IN ('vent','chat','mod')
    AND (
      room <> 'mod'
      OR EXISTS (
        SELECT 1 FROM public.accounts a
          WHERE a.id = account_id AND (a.is_creator OR a.is_moderator)
      )
    )
  );

-- Mod room read gate: block anon/auth from SELECT-ing mod messages
DROP POLICY IF EXISTS msg_sel ON public.messages;
CREATE POLICY msg_sel ON public.messages FOR SELECT USING (room IN ('vent','chat'));

-- SECURITY DEFINER RPC to read mod room (mods + creator only)
CREATE OR REPLACE FUNCTION public.list_mod_messages(_caller_code text)
RETURNS SETOF public.messages LANGUAGE plpgsql SECURITY DEFINER SET search_path = public STABLE AS $$
DECLARE caller public.accounts;
BEGIN
  caller := public._caller(_caller_code);
  IF NOT (caller.is_creator OR caller.is_moderator) THEN RAISE EXCEPTION 'unauthorized'; END IF;
  RETURN QUERY SELECT * FROM public.messages WHERE room = 'mod'
    ORDER BY created_at DESC LIMIT 35;
END $$;
GRANT EXECUTE ON FUNCTION public.list_mod_messages(text) TO anon, authenticated;

-- ===== ban_appeals: archived flag =====
ALTER TABLE public.ban_appeals ADD COLUMN IF NOT EXISTS archived boolean NOT NULL DEFAULT false;

-- ===== Update get_account_by_code to include strikes + text_color =====
DROP FUNCTION IF EXISTS public.get_account_by_code(text);
CREATE OR REPLACE FUNCTION public.get_account_by_code(_code text)
RETURNS TABLE(id uuid, username text, pronouns text, dms_consent boolean, is_creator boolean, is_moderator boolean, ban_count int, age int, created_at timestamptz, fingerprint text, strikes int, text_color text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public STABLE AS $$
BEGIN
  RETURN QUERY
  SELECT a.id, a.username, a.pronouns, a.dms_consent, a.is_creator, a.is_moderator, a.ban_count, a.age, a.created_at, a.fingerprint, a.strikes, a.text_color
  FROM public.accounts a WHERE a.account_number = _code;
END $$;
GRANT EXECUTE ON FUNCTION public.get_account_by_code(text) TO anon, authenticated;

-- ===== Update search_users to include strikes =====
DROP FUNCTION IF EXISTS public.search_users(text, text);
CREATE OR REPLACE FUNCTION public.search_users(_caller_code text, _q text)
RETURNS TABLE(id uuid, username text, is_creator boolean, is_moderator boolean, ban_count int, strikes int)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public STABLE AS $$
DECLARE caller public.accounts;
BEGIN
  caller := public._caller(_caller_code);
  IF NOT (caller.is_creator OR caller.is_moderator) THEN RAISE EXCEPTION 'unauthorized'; END IF;
  IF _q IS NULL OR length(_q) = 0 THEN
    RETURN QUERY SELECT a.id, a.username, a.is_creator, a.is_moderator, a.ban_count, a.strikes
      FROM public.accounts a ORDER BY a.created_at DESC LIMIT 30;
  ELSE
    RETURN QUERY SELECT a.id, a.username, a.is_creator, a.is_moderator, a.ban_count, a.strikes
      FROM public.accounts a WHERE a.username ILIKE '%' || _q || '%'
      ORDER BY a.username ASC LIMIT 50;
  END IF;
END $$;
GRANT EXECUTE ON FUNCTION public.search_users(text, text) TO anon, authenticated;

-- ===== add_strike RPC =====
CREATE OR REPLACE FUNCTION public.add_strike(_caller_code text, _target_id uuid)
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE caller public.accounts; target public.accounts; new_count int;
BEGIN
  caller := public._caller(_caller_code);
  IF NOT (caller.is_creator OR caller.is_moderator) THEN RAISE EXCEPTION 'unauthorized'; END IF;
  SELECT * INTO target FROM public.accounts WHERE id = _target_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'unknown target'; END IF;
  IF target.is_creator THEN RAISE EXCEPTION 'cannot strike creator'; END IF;
  PERFORM set_config('app.privileged', 'on', true);
  UPDATE public.accounts SET strikes = coalesce(strikes,0) + 1 WHERE id = _target_id
    RETURNING strikes INTO new_count;
  RETURN new_count;
END $$;
GRANT EXECUTE ON FUNCTION public.add_strike(text, uuid) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.reset_strikes(_caller_code text, _target_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE caller public.accounts;
BEGIN
  caller := public._caller(_caller_code);
  IF NOT (caller.is_creator OR caller.is_moderator) THEN RAISE EXCEPTION 'unauthorized'; END IF;
  PERFORM set_config('app.privileged', 'on', true);
  UPDATE public.accounts SET strikes = 0 WHERE id = _target_id;
END $$;
GRANT EXECUTE ON FUNCTION public.reset_strikes(text, uuid) TO anon, authenticated;

-- ===== site_settings + RPC =====
CREATE TABLE IF NOT EXISTS public.site_settings (
  id int PRIMARY KEY DEFAULT 1,
  announcement text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT site_singleton CHECK (id = 1)
);
INSERT INTO public.site_settings(id, announcement) VALUES (1, '') ON CONFLICT (id) DO NOTHING;

GRANT SELECT ON public.site_settings TO anon, authenticated;
GRANT ALL ON public.site_settings TO service_role;

ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ss_sel ON public.site_settings;
DROP POLICY IF EXISTS ss_no_ins ON public.site_settings;
DROP POLICY IF EXISTS ss_no_upd ON public.site_settings;
CREATE POLICY ss_sel ON public.site_settings FOR SELECT USING (true);
CREATE POLICY ss_no_ins ON public.site_settings FOR INSERT WITH CHECK (false);
CREATE POLICY ss_no_upd ON public.site_settings FOR UPDATE USING (false) WITH CHECK (false);

CREATE OR REPLACE FUNCTION public.update_site_announcement(_caller_code text, _text text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE caller public.accounts;
BEGIN
  caller := public._caller(_caller_code);
  IF NOT caller.is_creator THEN RAISE EXCEPTION 'only creator'; END IF;
  UPDATE public.site_settings SET announcement = _text, updated_at = now() WHERE id = 1;
END $$;
GRANT EXECUTE ON FUNCTION public.update_site_announcement(text, text) TO anon, authenticated;

-- ===== ban appeal archive helpers =====
CREATE OR REPLACE FUNCTION public.archive_ban_appeal(_caller_code text, _appeal_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE caller public.accounts;
BEGIN
  caller := public._caller(_caller_code);
  IF NOT (caller.is_creator OR caller.is_moderator) THEN RAISE EXCEPTION 'unauthorized'; END IF;
  UPDATE public.ban_appeals SET archived = true WHERE id = _appeal_id;
END $$;
GRANT EXECUTE ON FUNCTION public.archive_ban_appeal(text, uuid) TO anon, authenticated;

-- ===== realtime =====
ALTER PUBLICATION supabase_realtime ADD TABLE public.site_settings;
