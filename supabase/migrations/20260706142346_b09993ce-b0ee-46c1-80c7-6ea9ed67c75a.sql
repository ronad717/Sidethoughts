
-- Accounts (anonymous — identified by their private account_number)
CREATE TABLE public.accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_number TEXT UNIQUE NOT NULL,
  username TEXT UNIQUE NOT NULL,
  age INT,
  pronouns TEXT,
  dms_consent BOOLEAN NOT NULL DEFAULT false,
  is_creator BOOLEAN NOT NULL DEFAULT false,
  is_moderator BOOLEAN NOT NULL DEFAULT false,
  ban_count INT NOT NULL DEFAULT 0,
  fingerprint TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.accounts TO anon, authenticated;
GRANT ALL ON public.accounts TO service_role;
ALTER TABLE public.accounts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "acc_all_select" ON public.accounts FOR SELECT USING (true);
CREATE POLICY "acc_all_insert" ON public.accounts FOR INSERT WITH CHECK (true);
CREATE POLICY "acc_all_update" ON public.accounts FOR UPDATE USING (true) WITH CHECK (true);

-- Seed creator account
INSERT INTO public.accounts (account_number, username, is_creator, dms_consent)
VALUES ('41770073136469359360', 'creator', true, true)
ON CONFLICT (account_number) DO NOTHING;

-- Messages (room chat)
CREATE TABLE public.messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room TEXT NOT NULL CHECK (room IN ('vent','chat')),
  account_id UUID NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  username TEXT NOT NULL,
  content TEXT,
  gif_url TEXT,
  is_creator BOOLEAN NOT NULL DEFAULT false,
  is_moderator BOOLEAN NOT NULL DEFAULT false,
  reactions JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.messages TO anon, authenticated;
GRANT ALL ON public.messages TO service_role;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "msg_sel" ON public.messages FOR SELECT USING (true);
CREATE POLICY "msg_ins" ON public.messages FOR INSERT WITH CHECK (true);
CREATE POLICY "msg_upd" ON public.messages FOR UPDATE USING (true) WITH CHECK (true);
CREATE POLICY "msg_del" ON public.messages FOR DELETE USING (true);
CREATE INDEX msg_room_created_idx ON public.messages (room, created_at DESC);

-- DMs
CREATE TABLE public.dms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id UUID NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  recipient_id UUID NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  sender_username TEXT NOT NULL,
  content TEXT,
  gif_url TEXT,
  read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.dms TO anon, authenticated;
GRANT ALL ON public.dms TO service_role;
ALTER TABLE public.dms ENABLE ROW LEVEL SECURITY;
CREATE POLICY "dm_sel" ON public.dms FOR SELECT USING (true);
CREATE POLICY "dm_ins" ON public.dms FOR INSERT WITH CHECK (true);
CREATE POLICY "dm_upd" ON public.dms FOR UPDATE USING (true) WITH CHECK (true);
CREATE INDEX dm_participants_idx ON public.dms (sender_id, recipient_id, created_at DESC);

-- Blocks
CREATE TABLE public.blocks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  blocker_id UUID NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  blocked_id UUID NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  blocked_username TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (blocker_id, blocked_id)
);
GRANT SELECT, INSERT, DELETE ON public.blocks TO anon, authenticated;
GRANT ALL ON public.blocks TO service_role;
ALTER TABLE public.blocks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "blk_all" ON public.blocks FOR ALL USING (true) WITH CHECK (true);

-- Reports
CREATE TABLE public.reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id UUID REFERENCES public.accounts(id) ON DELETE SET NULL,
  reported_id UUID REFERENCES public.accounts(id) ON DELETE SET NULL,
  reporter_username TEXT,
  reported_username TEXT,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.reports TO anon, authenticated;
GRANT ALL ON public.reports TO service_role;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY "rep_all" ON public.reports FOR ALL USING (true) WITH CHECK (true);

-- Feedback
CREATE TABLE public.feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID REFERENCES public.accounts(id) ON DELETE SET NULL,
  username TEXT,
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, DELETE ON public.feedback TO anon, authenticated;
GRANT ALL ON public.feedback TO service_role;
ALTER TABLE public.feedback ENABLE ROW LEVEL SECURITY;
CREATE POLICY "fb_all" ON public.feedback FOR ALL USING (true) WITH CHECK (true);

-- Bans
CREATE TABLE public.bans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  fingerprint TEXT,
  reason TEXT NOT NULL,
  banned_by TEXT,
  lift_at TIMESTAMPTZ NOT NULL,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.bans TO anon, authenticated;
GRANT ALL ON public.bans TO service_role;
ALTER TABLE public.bans ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ban_all" ON public.bans FOR ALL USING (true) WITH CHECK (true);
CREATE INDEX ban_account_active_idx ON public.bans (account_id, active);
CREATE INDEX ban_fingerprint_active_idx ON public.bans (fingerprint, active);

-- Ban appeals
CREATE TABLE public.ban_appeals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ban_id UUID REFERENCES public.bans(id) ON DELETE CASCADE,
  account_id UUID REFERENCES public.accounts(id) ON DELETE CASCADE,
  username TEXT,
  content TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ban_appeals TO anon, authenticated;
GRANT ALL ON public.ban_appeals TO service_role;
ALTER TABLE public.ban_appeals ENABLE ROW LEVEL SECURITY;
CREATE POLICY "appeal_all" ON public.ban_appeals FOR ALL USING (true) WITH CHECK (true);

-- Presence (active users per room, last heartbeat)
CREATE TABLE public.presence (
  account_id UUID PRIMARY KEY REFERENCES public.accounts(id) ON DELETE CASCADE,
  room TEXT,
  last_seen TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.presence TO anon, authenticated;
GRANT ALL ON public.presence TO service_role;
ALTER TABLE public.presence ENABLE ROW LEVEL SECURITY;
CREATE POLICY "pres_all" ON public.presence FOR ALL USING (true) WITH CHECK (true);

-- Enable realtime
ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
ALTER PUBLICATION supabase_realtime ADD TABLE public.dms;
ALTER PUBLICATION supabase_realtime ADD TABLE public.bans;
ALTER PUBLICATION supabase_realtime ADD TABLE public.presence;
ALTER PUBLICATION supabase_realtime ADD TABLE public.reports;
ALTER PUBLICATION supabase_realtime ADD TABLE public.feedback;
ALTER PUBLICATION supabase_realtime ADD TABLE public.ban_appeals;
ALTER PUBLICATION supabase_realtime ADD TABLE public.accounts;
