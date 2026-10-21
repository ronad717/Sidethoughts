-- Bug found during a full audit: the client showed a message author's age to mods/creator via
-- `supabase.from("accounts").select("id,age")` directly. But the accounts table's SELECT policy
-- was set to `USING (false)` back in migration 20260712095627 and never re-enabled — so that
-- query has been silently returning zero rows for everyone ever since, meaning the "mods can see
-- age" feature has not actually been working. Direct table reads can't fix this (RLS blocks it
-- for a good reason — accounts data shouldn't be broadly readable), so this adds a proper
-- SECURITY DEFINER RPC instead, the same pattern already used everywhere else sensitive in this
-- project. It also adds each user's current and longest streak, so mods/the creator can see how
-- long someone's been around — genuinely useful moderation context (e.g. distinguishing a brand
-- new account from a long-time regular).
CREATE OR REPLACE FUNCTION public.get_member_details(_caller_code text, _account_ids uuid[])
RETURNS TABLE(id uuid, age integer, current_streak integer, longest_streak integer)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE caller public.accounts;
BEGIN
  caller := public._caller(_caller_code);
  IF NOT (caller.is_creator OR caller.is_moderator) THEN RAISE EXCEPTION 'unauthorized'; END IF;
  RETURN QUERY
    SELECT a.id, a.age, COALESCE(s.current_streak, 0), COALESCE(s.longest_streak, 0)
    FROM public.accounts a
    LEFT JOIN public.login_streaks s ON s.account_id = a.id
    WHERE a.id = ANY(_account_ids);
END $$;
GRANT EXECUTE ON FUNCTION public.get_member_details(text, uuid[]) TO anon, authenticated;

-- search_users (Settings → Search users) also gets streak days, for the same reason.
CREATE OR REPLACE FUNCTION public.search_users(_caller_code text, _q text)
 RETURNS TABLE(id uuid, username text, is_creator boolean, is_moderator boolean, ban_count integer, strikes integer, age integer, created_at timestamp with time zone, age_edit_available boolean, current_streak integer, longest_streak integer)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE caller public.accounts;
BEGIN
  caller := public._caller(_caller_code);
  IF NOT (caller.is_creator OR caller.is_moderator) THEN RAISE EXCEPTION 'unauthorized'; END IF;
  IF _q IS NULL OR length(_q) = 0 THEN
    RETURN QUERY SELECT a.id, a.username, a.is_creator, a.is_moderator, a.ban_count, a.strikes, a.age, a.created_at, a.age_edit_available, COALESCE(s.current_streak, 0), COALESCE(s.longest_streak, 0)
      FROM public.accounts a LEFT JOIN public.login_streaks s ON s.account_id = a.id
      ORDER BY a.created_at DESC LIMIT 30;
  ELSE
    RETURN QUERY SELECT a.id, a.username, a.is_creator, a.is_moderator, a.ban_count, a.strikes, a.age, a.created_at, a.age_edit_available, COALESCE(s.current_streak, 0), COALESCE(s.longest_streak, 0)
      FROM public.accounts a LEFT JOIN public.login_streaks s ON s.account_id = a.id
      WHERE a.username ILIKE '%' || _q || '%'
      ORDER BY a.username ASC LIMIT 50;
  END IF;
END $function$;
GRANT EXECUTE ON FUNCTION public.search_users(text, text) TO anon, authenticated;
