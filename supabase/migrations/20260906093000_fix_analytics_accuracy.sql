-- Two real accuracy fixes to site analytics:
-- 1. "Interactive visitors" was computed identically to "unique visitors" (both just counted
--    tracked fingerprints) — it didn't actually measure interaction at all. It now counts
--    distinct accounts that have sent at least one message or DM, a real engagement signal.
-- 2. The vent/chat message breakdown silently stopped summing to the total once custom
--    chatrooms existed (their messages weren't counted anywhere). Added messages_other so the
--    breakdown is complete again; mod-room messages stay excluded from public engagement
--    stats, matching the existing behavior before this fix.
CREATE OR REPLACE FUNCTION public.get_site_analytics(_caller_code text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE _me public.accounts; _result jsonb;
BEGIN
  SELECT * INTO _me FROM public.accounts WHERE account_number = _caller_code;
  IF _me IS NULL OR NOT _me.is_creator THEN RAISE EXCEPTION 'not allowed'; END IF;

  SELECT jsonb_build_object(
    'interactive_visitors', (
      SELECT count(DISTINCT account_id) FROM (
        SELECT account_id FROM public.messages
        UNION
        SELECT sender_id AS account_id FROM public.dms
      ) x
    ),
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
    'messages_other', (SELECT count(*) FROM public.messages WHERE room NOT IN ('vent', 'chat', 'mod')),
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
