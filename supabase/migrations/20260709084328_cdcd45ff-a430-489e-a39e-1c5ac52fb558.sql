
CREATE OR REPLACE FUNCTION public.unblock_user(_caller_code text, _block_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE caller public.accounts;
BEGIN
  caller := public._caller(_caller_code);
  DELETE FROM public.blocks WHERE id = _block_id AND blocker_id = caller.id;
END $$;

CREATE OR REPLACE FUNCTION public.decide_ban_appeal(_caller_code text, _appeal_id uuid, _approve boolean)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE caller public.accounts; ban_ref uuid;
BEGIN
  caller := public._caller(_caller_code);
  IF NOT (caller.is_creator OR caller.is_moderator) THEN RAISE EXCEPTION 'unauthorized'; END IF;
  SELECT ban_id INTO ban_ref FROM public.ban_appeals WHERE id = _appeal_id;
  UPDATE public.ban_appeals
    SET status = CASE WHEN _approve THEN 'approved' ELSE 'denied' END
    WHERE id = _appeal_id;
  IF _approve AND ban_ref IS NOT NULL THEN
    PERFORM set_config('app.privileged', 'on', true);
    UPDATE public.bans SET active = false, lift_at = now() WHERE id = ban_ref;
  END IF;
END $$;
