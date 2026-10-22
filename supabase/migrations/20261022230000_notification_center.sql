CREATE OR REPLACE FUNCTION public.list_notification_center(_caller_code text)
RETURNS TABLE(id uuid, content text, created_at timestamptz, read boolean)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE me uuid;
BEGIN
  me := (public._caller(_caller_code)).id;
  RETURN QUERY
    SELECT n.id, n.content, n.created_at, n.read
    FROM public.notifications n
    WHERE n.account_id = me
    ORDER BY n.created_at DESC
    LIMIT 100;
END;
$$;

GRANT EXECUTE ON FUNCTION public.list_notification_center(text) TO anon, authenticated;
