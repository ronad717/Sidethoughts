
CREATE OR REPLACE FUNCTION public.get_site_analytics(_caller_code text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _me public.accounts;
  _result jsonb;
BEGIN
  SELECT * INTO _me FROM public.accounts WHERE account_number = _caller_code;
  IF _me IS NULL OR NOT _me.is_creator THEN
    RAISE EXCEPTION 'not allowed';
  END IF;

  SELECT jsonb_build_object(
    'unique_visitors', (SELECT count(*) FROM public.site_visits),
    'total_visits', (SELECT coalesce(sum(visit_count),0) FROM public.site_visits),
    'visitors_24h', (SELECT count(*) FROM public.site_visits WHERE last_at > now() - interval '24 hours'),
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
    'returning_visitors', (SELECT count(*) FROM public.site_visits WHERE visit_count > 1),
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
END;
$$;

REVOKE ALL ON FUNCTION public.get_site_analytics(text) FROM public;
GRANT EXECUTE ON FUNCTION public.get_site_analytics(text) TO anon, authenticated, service_role;
