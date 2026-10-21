-- Lock down presence SELECT: no direct reads. Room counts exposed via SECURITY DEFINER RPC.
DROP POLICY IF EXISTS "presence_select" ON public.presence;
DROP POLICY IF EXISTS "presence_sel" ON public.presence;
DROP POLICY IF EXISTS "Presence is viewable by everyone" ON public.presence;
DROP POLICY IF EXISTS "presence select all" ON public.presence;

-- Replace with locked-down policy (denies all direct SELECTs; RPC below runs as definer)
CREATE POLICY "presence_no_direct_select" ON public.presence FOR SELECT USING (false);

CREATE OR REPLACE FUNCTION public.get_room_counts()
RETURNS TABLE(room text, count integer)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.room, count(*)::int
  FROM public.presence p
  WHERE p.last_seen >= now() - interval '45 seconds'
    AND p.room IN ('vent','chat')
  GROUP BY p.room;
$$;

GRANT EXECUTE ON FUNCTION public.get_room_counts() TO anon, authenticated;