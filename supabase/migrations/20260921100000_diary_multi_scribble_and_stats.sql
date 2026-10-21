-- Diary scribbles: was a single overwritable canvas per entry, now a gallery of pages — the
-- creator specifically asked to be able to scribble across multiple pages, not just one.
ALTER TABLE public.diary_entries ADD COLUMN IF NOT EXISTS scribbles jsonb NOT NULL DEFAULT '[]'::jsonb;
-- Carry forward anyone's existing single scribble as the first page of their new gallery.
UPDATE public.diary_entries
SET scribbles = jsonb_build_array(scribble_data_url)
WHERE scribble_data_url IS NOT NULL AND jsonb_array_length(scribbles) = 0;

CREATE OR REPLACE FUNCTION public.save_diary_entry(
  _caller_code text, _entry_date date, _content text, _stickers jsonb, _scribbles jsonb, _accent_color text, _mood text DEFAULT NULL
)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me public.accounts; total_len int;
BEGIN
  me := public._caller(_caller_code);
  SELECT sum(length(elem #>> '{}')) INTO total_len FROM jsonb_array_elements(coalesce(_scribbles, '[]'::jsonb)) elem;
  IF total_len IS NOT NULL AND total_len > 3000000 THEN
    RAISE EXCEPTION 'too many/too large scribbles for one page';
  END IF;
  PERFORM set_config('app.privileged', 'on', true);
  INSERT INTO public.diary_entries(account_id, entry_date, content, stickers, scribbles, accent_color, mood, updated_at)
    VALUES (me.id, _entry_date, coalesce(_content, ''), coalesce(_stickers, '[]'::jsonb), coalesce(_scribbles, '[]'::jsonb), _accent_color, _mood, now())
  ON CONFLICT (account_id, entry_date) DO UPDATE SET
    content = coalesce(_content, ''), stickers = coalesce(_stickers, '[]'::jsonb),
    scribbles = coalesce(_scribbles, '[]'::jsonb), accent_color = _accent_color,
    mood = COALESCE(_mood, public.diary_entries.mood), updated_at = now();
END $$;
GRANT EXECUTE ON FUNCTION public.save_diary_entry(text, date, text, jsonb, jsonb, text, text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_diary_entry(_caller_code text, _entry_date date)
RETURNS TABLE(content text, stickers jsonb, scribbles jsonb, accent_color text, mood text, updated_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE me public.accounts;
BEGIN
  me := public._caller(_caller_code);
  RETURN QUERY SELECT d.content, d.stickers, d.scribbles, d.accent_color, d.mood, d.updated_at
    FROM public.diary_entries d WHERE d.account_id = me.id AND d.entry_date = _entry_date;
END $$;
GRANT EXECUTE ON FUNCTION public.get_diary_entry(text, date) TO anon, authenticated;

-- ============================================================================
-- Site analytics: diary usage folded into the main analytics call, as an aggregate count only.
-- Deliberately no field here ever exposes entry content, account IDs, or which specific person
-- wrote what — just how many distinct accounts have at least one non-empty diary entry, so
-- there's no way to read anyone's diary through analytics even by accident.
-- ============================================================================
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
    'diary_accounts_with_entries', (SELECT count(DISTINCT account_id) FROM public.diary_entries WHERE length(content) > 0),
    'diary_entries_total', (SELECT count(*) FROM public.diary_entries WHERE length(content) > 0),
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
GRANT EXECUTE ON FUNCTION public.get_site_analytics(text) TO anon, authenticated;
