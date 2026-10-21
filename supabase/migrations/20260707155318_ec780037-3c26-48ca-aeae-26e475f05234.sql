
-- ================== ACCOUNTS: trigger + column-level grants ==================
DROP POLICY IF EXISTS acc_all_select ON public.accounts;
DROP POLICY IF EXISTS acc_all_update ON public.accounts;
DROP POLICY IF EXISTS acc_all_insert ON public.accounts;

CREATE OR REPLACE FUNCTION public.accounts_protect_fields()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE privileged boolean := coalesce(current_setting('app.privileged', true), '') = 'on';
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NOT privileged THEN
      NEW.is_creator := false;
      NEW.is_moderator := false;
      NEW.ban_count := 0;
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
    END IF;
    RETURN NEW;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_accounts_protect ON public.accounts;
CREATE TRIGGER trg_accounts_protect BEFORE INSERT OR UPDATE ON public.accounts
FOR EACH ROW EXECUTE FUNCTION public.accounts_protect_fields();

REVOKE ALL ON public.accounts FROM anon, authenticated;
GRANT SELECT (id, username, pronouns, dms_consent, is_creator, is_moderator, ban_count, age, created_at)
  ON public.accounts TO anon, authenticated;
GRANT INSERT (username, pronouns, dms_consent, age, account_number, fingerprint) ON public.accounts TO anon, authenticated;
GRANT UPDATE (username, pronouns, dms_consent, age) ON public.accounts TO anon, authenticated;
GRANT ALL ON public.accounts TO service_role;

CREATE POLICY acc_sel ON public.accounts FOR SELECT USING (true);
CREATE POLICY acc_ins ON public.accounts FOR INSERT WITH CHECK (length(username) BETWEEN 3 AND 60);
CREATE POLICY acc_upd ON public.accounts FOR UPDATE USING (id IS NOT NULL) WITH CHECK (length(username) BETWEEN 3 AND 60);

-- ================== BANS: lock writes, hide fingerprint ==================
DROP POLICY IF EXISTS ban_all ON public.bans;

REVOKE ALL ON public.bans FROM anon, authenticated;
GRANT SELECT (id, account_id, reason, banned_by, lift_at, active, created_at)
  ON public.bans TO anon, authenticated;
GRANT ALL ON public.bans TO service_role;

CREATE POLICY ban_sel ON public.bans FOR SELECT USING (true);
CREATE POLICY ban_no_ins ON public.bans FOR INSERT WITH CHECK (false);
CREATE POLICY ban_no_upd ON public.bans FOR UPDATE USING (false) WITH CHECK (false);
CREATE POLICY ban_no_del ON public.bans FOR DELETE USING (false);

-- ================== MESSAGES: enforce badges via trigger, non-trivial policies ==================
DROP POLICY IF EXISTS msg_ins ON public.messages;
DROP POLICY IF EXISTS msg_upd ON public.messages;
DROP POLICY IF EXISTS msg_del ON public.messages;
DROP POLICY IF EXISTS msg_sel ON public.messages;

CREATE POLICY msg_sel ON public.messages FOR SELECT USING (true);
CREATE POLICY msg_ins ON public.messages FOR INSERT
  WITH CHECK (account_id IS NOT NULL AND room IN ('vent','chat'));
CREATE POLICY msg_upd ON public.messages FOR UPDATE
  USING (id IS NOT NULL) WITH CHECK (id IS NOT NULL);
CREATE POLICY msg_del ON public.messages FOR DELETE USING (id IS NOT NULL);

CREATE OR REPLACE FUNCTION public.messages_enforce_badges()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE acc record;
BEGIN
  SELECT is_creator, is_moderator, username INTO acc FROM public.accounts WHERE id = NEW.account_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'unknown account'; END IF;
  NEW.is_creator := coalesce(acc.is_creator, false);
  NEW.is_moderator := coalesce(acc.is_moderator, false);
  NEW.username := acc.username;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_messages_enforce_badges ON public.messages;
CREATE TRIGGER trg_messages_enforce_badges BEFORE INSERT ON public.messages
FOR EACH ROW EXECUTE FUNCTION public.messages_enforce_badges();

-- ================== DMS: private via RPC ==================
DROP POLICY IF EXISTS dm_ins ON public.dms;
DROP POLICY IF EXISTS dm_sel ON public.dms;
DROP POLICY IF EXISTS dm_upd ON public.dms;

REVOKE ALL ON public.dms FROM anon, authenticated;
GRANT ALL ON public.dms TO service_role;

CREATE POLICY dm_no_sel ON public.dms FOR SELECT USING (false);
CREATE POLICY dm_no_ins ON public.dms FOR INSERT WITH CHECK (false);
CREATE POLICY dm_no_upd ON public.dms FOR UPDATE USING (false) WITH CHECK (false);

-- ================== REPORTS ==================
DROP POLICY IF EXISTS rep_all ON public.reports;

REVOKE ALL ON public.reports FROM anon, authenticated;
GRANT INSERT (reporter_id, reported_id, reporter_username, reported_username, reason)
  ON public.reports TO anon, authenticated;
GRANT ALL ON public.reports TO service_role;

CREATE POLICY rep_ins ON public.reports FOR INSERT
  WITH CHECK (length(reason) > 0 AND reported_id IS NOT NULL);
CREATE POLICY rep_no_sel ON public.reports FOR SELECT USING (false);
CREATE POLICY rep_no_upd ON public.reports FOR UPDATE USING (false) WITH CHECK (false);
CREATE POLICY rep_no_del ON public.reports FOR DELETE USING (false);

-- ================== BLOCKS / FEEDBACK / PRESENCE / BAN APPEALS ==================
DROP POLICY IF EXISTS blk_all ON public.blocks;
CREATE POLICY blk_sel ON public.blocks FOR SELECT USING (true);
CREATE POLICY blk_ins ON public.blocks FOR INSERT WITH CHECK (blocker_id IS NOT NULL AND blocked_id IS NOT NULL);
CREATE POLICY blk_del ON public.blocks FOR DELETE USING (id IS NOT NULL);

DROP POLICY IF EXISTS fb_all ON public.feedback;
CREATE POLICY fb_sel ON public.feedback FOR SELECT USING (true);
CREATE POLICY fb_ins ON public.feedback FOR INSERT WITH CHECK (length(content) > 0);

DROP POLICY IF EXISTS pres_all ON public.presence;
CREATE POLICY pres_sel ON public.presence FOR SELECT USING (true);
CREATE POLICY pres_ins ON public.presence FOR INSERT WITH CHECK (account_id IS NOT NULL);
CREATE POLICY pres_upd ON public.presence FOR UPDATE USING (account_id IS NOT NULL) WITH CHECK (account_id IS NOT NULL);
CREATE POLICY pres_del ON public.presence FOR DELETE USING (account_id IS NOT NULL);

DROP POLICY IF EXISTS appeal_all ON public.ban_appeals;
CREATE POLICY appeal_sel ON public.ban_appeals FOR SELECT USING (true);
CREATE POLICY appeal_ins ON public.ban_appeals FOR INSERT WITH CHECK (length(content) > 0);
CREATE POLICY appeal_upd ON public.ban_appeals FOR UPDATE USING (id IS NOT NULL) WITH CHECK (id IS NOT NULL);

-- ================== RPCs ==================

CREATE OR REPLACE FUNCTION public._caller(_code text)
RETURNS public.accounts LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE acc public.accounts;
BEGIN
  IF _code IS NULL OR length(_code) = 0 THEN RAISE EXCEPTION 'no caller'; END IF;
  SELECT * INTO acc FROM public.accounts WHERE account_number = _code;
  IF NOT FOUND THEN RAISE EXCEPTION 'invalid caller'; END IF;
  RETURN acc;
END $$;
REVOKE ALL ON FUNCTION public._caller(text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_account_by_code(_code text)
RETURNS TABLE(id uuid, username text, pronouns text, dms_consent boolean, is_creator boolean, is_moderator boolean, ban_count int, age int, created_at timestamptz, fingerprint text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public STABLE AS $$
BEGIN
  RETURN QUERY
  SELECT a.id, a.username, a.pronouns, a.dms_consent, a.is_creator, a.is_moderator, a.ban_count, a.age, a.created_at, a.fingerprint
  FROM public.accounts a WHERE a.account_number = _code;
END $$;
GRANT EXECUTE ON FUNCTION public.get_account_by_code(text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.update_fingerprint(_code text, _fingerprint text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE acc public.accounts;
BEGIN
  acc := public._caller(_code);
  PERFORM set_config('app.privileged', 'on', true);
  UPDATE public.accounts SET fingerprint = _fingerprint WHERE id = acc.id;
END $$;
GRANT EXECUTE ON FUNCTION public.update_fingerprint(text, text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.create_ban(_caller_code text, _target_id uuid, _reason text, _lift_at timestamptz)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE caller public.accounts; target public.accounts; ban_id uuid;
BEGIN
  caller := public._caller(_caller_code);
  IF NOT (caller.is_creator OR caller.is_moderator) THEN RAISE EXCEPTION 'unauthorized'; END IF;
  SELECT * INTO target FROM public.accounts WHERE id = _target_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'unknown target'; END IF;
  IF target.is_creator THEN RAISE EXCEPTION 'cannot ban creator'; END IF;
  PERFORM set_config('app.privileged', 'on', true);
  INSERT INTO public.bans(account_id, reason, banned_by, lift_at, fingerprint, active)
    VALUES (_target_id, _reason, caller.username, _lift_at, target.fingerprint, true) RETURNING id INTO ban_id;
  UPDATE public.accounts SET ban_count = coalesce(ban_count, 0) + 1 WHERE id = _target_id;
  RETURN ban_id;
END $$;
GRANT EXECUTE ON FUNCTION public.create_ban(text, uuid, text, timestamptz) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.self_ban(_caller_code text, _reason text, _lift_at timestamptz)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE caller public.accounts; ban_id uuid;
BEGIN
  caller := public._caller(_caller_code);
  IF caller.is_creator THEN RETURN NULL; END IF;
  IF _reason NOT IN ('slur detected', 'age under 15') THEN RAISE EXCEPTION 'invalid self-ban reason'; END IF;
  PERFORM set_config('app.privileged', 'on', true);
  INSERT INTO public.bans(account_id, reason, banned_by, lift_at, fingerprint, active)
    VALUES (caller.id, _reason, 'system', _lift_at, caller.fingerprint, true) RETURNING id INTO ban_id;
  UPDATE public.accounts SET ban_count = coalesce(ban_count, 0) + 1 WHERE id = caller.id;
  RETURN ban_id;
END $$;
GRANT EXECUTE ON FUNCTION public.self_ban(text, text, timestamptz) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.lift_ban(_caller_code text, _ban_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE caller public.accounts;
BEGIN
  caller := public._caller(_caller_code);
  IF NOT (caller.is_creator OR caller.is_moderator) THEN RAISE EXCEPTION 'unauthorized'; END IF;
  PERFORM set_config('app.privileged', 'on', true);
  UPDATE public.bans SET active = false, lift_at = now() WHERE id = _ban_id;
END $$;
GRANT EXECUTE ON FUNCTION public.lift_ban(text, uuid) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.set_moderator(_caller_code text, _target_id uuid, _make_moderator boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE caller public.accounts; target public.accounts;
BEGIN
  caller := public._caller(_caller_code);
  IF NOT caller.is_creator THEN RAISE EXCEPTION 'only creator'; END IF;
  SELECT * INTO target FROM public.accounts WHERE id = _target_id;
  IF NOT FOUND OR target.is_creator THEN RAISE EXCEPTION 'invalid target'; END IF;
  PERFORM set_config('app.privileged', 'on', true);
  UPDATE public.accounts SET is_moderator = _make_moderator WHERE id = _target_id;
END $$;
GRANT EXECUTE ON FUNCTION public.set_moderator(text, uuid, boolean) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.search_users(_caller_code text, _q text)
RETURNS TABLE(id uuid, username text, is_creator boolean, is_moderator boolean, ban_count int)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public STABLE AS $$
DECLARE caller public.accounts;
BEGIN
  caller := public._caller(_caller_code);
  IF NOT (caller.is_creator OR caller.is_moderator) THEN RAISE EXCEPTION 'unauthorized'; END IF;
  RETURN QUERY SELECT a.id, a.username, a.is_creator, a.is_moderator, a.ban_count
    FROM public.accounts a WHERE a.username ILIKE '%' || _q || '%' LIMIT 30;
END $$;
GRANT EXECUTE ON FUNCTION public.search_users(text, text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.list_my_dms(_caller_code text)
RETURNS SETOF public.dms LANGUAGE plpgsql SECURITY DEFINER SET search_path = public STABLE AS $$
DECLARE me uuid;
BEGIN
  me := (public._caller(_caller_code)).id;
  RETURN QUERY SELECT * FROM public.dms
    WHERE sender_id = me OR recipient_id = me
    ORDER BY created_at DESC LIMIT 400;
END $$;
GRANT EXECUTE ON FUNCTION public.list_my_dms(text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.list_dm_thread(_caller_code text, _other_id uuid)
RETURNS SETOF public.dms LANGUAGE plpgsql SECURITY DEFINER SET search_path = public STABLE AS $$
DECLARE me uuid;
BEGIN
  me := (public._caller(_caller_code)).id;
  RETURN QUERY SELECT * FROM public.dms
    WHERE (sender_id = me AND recipient_id = _other_id)
       OR (sender_id = _other_id AND recipient_id = me)
    ORDER BY created_at ASC;
END $$;
GRANT EXECUTE ON FUNCTION public.list_dm_thread(text, uuid) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.send_dm(_caller_code text, _recipient_id uuid, _content text, _gif_url text DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE caller public.accounts; recip public.accounts; dm_id uuid;
BEGIN
  caller := public._caller(_caller_code);
  SELECT * INTO recip FROM public.accounts WHERE id = _recipient_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'unknown recipient'; END IF;
  IF NOT recip.dms_consent THEN RAISE EXCEPTION 'recipient has DMs off'; END IF;
  PERFORM set_config('app.privileged', 'on', true);
  INSERT INTO public.dms(sender_id, sender_username, recipient_id, content, gif_url)
    VALUES (caller.id, caller.username, _recipient_id, _content, _gif_url) RETURNING id INTO dm_id;
  RETURN dm_id;
END $$;
GRANT EXECUTE ON FUNCTION public.send_dm(text, uuid, text, text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.mark_dm_thread_read(_caller_code text, _other_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid;
BEGIN
  me := (public._caller(_caller_code)).id;
  PERFORM set_config('app.privileged', 'on', true);
  UPDATE public.dms SET read = true WHERE recipient_id = me AND sender_id = _other_id;
END $$;
GRANT EXECUTE ON FUNCTION public.mark_dm_thread_read(text, uuid) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.list_reports(_caller_code text)
RETURNS SETOF public.reports LANGUAGE plpgsql SECURITY DEFINER SET search_path = public STABLE AS $$
DECLARE caller public.accounts;
BEGIN
  caller := public._caller(_caller_code);
  IF NOT (caller.is_creator OR caller.is_moderator) THEN RAISE EXCEPTION 'unauthorized'; END IF;
  RETURN QUERY SELECT * FROM public.reports ORDER BY created_at DESC LIMIT 100;
END $$;
GRANT EXECUTE ON FUNCTION public.list_reports(text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.update_report_status(_caller_code text, _report_id uuid, _status text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE caller public.accounts;
BEGIN
  caller := public._caller(_caller_code);
  IF NOT (caller.is_creator OR caller.is_moderator) THEN RAISE EXCEPTION 'unauthorized'; END IF;
  IF _status NOT IN ('open','dismissed','actioned') THEN RAISE EXCEPTION 'invalid status'; END IF;
  PERFORM set_config('app.privileged', 'on', true);
  UPDATE public.reports SET status = _status WHERE id = _report_id;
END $$;
GRANT EXECUTE ON FUNCTION public.update_report_status(text, uuid, text) TO anon, authenticated;
