
CREATE OR REPLACE FUNCTION public.toggle_reaction(_caller_code text, _message_id uuid, _emoji text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  caller public.accounts;
  cur jsonb;
  new_map jsonb := '{}'::jsonb;
  k text;
  arr jsonb;
  filtered jsonb;
  had_same boolean := false;
  target_arr jsonb;
BEGIN
  caller := public._caller(_caller_code);
  SELECT COALESCE(reactions, '{}'::jsonb) INTO cur FROM public.messages WHERE id = _message_id;
  IF cur IS NULL THEN cur := '{}'::jsonb; END IF;

  -- Rebuild map without caller's id under any emoji; note if caller already had _emoji.
  FOR k IN SELECT jsonb_object_keys(cur) LOOP
    arr := cur -> k;
    SELECT COALESCE(jsonb_agg(v), '[]'::jsonb) INTO filtered
      FROM jsonb_array_elements_text(arr) v WHERE v <> caller.id::text;
    IF (arr - caller.id::text) IS DISTINCT FROM arr THEN
      IF k = _emoji THEN had_same := true; END IF;
    END IF;
    IF jsonb_array_length(filtered) > 0 THEN
      new_map := new_map || jsonb_build_object(k, filtered);
    END IF;
  END LOOP;

  IF _emoji IS NOT NULL AND _emoji <> '' AND NOT had_same THEN
    target_arr := COALESCE(new_map -> _emoji, '[]'::jsonb) || to_jsonb(caller.id::text);
    new_map := new_map || jsonb_build_object(_emoji, target_arr);
  END IF;

  PERFORM set_config('app.privileged', 'on', true);
  UPDATE public.messages SET reactions = new_map WHERE id = _message_id;
END $$;
