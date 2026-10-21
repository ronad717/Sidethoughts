-- send_mod_message: SECURITY DEFINER RPC so mod-chat inserts don't rely on
-- INSERT ... RETURNING interacting with the SELECT policy that hides room='mod'.
CREATE OR REPLACE FUNCTION public.send_mod_message(
  _caller_code text,
  _content text,
  _gif_url text,
  _reply_to_id uuid,
  _reply_username text,
  _reply_snippet text
) RETURNS public.messages
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  caller public.accounts;
  row public.messages;
BEGIN
  caller := public._caller(_caller_code);
  IF NOT (caller.is_creator OR caller.is_moderator) THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;
  INSERT INTO public.messages (
    room, account_id, username, content, gif_url, is_creator, is_moderator,
    reactions, reply_to_id, reply_username, reply_snippet, text_color, pronouns
  ) VALUES (
    'mod', caller.id, caller.username, _content, _gif_url, caller.is_creator, caller.is_moderator,
    '{}'::jsonb, _reply_to_id, _reply_username, _reply_snippet, caller.text_color, caller.pronouns
  ) RETURNING * INTO row;
  RETURN row;
END $$;
GRANT EXECUTE ON FUNCTION public.send_mod_message(text, text, text, uuid, text, text) TO anon, authenticated;
