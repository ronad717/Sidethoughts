-- SideThoughts anonymous community posts.
-- All access goes through SECURITY DEFINER RPCs; the account number is never returned to the feed.
CREATE TABLE IF NOT EXISTS public.community_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 1000),
  created_at timestamptz NOT NULL DEFAULT now(),
  hidden_at timestamptz
);
CREATE INDEX IF NOT EXISTS community_posts_created_idx ON public.community_posts(created_at DESC);
ALTER TABLE public.community_posts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS community_posts_no_direct_access ON public.community_posts;
CREATE POLICY community_posts_no_direct_access ON public.community_posts FOR ALL TO public USING (false) WITH CHECK (false);
GRANT ALL ON public.community_posts TO service_role;

CREATE TABLE IF NOT EXISTS public.community_post_reactions (
  post_id uuid NOT NULL REFERENCES public.community_posts(id) ON DELETE CASCADE,
  account_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, account_id)
);
ALTER TABLE public.community_post_reactions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS community_post_reactions_no_direct_access ON public.community_post_reactions;
CREATE POLICY community_post_reactions_no_direct_access ON public.community_post_reactions FOR ALL TO public USING (false) WITH CHECK (false);
GRANT ALL ON public.community_post_reactions TO service_role;

CREATE TABLE IF NOT EXISTS public.community_post_replies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.community_posts(id) ON DELETE CASCADE,
  account_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 500),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS community_post_replies_post_idx ON public.community_post_replies(post_id, created_at);
ALTER TABLE public.community_post_replies ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS community_post_replies_no_direct_access ON public.community_post_replies;
CREATE POLICY community_post_replies_no_direct_access ON public.community_post_replies FOR ALL TO public USING (false) WITH CHECK (false);
GRANT ALL ON public.community_post_replies TO service_role;

CREATE TABLE IF NOT EXISTS public.community_post_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.community_posts(id) ON DELETE CASCADE,
  reporter_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  reason text NOT NULL CHECK (char_length(reason) BETWEEN 1 AND 500),
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  resolved_by uuid REFERENCES public.accounts(id)
);
ALTER TABLE public.community_post_reports ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS community_post_reports_no_direct_access ON public.community_post_reports;
CREATE POLICY community_post_reports_no_direct_access ON public.community_post_reports FOR ALL TO public USING (false) WITH CHECK (false);
GRANT ALL ON public.community_post_reports TO service_role;

CREATE OR REPLACE FUNCTION public.list_community_posts(_caller_code text)
RETURNS TABLE(
  id uuid, body text, created_at timestamptz, support_count bigint,
  reply_count bigint, supported_by_me boolean, replies jsonb
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE caller public.accounts;
BEGIN
  caller := public._caller(_caller_code);
  IF EXISTS (SELECT 1 FROM public.bans b WHERE b.account_id = caller.id AND b.active = true AND b.lift_at > now()) THEN
    RAISE EXCEPTION 'You cannot use posts while banned';
  END IF;
  RETURN QUERY
    SELECT p.id, p.body, p.created_at,
      (SELECT count(*) FROM public.community_post_reactions r WHERE r.post_id = p.id),
      (SELECT count(*) FROM public.community_post_replies r WHERE r.post_id = p.id),
      EXISTS (SELECT 1 FROM public.community_post_reactions r WHERE r.post_id = p.id AND r.account_id = caller.id),
      COALESCE((
        SELECT jsonb_agg(jsonb_build_object('id', q.id, 'body', q.body, 'created_at', q.created_at) ORDER BY q.created_at)
        FROM (SELECT rr.id, rr.body, rr.created_at FROM public.community_post_replies rr WHERE rr.post_id = p.id ORDER BY rr.created_at DESC LIMIT 3) q
      ), '[]'::jsonb)
    FROM public.community_posts p
    WHERE p.hidden_at IS NULL
    ORDER BY p.created_at DESC LIMIT 50;
END $$;
GRANT EXECUTE ON FUNCTION public.list_community_posts(text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.create_community_post(_caller_code text, _body text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE caller public.accounts; clean_body text; new_id uuid; recent_count integer;
BEGIN
  caller := public._caller(_caller_code);
  clean_body := btrim(COALESCE(_body, ''));
  IF EXISTS (SELECT 1 FROM public.bans b WHERE b.account_id = caller.id AND b.active = true AND b.lift_at > now()) THEN RAISE EXCEPTION 'You cannot post while banned'; END IF;
  IF char_length(clean_body) < 1 OR char_length(clean_body) > 1000 THEN RAISE EXCEPTION 'Posts must be between 1 and 1000 characters'; END IF;
  SELECT count(*) INTO recent_count FROM public.community_posts WHERE account_id = caller.id AND created_at > now() - interval '1 minute';
  IF recent_count >= 3 THEN RAISE EXCEPTION 'Please wait a moment before posting again'; END IF;
  INSERT INTO public.community_posts(account_id, body) VALUES (caller.id, clean_body) RETURNING id INTO new_id;
  RETURN new_id;
END $$;
GRANT EXECUTE ON FUNCTION public.create_community_post(text, text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.toggle_community_post_support(_caller_code text, _post_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE caller public.accounts; added boolean;
BEGIN
  caller := public._caller(_caller_code);
  IF EXISTS (SELECT 1 FROM public.bans b WHERE b.account_id = caller.id AND b.active = true AND b.lift_at > now()) THEN RAISE EXCEPTION 'You cannot react while banned'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.community_posts WHERE id = _post_id AND hidden_at IS NULL) THEN RAISE EXCEPTION 'Post not found'; END IF;
  DELETE FROM public.community_post_reactions WHERE post_id = _post_id AND account_id = caller.id;
  IF NOT FOUND THEN
    INSERT INTO public.community_post_reactions(post_id, account_id) VALUES (_post_id, caller.id);
    added := true;
  ELSE
    added := false;
  END IF;
  RETURN added;
END $$;
GRANT EXECUTE ON FUNCTION public.toggle_community_post_support(text, uuid) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.reply_to_community_post(_caller_code text, _post_id uuid, _body text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE caller public.accounts; clean_body text; new_id uuid;
BEGIN
  caller := public._caller(_caller_code);
  clean_body := btrim(COALESCE(_body, ''));
  IF EXISTS (SELECT 1 FROM public.bans b WHERE b.account_id = caller.id AND b.active = true AND b.lift_at > now()) THEN RAISE EXCEPTION 'You cannot reply while banned'; END IF;
  IF char_length(clean_body) < 1 OR char_length(clean_body) > 500 THEN RAISE EXCEPTION 'Replies must be between 1 and 500 characters'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.community_posts WHERE id = _post_id AND hidden_at IS NULL) THEN RAISE EXCEPTION 'Post not found'; END IF;
  INSERT INTO public.community_post_replies(post_id, account_id, body) VALUES (_post_id, caller.id, clean_body) RETURNING id INTO new_id;
  RETURN new_id;
END $$;
GRANT EXECUTE ON FUNCTION public.reply_to_community_post(text, uuid, text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.report_community_post(_caller_code text, _post_id uuid, _reason text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE caller public.accounts; clean_reason text; report_id uuid;
BEGIN
  caller := public._caller(_caller_code);
  clean_reason := btrim(COALESCE(_reason, ''));
  IF char_length(clean_reason) < 1 OR char_length(clean_reason) > 500 THEN RAISE EXCEPTION 'Please enter a report reason'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.community_posts WHERE id = _post_id AND hidden_at IS NULL) THEN RAISE EXCEPTION 'Post not found'; END IF;
  INSERT INTO public.community_post_reports(post_id, reporter_id, reason) VALUES (_post_id, caller.id, clean_reason) RETURNING id INTO report_id;
  RETURN report_id;
END $$;
GRANT EXECUTE ON FUNCTION public.report_community_post(text, uuid, text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.list_community_post_reports(_caller_code text)
RETURNS TABLE(id uuid, post_id uuid, post_body text, reason text, created_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE caller public.accounts;
BEGIN
  caller := public._caller(_caller_code);
  IF NOT (caller.is_creator OR caller.is_moderator) THEN RAISE EXCEPTION 'Not authorized'; END IF;
  RETURN QUERY SELECT r.id, r.post_id, p.body, r.reason, r.created_at
    FROM public.community_post_reports r JOIN public.community_posts p ON p.id = r.post_id
    WHERE r.resolved_at IS NULL ORDER BY r.created_at ASC LIMIT 100;
END $$;
GRANT EXECUTE ON FUNCTION public.list_community_post_reports(text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.moderate_community_post(_caller_code text, _post_id uuid, _hide boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE caller public.accounts;
BEGIN
  caller := public._caller(_caller_code);
  IF NOT (caller.is_creator OR caller.is_moderator) THEN RAISE EXCEPTION 'Not authorized'; END IF;
  UPDATE public.community_posts SET hidden_at = CASE WHEN _hide THEN now() ELSE NULL END WHERE id = _post_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Post not found'; END IF;
  UPDATE public.community_post_reports SET resolved_at = now(), resolved_by = caller.id
    WHERE post_id = _post_id AND resolved_at IS NULL;
END $$;
GRANT EXECUTE ON FUNCTION public.moderate_community_post(text, uuid, boolean) TO anon, authenticated;
