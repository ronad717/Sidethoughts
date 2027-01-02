// Cloudflare version of session.tsx, used on preview builds only (see vite.config.ts).
// Visitors get an identity automatically; only staff sign in, on /staff.
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
// A relative path with the extension reaches the original file for its shared list.
import { STREAK_MILESTONES } from "./session.tsx";
import type { Account, ActiveBan, Streak } from "./session.tsx";

export { STREAK_MILESTONES };
export type { Account, ActiveBan, Streak };

export const API = "https://sidethoughts-api-staging.ronad717.workers.dev";
export const VISITOR = "st_cf_visitor_token";
export const STAFF = "st_cf_staff_token";

const FLAGS = { age: "anon-age-confirmed", blocked: "anon-age-blocked", guide: "anon-guidelines", welcome: "anon-welcome-seen" };
const unsupported = async () => ({ ok: false, error: "Accounts are no longer needed." });

async function identify(): Promise<{ token: string | null; account: any; ban: any }> {
  const staff = localStorage.getItem(STAFF);
  if (staff) {
    const res = await fetch(`${API}/v1/me`, { headers: { Authorization: `Bearer ${staff}` } });
    if (res.ok) return { token: staff, ...(await res.json()) };
    if (res.status !== 401) throw new Error("Could not reach the server");
    localStorage.removeItem(STAFF);
  }
  const saved = localStorage.getItem(VISITOR);
  const res = await fetch(`${API}/v1/visitor`, { method: "POST", headers: saved ? { Authorization: `Bearer ${saved}` } : {} });
  const data = await res.json();
  if (res.status === 403 && data.ban) return { token: null, account: null, ban: data.ban };
  if (!res.ok) throw new Error(data.error ?? "Could not reach the server");
  if (data.token) localStorage.setItem(VISITOR, data.token);
  return { token: data.token ?? saved, account: data.account, ban: data.ban };
}

const Ctx = createContext<any>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<Account | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeBan, setActiveBan] = useState<ActiveBan | null>(null);
  const [streak, setStreak] = useState<Streak | null>(null);
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [flags, setFlags] = useState({ age: false, blocked: false, guide: false, welcome: false });
  const [currentRoom, setCurrentRoom] = useState<string | null>(null);

  const setFlag = (name: keyof typeof FLAGS, value: boolean) => {
    setFlags((f) => ({ ...f, [name]: value }));
    localStorage.setItem(FLAGS[name], value ? "1" : "0");
  };

  const refresh = useCallback(async () => {
    try {
      const me = await identify();
      setToken(me.token);
      setActiveBan(me.account?.is_creator ? null : me.ban);
      const age = localStorage.getItem("st_cf_age");
      setAccount(me.account && {
        account_number: "cloudflare", age: age ? Number(age) : null, dms_consent: false, ban_count: 0, fingerprint: null,
        created_at: "", age_edit_available: false, is_anonymous: false, date_of_birth: null, font_family: null,
        ...me.account,
      });
    } catch {
      // The app still opens; the next check tries again.
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setFlags({
      age: localStorage.getItem(FLAGS.age) === "1", blocked: localStorage.getItem(FLAGS.blocked) === "1",
      guide: localStorage.getItem(FLAGS.guide) === "1", welcome: localStorage.getItem(FLAGS.welcome) === "1",
    });
    setTheme((localStorage.getItem("anon-theme") as "dark" | "light") || "dark");
    void refresh();
    // Picks up new bans and strikes.
    const timer = window.setInterval(() => { if (!document.hidden) void refresh(); }, 60_000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  useEffect(() => {
    document.documentElement.classList.toggle("light", theme === "light");
  }, [theme]);

  // Streak once per visit, then visit time every 5 minutes.
  useEffect(() => {
    if (!token) return;
    const post = (path: string, body: object) => fetch(API + path, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    post("/v1/streak", {}).then((r) => r.json()).then((s) => setStreak({ current: s.current, longest: s.longest })).catch(() => {});
    const sessionId = sessionStorage.getItem("sv-analytics-session-id") ?? crypto.randomUUID();
    sessionStorage.setItem("sv-analytics-session-id", sessionId);
    const visit = () => { post("/v1/visit", { sessionId }).catch(() => {}); };
    visit();
    const timer = window.setInterval(() => { if (!document.hidden) visit(); }, 300_000);
    return () => window.clearInterval(timer);
  }, [token]);

  return (
    <Ctx.Provider value={{
      account, loading, activeBan, streak, theme,
      toggleTheme: () => setTheme((t) => { const next = t === "dark" ? "light" : "dark"; localStorage.setItem("anon-theme", next); return next; }),
      welcomeSeen: flags.welcome, setWelcomeSeen: (v: boolean) => setFlag("welcome", v),
      ageConfirmed: flags.age, setAgeConfirmed: (v: boolean) => setFlag("age", v),
      ageBlocked: flags.blocked, setAgeBlocked: (v: boolean) => setFlag("blocked", v),
      guidelinesAccepted: flags.guide, setGuidelinesAccepted: (v: boolean) => setFlag("guide", v),
      currentRoom, setCurrentRoom, refresh,
      loginWithCode: unsupported, deleteAccount: unsupported, claimAccount: unsupported,
      createAccount: async () => null, logout: async () => {},
    }}>
      {children}
    </Ctx.Provider>
  );
}

export function useSession() {
  const value = useContext(Ctx);
  if (!value) throw new Error("useSession must be inside SessionProvider");
  return value;
}
