-- Analytics, editable ban reasons, and two-way ban appeals.
ALTER TABLE public.site_visits ADD COLUMN IF NOT EXISTS country text;

CREATE TABLE IF NOT EXISTS public.site_sessions (
  id uuid PRIMARY KEY,
  fingerprint text NOT NULL,
  country text,
  started_at timestamptz NOT NULL DEFAULT now(),
  last_seen timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS site_sessions_last_seen_idx ON public.site_sessions(last_seen);
ALTER TABLE public.site_sessions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS site_sessions_no_direct_access ON public.site_sessions;
CREATE POLICY site_sessions_no_direct_access ON public.site_sessions FOR ALL USING (false) WITH CHECK (false);
GRANT ALL ON public.site_sessions TO service_role;

ALTER TABLE public.ban_appeals ADD COLUMN IF NOT EXISTS moderator_reply text;
ALTER TABLE public.ban_appeals ADD COLUMN IF NOT EXISTS replied_by text;
ALTER TABLE public.ban_appeals ADD COLUMN IF NOT EXISTS replied_at timestamptz;

-- One device fingerprint = one interactive visitor. Each browser session gets its own
-- duration record, so reopening the site does not create another interactive visitor.
DROP FUNCTION IF EXISTS public.record_visit(text);
CREATE OR REPLACE FUNCTION public.record_visit(_fingerprint text, _country text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF _fingerprint IS NULL OR length(_fingerprint) = 0 THEN RETURN; END IF;
  INSERT INTO public.site_visits(fingerprint, country)
    VALUES (_fingerprint, NULLIF(upper(trim(_country)), ''))
  ON CONFLICT (fingerprint) DO UPDATE
    SET visit_count = public.site_visits.visit_count + 1,
        last_at = now(),
        country = COALESCE(NULLIF(upper(trim(_country)), ''), public.site_visits.country);
END $$;

CREATE OR REPLACE FUNCTION public.heartbeat_site_session(
  _session_id uuid, _fingerprint text, _country text DEFAULT NULL
)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF _session_id IS NULL OR _fingerprint IS NULL OR length(_fingerprint) = 0 THEN RETURN; END IF;
  INSERT INTO public.site_sessions(id, fingerprint, country)
    VALUES (_session_id, _fingerprint, NULLIF(upper(trim(_country)), ''))
  ON CONFLICT (id) DO UPDATE
    SET last_seen = now(),
        country = COALESCE(NULLIF(upper(trim(_country)), ''), public.site_sessions.country);
END $$;

CREATE OR REPLACE FUNCTION public.update_ban_reason(
  _caller_code text, _ban_id uuid, _reason text
)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE caller public.accounts; b public.bans;
BEGIN
  caller := public._caller(_caller_code);
  IF NOT (caller.is_creator OR caller.is_moderator) THEN RAISE EXCEPTION 'unauthorized'; END IF;
  IF NULLIF(trim(_reason), '') IS NULL THEN RAISE EXCEPTION 'reason is required'; END IF;
  SELECT * INTO b FROM public.bans WHERE id = _ban_id AND active = true;
  IF NOT FOUND THEN RAISE EXCEPTION 'active ban not found'; END IF;
  IF b.account_id IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM public.accounts a WHERE a.id = b.account_id AND a.is_moderator AND NOT caller.is_creator)
      THEN RAISE EXCEPTION 'only the creator can edit a moderator ban'; END IF;
  END IF;
  PERFORM set_config('app.privileged', 'on', true);
  UPDATE public.bans SET reason = trim(_reason) WHERE id = _ban_id;
END $$;

CREATE OR REPLACE FUNCTION public.list_my_ban_appeals(_caller_code text)
RETURNS TABLE(
  id uuid, ban_id uuid, content text, status text,
  moderator_reply text, replied_by text, replied_at timestamptz, created_at timestamptz
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE me public.accounts;
BEGIN
  me := public._caller(_caller_code);
  RETURN QUERY
    SELECT ba.id, ba.ban_id, ba.content, ba.status, ba.moderator_reply,
           ba.replied_by, ba.replied_at, ba.created_at
    FROM public.ban_appeals ba
    WHERE ba.account_id = me.id
    ORDER BY ba.created_at DESC;
END $$;

CREATE OR REPLACE FUNCTION public.reply_ban_appeal(
  _caller_code text, _appeal_id uuid, _reply text
)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE caller public.accounts; target uuid;
BEGIN
  caller := public._caller(_caller_code);
  IF NOT (caller.is_creator OR caller.is_moderator) THEN RAISE EXCEPTION 'unauthorized'; END IF;
  IF NULLIF(trim(_reply), '') IS NULL THEN RAISE EXCEPTION 'reply is required'; END IF;
  SELECT account_id INTO target FROM public.ban_appeals WHERE id = _appeal_id;
  IF target IS NULL THEN RAISE EXCEPTION 'appeal not found'; END IF;
  PERFORM set_config('app.privileged', 'on', true);
  UPDATE public.ban_appeals
    SET moderator_reply = trim(_reply), replied_by = caller.username, replied_at = now()
    WHERE id = _appeal_id;
  INSERT INTO public.notifications(account_id, content)
    VALUES (target, 'A moderator replied to your ban appeal. Open the ban screen to read the reply.');
END $$;

CREATE OR REPLACE FUNCTION public.decide_ban_appeal(
  _caller_code text, _appeal_id uuid, _approve boolean
)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE caller public.accounts; ban_ref uuid; tgt uuid;
BEGIN
  caller := public._caller(_caller_code);
  IF NOT (caller.is_creator OR caller.is_moderator) THEN RAISE EXCEPTION 'unauthorized'; END IF;
  SELECT ban_id INTO ban_ref FROM public.ban_appeals WHERE id = _appeal_id;
  PERFORM set_config('app.privileged', 'on', true);
  UPDATE public.ban_appeals
    SET status = CASE WHEN _approve THEN 'approved' ELSE 'denied' END,
        moderator_reply = COALESCE(moderator_reply, CASE WHEN _approve THEN 'Your appeal was approved. The ban has been lifted.' ELSE 'Your appeal was denied. The ban remains active.' END),
        replied_by = COALESCE(replied_by, caller.username),
        replied_at = COALESCE(replied_at, now())
    WHERE id = _appeal_id;
  IF _approve AND ban_ref IS NOT NULL THEN
    SELECT account_id INTO tgt FROM public.bans WHERE id = ban_ref;
    UPDATE public.bans SET active = false, lift_at = now() WHERE id = ban_ref;
    IF tgt IS NOT NULL THEN UPDATE public.accounts SET strikes = 0 WHERE id = tgt; END IF;
  ELSE
    SELECT account_id INTO tgt FROM public.ban_appeals WHERE id = _appeal_id;
  END IF;
  IF tgt IS NOT NULL THEN
    INSERT INTO public.notifications(account_id, content)
      VALUES (tgt, CASE WHEN _approve
        THEN 'Your ban appeal was approved and your ban was lifted.'
        ELSE 'Your ban appeal was denied. The ban remains active.' END);
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.get_site_analytics(_caller_code text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE _me public.accounts; _result jsonb;
BEGIN
  SELECT * INTO _me FROM public.accounts WHERE account_number = _caller_code;
  IF _me IS NULL OR NOT _me.is_creator THEN RAISE EXCEPTION 'not allowed'; END IF;

  SELECT jsonb_build_object(
    'interactive_visitors', (SELECT count(*) FROM public.site_visits),
    'unique_visitors', (SELECT count(*) FROM public.site_visits),
    'total_visits', (SELECT coalesce(sum(visit_count),0) FROM public.site_visits),
    'visitors_24h', (SELECT count(*) FROM public.site_visits WHERE last_at > now() - interval '24 hours'),
    'returning_visitors', (SELECT count(*) FROM public.site_visits WHERE visit_count > 1),
    'average_time_seconds', COALESCE((
      SELECT avg(EXTRACT(EPOCH FROM (LEAST(last_seen, started_at + interval '2 hours') - started_at)))
      FROM public.site_sessions
      WHERE last_seen > started_at
    ), 0),
    'total_accounts', (SELECT count(*) FROM public.accounts),
    'accounts_24h', (SELECT count(*) FROM public.accounts WHERE created_at > now() - interval '24 hours'),
    'accounts_7d', (SELECT count(*) FROM public.accounts WHERE created_at > now() - interval '7 days'),
    'total_messages', (SELECT count(*) FROM public.messages),
    'messages_24h', (SELECT count(*) FROM public.messages WHERE created_at > now() - interval '24 hours'),
    'messages_vent', (SELECT count(*) FROM public.messages WHERE room = 'vent'),
    'messages_chat', (SELECT count(*) FROM public.messages WHERE room = 'chat'),
    'total_dms', (SELECT count(*) FROM public.dms),
    'online_now', (SELECT count(*) FROM public.presence WHERE last_seen > now() - interval '60 seconds'),
    'active_bans', (SELECT count(*) FROM public.bans WHERE active AND lift_at > now()),
    'open_reports', (SELECT count(*) FROM public.reports WHERE status = 'open'),
    'pending_appeals', (SELECT count(*) FROM public.ban_appeals WHERE status = 'pending' AND NOT archived),
    'feedback_total', (SELECT count(*) FROM public.feedback),
    'countries', (
      SELECT coalesce(jsonb_agg(jsonb_build_object('country', country, 'visitors', visitors) ORDER BY visitors DESC), '[]'::jsonb)
      FROM (
        SELECT COALESCE(NULLIF(country,''), 'Unknown') country, count(*)::int visitors
        FROM public.site_visits GROUP BY 1
      ) c
    ),
    'daily', (
      SELECT coalesce(jsonb_agg(jsonb_build_object(
        'day', to_char(d.day, 'YYYY-MM-DD'),
        'visitors', (SELECT count(*) FROM public.site_visits sv WHERE sv.first_at::date = d.day),
        'accounts', (SELECT count(*) FROM public.accounts a WHERE a.created_at::date = d.day),
        'messages', (SELECT count(*) FROM public.messages m WHERE m.created_at::date = d.day)
      ) ORDER BY d.day), '[]'::jsonb)
      FROM generate_series((now() - interval '13 days')::date, now()::date, interval '1 day') AS d(day)
    )
  ) INTO _result;
  RETURN _result;
END $$;


CREATE OR REPLACE FUNCTION public.list_ban_appeals(_caller_code text)
RETURNS TABLE(
  id uuid, username text, content text, status text, created_at timestamptz,
  ban_id uuid, moderator_reply text
)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE caller public.accounts;
BEGIN
  caller := public._caller(_caller_code);
  IF NOT (caller.is_creator OR caller.is_moderator) THEN RAISE EXCEPTION 'Not authorized'; END IF;
  RETURN QUERY
    SELECT a.id, a.username, a.content, a.status, a.created_at, a.ban_id, a.moderator_reply
    FROM public.ban_appeals a
    ORDER BY a.created_at DESC LIMIT 50;
END $$;
GRANT EXECUTE ON FUNCTION public.list_ban_appeals(text) TO anon, authenticated;
