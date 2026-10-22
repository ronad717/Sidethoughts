-- Allow the creator who published a feature poll to delete it.
-- Related options and votes are removed through ON DELETE CASCADE.
CREATE OR REPLACE FUNCTION public.delete_feature_poll(_caller_code text, _poll_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  caller public.accounts;
BEGIN
  caller := public._caller(_caller_code);

  IF NOT caller.is_creator THEN
    RAISE EXCEPTION 'Only the creator can delete feature polls';
  END IF;

  DELETE FROM public.feature_polls
  WHERE id = _poll_id
    AND creator_id = caller.id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Poll not found or you do not have permission to delete it';
  END IF;
END
$$;

GRANT EXECUTE ON FUNCTION public.delete_feature_poll(text, uuid) TO anon, authenticated;
