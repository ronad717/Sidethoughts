
-- Lock down ban_appeals and feedback: no public reads; only mods/creator via RPC.
DROP POLICY IF EXISTS appeal_sel ON public.ban_appeals;
CREATE POLICY appeal_sel ON public.ban_appeals FOR SELECT USING (false);

DROP POLICY IF EXISTS fb_sel ON public.feedback;
CREATE POLICY fb_sel ON public.feedback FOR SELECT USING (false);

CREATE OR REPLACE FUNCTION public.list_ban_appeals(_caller_code text)
RETURNS TABLE(id uuid, username text, content text, status text, created_at timestamptz, ban_id uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE caller public.accounts;
BEGIN
  caller := public._caller(_caller_code);
  IF NOT (caller.is_creator OR caller.is_moderator) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  RETURN QUERY SELECT a.id, a.username, a.content, a.status, a.created_at, a.ban_id
    FROM public.ban_appeals a ORDER BY a.created_at DESC LIMIT 50;
END $$;
GRANT EXECUTE ON FUNCTION public.list_ban_appeals(text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.list_feedback(_caller_code text)
RETURNS TABLE(id uuid, username text, content text, created_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE caller public.accounts;
BEGIN
  caller := public._caller(_caller_code);
  IF NOT caller.is_creator THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  RETURN QUERY SELECT f.id, f.username, f.content, f.created_at
    FROM public.feedback f ORDER BY f.created_at DESC LIMIT 100;
END $$;
GRANT EXECUTE ON FUNCTION public.list_feedback(text) TO anon, authenticated;

-- Reaffirm column-level lockdown on accounts sensitive fields.
REVOKE SELECT (age, fingerprint, account_number) ON public.accounts FROM anon, authenticated, public;
