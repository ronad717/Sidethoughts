-- Allow time capsules to be scheduled up to 100 years in the future.
-- The client offers custom durations in whole-year blocks of 365 days.
CREATE OR REPLACE FUNCTION public.create_time_capsule(_caller_code text, _content text, _deliver_at timestamptz)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE acc public.accounts; new_id uuid;
BEGIN
  acc := public._caller(_caller_code);
  IF NULLIF(trim(_content), '') IS NULL THEN RAISE EXCEPTION 'note is empty'; END IF;
  IF _deliver_at <= now() THEN RAISE EXCEPTION 'deliver date must be in the future'; END IF;
  IF _deliver_at > now() + interval '100 years' THEN RAISE EXCEPTION 'that''s too far out — try within 100 years'; END IF;
  INSERT INTO public.time_capsules(account_id, content, deliver_at) VALUES (acc.id, trim(_content), _deliver_at) RETURNING id INTO new_id;
  RETURN new_id;
END $$;
GRANT EXECUTE ON FUNCTION public.create_time_capsule(text, text, timestamptz) TO anon, authenticated;
