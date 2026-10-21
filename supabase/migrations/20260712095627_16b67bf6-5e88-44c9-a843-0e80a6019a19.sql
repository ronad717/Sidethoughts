
DROP POLICY IF EXISTS acc_sel ON public.accounts;
CREATE POLICY acc_sel ON public.accounts FOR SELECT USING (false);

DROP POLICY IF EXISTS ban_sel ON public.bans;
CREATE POLICY ban_sel ON public.bans FOR SELECT USING (false);

ALTER PUBLICATION supabase_realtime DROP TABLE public.accounts;
ALTER PUBLICATION supabase_realtime DROP TABLE public.bans;
