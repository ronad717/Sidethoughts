import { createContext, useContext, useEffect, useState, useCallback, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { generateUsername, generateAccountNumber, getFingerprint } from "./anon";
import { toast } from "sonner";

async function fetchVisitorMeta(): Promise<{ ip: string | null; country: string | null }> {
  try {
    const r = await fetch("/api/public/whoami", { cache: "no-store" });
    if (!r.ok) return { ip: null, country: null };
    const j = await r.json() as { ip?: string; country?: string };
    return {
      ip: j.ip && j.ip.length > 0 ? j.ip : null,
      country: j.country && j.country.length > 0 ? j.country : null,
    };
  } catch { return { ip: null, country: null }; }
}

export interface Account {
  id: string;
  account_number: string;
  username: string;
  age: number | null;
  pronouns: string | null;
  dms_consent: boolean;
  is_creator: boolean;
  is_moderator: boolean;
  ban_count: number;
  fingerprint: string | null;
  created_at: string;
  strikes: number;
  text_color: string | null;
  age_edit_available: boolean;
  flair: string | null;
  bio: string | null;
  is_anonymous: boolean;
  date_of_birth: string | null;
  font_family: string | null;
}

export interface Streak {
  current: number;
  longest: number;
}

export const STREAK_MILESTONES: { flair: string; days: number; label: string; blurb: string }[] = [
  { flair: "🌱", days: 3, label: "Sprouting", blurb: "You showed up three days running." },
  { flair: "🔥", days: 7, label: "On Fire", blurb: "A full week — you're a regular now." },
  { flair: "⭐", days: 14, label: "Star Regular", blurb: "Two weeks straight. That's real consistency." },
  { flair: "👑", days: 30, label: "Legend", blurb: "A whole month. You basically run the place." },
  { flair: "💎", days: 60, label: "Diamond", blurb: "60 days. Diamonds are made under pressure — so are you." },
  { flair: "🏆", days: 100, label: "Hall of Fame", blurb: "100 days. Certified Sidethoughts icon." },
  { flair: "🌌", days: 150, label: "Galaxy Brain", blurb: "150 days. You're basically part of the furniture now." },
  { flair: "🐉", days: 365, label: "Mythic", blurb: "A full year. Genuinely legendary — thank you for sticking around." },
];

export interface ActiveBan {
  id: string;
  reason: string;
  banned_by: string | null;
  lift_at: string;
  active: boolean;
  created_at: string;
}

interface SessionCtx {
  account: Account | null;
  loading: boolean;
  activeBan: ActiveBan | null;
  theme: "dark" | "light";
  toggleTheme: () => void;
  welcomeSeen: boolean;
  setWelcomeSeen: (v: boolean) => void;
  ageConfirmed: boolean;
  ageBlocked: boolean;
  setAgeBlocked: (v: boolean) => void;
  setAgeConfirmed: (v: boolean) => void;
  guidelinesAccepted: boolean;
  setGuidelinesAccepted: (v: boolean) => void;
  currentRoom: string | null;
  setCurrentRoom: (r: string | null) => void;
  refresh: () => Promise<void>;
  loginWithCode: (code: string) => Promise<{ ok: boolean; error?: string }>;
  logout: () => Promise<void>;
  createAccount: () => Promise<{ code: string } | null>;
  streak: Streak | null;
  deleteAccount: () => Promise<{ ok: boolean; error?: string }>;
  claimAccount: () => Promise<{ ok: boolean; error?: string }>;
}

const Ctx = createContext<SessionCtx | null>(null);

const LS_ACCT = "anon-account-number";
const LS_AGE = "anon-age-confirmed";
const LS_AGE_BLOCKED = "anon-age-blocked";
const LS_GUIDE = "anon-guidelines";
const LS_THEME = "anon-theme";
const LS_WELCOME = "anon-welcome-seen";

export function SessionProvider({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<Account | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeBan, setActiveBan] = useState<ActiveBan | null>(null);
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [ageConfirmed, setAgeConfirmedState] = useState(false);
  const [ageBlocked, setAgeBlockedState] = useState(false);
  const [guidelinesAccepted, setGuidelinesState] = useState(false);
  const [welcomeSeen, setWelcomeSeenState] = useState(false);
  const [currentRoom, setCurrentRoom] = useState<string | null>(null);
  const [streak, setStreak] = useState<Streak | null>(null);

  const bumpStreak = useCallback(async (code: string) => {
    try {
      const { data } = await supabase.rpc("bump_login_streak", { _caller_code: code });
      const row = Array.isArray(data) && data.length > 0 ? data[0] as { current_streak: number; longest_streak: number; is_new_day: boolean } : null;
      if (!row) return;
      setStreak({ current: row.current_streak, longest: row.longest_streak });
      const milestone = STREAK_MILESTONES.find((m) => m.days === row.current_streak);
      if (row.is_new_day && milestone) {
        toast.success(`${milestone.flair} ${milestone.days}-day streak! You unlocked "${milestone.label}" — equip it any time in Settings.`, { duration: 6000 });
      } else if (row.is_new_day && row.current_streak > 1) {
        toast.message(`🔥 ${row.current_streak}-day streak — keep it going!`);
      }
    } catch { /* streaks are a bonus feature — never block loading the account over this */ }
  }, []);

  // Init from localStorage
  useEffect(() => {
    if (typeof window === "undefined") return;
    setAgeConfirmedState(localStorage.getItem(LS_AGE) === "1");
    setAgeBlockedState(localStorage.getItem(LS_AGE_BLOCKED) === "1");
    setGuidelinesState(localStorage.getItem(LS_GUIDE) === "1");
    setWelcomeSeenState(localStorage.getItem(LS_WELCOME) === "1");
    const t = (localStorage.getItem(LS_THEME) as "dark" | "light") || "dark";
    setTheme(t);
  }, []);

  useEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.classList.toggle("light", theme === "light");
    if (typeof window !== "undefined") localStorage.setItem(LS_THEME, theme);
  }, [theme]);

  const loadAccount = useCallback(async () => {
    setLoading(true);
    if (typeof window === "undefined") { setLoading(false); return; }
    // Wrapping the whole thing in try/finally is deliberate: any unexpected error anywhere in
    // here (a network hiccup, a misconfigured Supabase key, anything) must never leave `loading`
    // stuck true forever — that's exactly what "keeps saying loading and never loads chat"
    // looks like from the outside, and the code below previously had no such guarantee.
    try {
      const code = localStorage.getItem(LS_ACCT);
      if (!code) {
        // Create anonymous ephemeral account (temporary — no code, just for session)
        const fp = getFingerprint();
        const visitorMeta = await fetchVisitorMeta();
        const ip = visitorMeta.ip;
        // Check for fingerprint ban via RPC (bans table is not directly readable)
        const { data: fpBanRows } = await supabase.rpc("check_fingerprint_ban", { _fingerprint: fp });
        const fpBan = Array.isArray(fpBanRows) && fpBanRows.length > 0 ? fpBanRows[0] as ActiveBan : null;
        if (fpBan) setActiveBan(fpBan);
        if (!fpBan && ip) {
          const { data: ipBanRows } = await supabase.rpc("check_ip_ban", { _ip: ip });
          const ipBan = Array.isArray(ipBanRows) && ipBanRows.length > 0 ? ipBanRows[0] as ActiveBan : null;
          if (ipBan) setActiveBan(ipBan);
        }
        // Create ephemeral anon account via RPC
        const username = generateUsername();
        const { data: created, error } = await supabase.rpc("create_anon_account", { _username: username, _fingerprint: fp, _ip: ip ?? undefined });
        const row = Array.isArray(created) && created.length > 0
          ? { is_anonymous: true, bio: null, date_of_birth: null, ...(created[0] as object) } as Account
          : null;
        if (!error && row) {
          localStorage.setItem(LS_ACCT, row.account_number);
          setAccount(row);
          void bumpStreak(row.account_number);
        } else if (error && /device is currently banned/i.test(error.message ?? "")) {
          const b = fpBan ?? {
            id: "device", reason: "Device is currently banned",
            banned_by: "system", lift_at: new Date(Date.now()+3600_000).toISOString(),
            active: true, created_at: new Date().toISOString(),
          };
          setActiveBan(b);
        }
        // else: account creation genuinely failed for some other reason (bad config, the
        // migrations for a newer fix not being deployed yet, etc). We deliberately do NOT
        // retry in a loop here — that risks hammering the database — but loading still ends,
        // so the person sees the normal welcome flow instead of a frozen "loading" screen, and
        // reloading the page will try again.
        return;
      }
      const { data: rows, error: fetchError } = await supabase.rpc("get_account_by_code", { _code: code });
      const data = Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
      if (data) {
        const fp = getFingerprint();
        if (data.fingerprint !== fp) {
          await supabase.rpc("update_fingerprint", { _code: code, _fingerprint: fp });
        }
        const visitorMeta = await fetchVisitorMeta();
        const ip = visitorMeta.ip;
        if (ip) { try { await supabase.rpc("update_ip", { _code: code, _ip: ip }); } catch { /* ignore */ } }
        setAccount({ ...(data as Omit<Account, "account_number">), account_number: code, fingerprint: fp } as Account);
        void bumpStreak(code);
        const { data: banRows } = await supabase.rpc("get_my_active_ban", { _caller_code: code });
        const b = Array.isArray(banRows) && banRows.length > 0 ? banRows[0] as ActiveBan : null;
        if (b && !data.is_creator) setActiveBan(b); else setActiveBan(null);
      } else if (!fetchError) {
        // The RPC succeeded and genuinely found no account for this code — it's actually
        // stale (e.g. the account was deleted), so it's safe to drop it and start fresh.
        localStorage.removeItem(LS_ACCT);
        await loadAccount();
        return;
      } else {
        // The RPC itself failed (network error, temporary outage, misconfiguration) — this is
        // NOT the same as "this code doesn't exist". Previously this branch was unreachable
        // (the error was silently discarded), so any transient failure here would wipe a
        // perfectly valid saved account code and silently replace it with a brand new
        // anonymous one. Now the saved code is left alone so the next successful load can log
        // the person back in, and this attempt just ends without an account rather than
        // corrupting their login.
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadAccount(); }, [loadAccount]);

  // Track one interactive visitor per device fingerprint and a browser-session duration.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const fp = getFingerprint();
    const sessionKey = "sv-analytics-session-id";
    let sessionId = sessionStorage.getItem(sessionKey);
    if (!sessionId) {
      sessionId = crypto.randomUUID();
      sessionStorage.setItem(sessionKey, sessionId);
    }
    const countryKey = "sv-analytics-country";
    const record = async () => {
      const meta = await fetchVisitorMeta();
      if (meta.country) localStorage.setItem(countryKey, meta.country);
      await supabase.rpc("record_visit", { _fingerprint: fp, _country: meta.country });
      await supabase.rpc("heartbeat_site_session", {
        _session_id: sessionId,
        _fingerprint: fp,
        _country: meta.country,
      });
    };
    void record();
    const timer = window.setInterval(() => {
      void supabase.rpc("heartbeat_site_session", {
        _session_id: sessionId,
        _fingerprint: fp,
        _country: localStorage.getItem(countryKey) || null,
      });
    }, 30000);
    return () => window.clearInterval(timer);
  }, []);

  // Realtime: watch for new bans hitting this account or fingerprint
  useEffect(() => {
    if (!account || account.is_creator) return;
    // Direct reads on `bans` are locked down; poll via RPC instead of realtime.
    const code = account.account_number;
    let cancelled = false;
    const tick = async () => {
      const { data } = await supabase.rpc("get_my_active_ban", { _caller_code: code });
      if (cancelled) return;
      const b = Array.isArray(data) && data.length > 0 ? (data[0] as ActiveBan) : null;
      if (b && new Date(b.lift_at).getTime() > Date.now()) {
        setActiveBan(prev => {
          if (!prev || prev.id !== b.id) {
            toast.error("You are currently banned. Reload page to check the reason of ban and appeal it.", { duration: 15000 });
          }
          return b;
        });
      }
    };
    const iv = setInterval(tick, 20000);
    return () => { cancelled = true; clearInterval(iv); };
  }, [account]);

  // Realtime: my own strike count changes
  useEffect(() => {
    if (!account || account.is_creator) return;
    // Direct reads on `accounts` are locked down; poll via RPC for strike changes.
    const code = account.account_number;
    let cancelled = false;
    let lastStrikes = account.strikes ?? 0;
    const tick = async () => {
      const { data } = await supabase.rpc("get_account_by_code", { _code: code });
      if (cancelled) return;
      const row = Array.isArray(data) && data.length > 0 ? data[0] : null;
      if (!row) return;
      const newS = (row as { strikes?: number }).strikes ?? 0;
      if (newS > lastStrikes) {
        toast.warning(`You received a strike. You now have ${newS} strike${newS === 1 ? "" : "s"}. 3 strikes = auto ban.`, { duration: 10000 });
      }
      lastStrikes = newS;
      setAccount(a => a ? ({ ...a, strikes: newS }) : a);
    };
    const iv = setInterval(tick, 20000);
    return () => { cancelled = true; clearInterval(iv); };
  }, [account?.id, account?.is_creator]);

  const setAgeConfirmed = (v: boolean) => {
    setAgeConfirmedState(v);
    if (typeof window !== "undefined") localStorage.setItem(LS_AGE, v ? "1" : "0");
  };
  const setAgeBlocked = (v: boolean) => {
    setAgeBlockedState(v);
    if (typeof window !== "undefined") localStorage.setItem(LS_AGE_BLOCKED, v ? "1" : "0");
  };
  const setGuidelinesAccepted = (v: boolean) => {
    setGuidelinesState(v);
    if (typeof window !== "undefined") localStorage.setItem(LS_GUIDE, v ? "1" : "0");
  };
  const setWelcomeSeen = (v: boolean) => {
    setWelcomeSeenState(v);
    if (typeof window !== "undefined") localStorage.setItem(LS_WELCOME, v ? "1" : "0");
  };

  const loginWithCode = async (code: string) => {
    const trimmed = code.trim();
    if (!/^\d{10,20}$/.test(trimmed)) {
      return { ok: false, error: "Account numbers are 10 digits." };
    }
    const { data: rows } = await supabase.rpc("get_account_by_code", { _code: trimmed });
    if (!rows || (Array.isArray(rows) && rows.length === 0)) return { ok: false, error: "This account does not exist." };
    localStorage.setItem(LS_ACCT, trimmed);
    await loadAccount();
    return { ok: true };
  };

  const logout = async () => {
    localStorage.removeItem(LS_ACCT);
    setAccount(null);
    setStreak(null);
    await loadAccount();
  };

  const deleteAccount = async () => {
    if (!account) return { ok: false, error: "No account to delete." };
    const { error } = await supabase.rpc("delete_account", { _caller_code: account.account_number });
    if (error) return { ok: false, error: error.message };
    localStorage.removeItem(LS_ACCT);
    setAccount(null);
    setStreak(null);
    setActiveBan(null);
    await loadAccount();
    return { ok: true };
  };

  const claimAccount = async () => {
    if (!account) return { ok: false, error: "No account to claim." };
    const { error } = await supabase.rpc("claim_account", { _caller_code: account.account_number });
    if (error) return { ok: false, error: error.message };
    await loadAccount();
    return { ok: true };
  };

  const createAccount = async () => {
    let code = generateAccountNumber();
    // Ensure unique (retry via probe RPC)
    for (let i = 0; i < 5; i++) {
      const { data: rows } = await supabase.rpc("get_account_by_code", { _code: code });
      if (!rows || (Array.isArray(rows) && rows.length === 0)) break;
      code = generateAccountNumber();
    }
    const username = generateUsername();
    const fp = getFingerprint();
    const visitorMeta = await fetchVisitorMeta();
    const { data: created, error } = await supabase.rpc("create_account", { _code: code, _username: username, _fingerprint: fp, _ip: visitorMeta.ip ?? undefined });
    const row = Array.isArray(created) && created.length > 0 ? created[0] as Account : null;
    if (error || !row) {
      if (error && /device is currently banned/i.test(error.message ?? "")) {
        toast.error("This device is currently banned — you can't create a new account.");
      } else if (error) {
        toast.error(error.message);
      }
      return null;
    }
    localStorage.setItem(LS_ACCT, code);
    setAccount(row);
    return { code };
  };

  return (
    <Ctx.Provider value={{
      account, loading, activeBan,
      theme, toggleTheme: () => setTheme(t => t === "dark" ? "light" : "dark"),
      welcomeSeen, setWelcomeSeen,
      ageConfirmed, ageBlocked, setAgeBlocked, setAgeConfirmed,
      guidelinesAccepted, setGuidelinesAccepted,
      currentRoom, setCurrentRoom,
      refresh: loadAccount,
      loginWithCode, logout, createAccount,
      streak, deleteAccount,
      claimAccount,
    }}>
      {children}
    </Ctx.Provider>
  );
}

export function useSession() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useSession must be inside SessionProvider");
  return v;
}