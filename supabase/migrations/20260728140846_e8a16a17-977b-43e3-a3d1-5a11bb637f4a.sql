DROP POLICY IF EXISTS ss_sel ON public.site_settings;
CREATE POLICY ss_no_sel ON public.site_settings FOR SELECT USING (false);

CREATE OR REPLACE FUNCTION public.get_site_announcement()
RETURNS text
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$ SELECT COALESCE((SELECT announcement FROM public.site_settings WHERE id = 1), '') $$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'site_settings'
  ) THEN
    EXECUTE 'ALTER PUBLICATION supabase_realtime DROP TABLE public.site_settings';
  END IF;
END $$;