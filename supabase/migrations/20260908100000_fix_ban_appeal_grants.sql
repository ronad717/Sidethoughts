-- The ban-appeal RPCs were defined without an explicit GRANT EXECUTE, unlike every other RPC
-- in this project. If this Supabase project has default PUBLIC execute privileges revoked
-- (a common Supabase security hardening setting), these would silently fail with a permission
-- error for anonymous/authenticated callers — which matches "appealing the ban is not working."
-- Explicit grants cost nothing and match this codebase's own established, consistent pattern.
GRANT EXECUTE ON FUNCTION public.submit_ban_appeal(text, uuid, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.list_my_ban_appeals(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.decide_ban_appeal(text, uuid, boolean) TO anon, authenticated;
