// Settings and top bar calls (preview builds only). Anything not listed here falls through to
// supabase-cf.ts, which covers the other connected screens.
import { supabase as screens } from "./supabase-cf";
import { API, STAFF, VISITOR } from "./session-cf";

type Row = any;
type Result = { data: any; error: { message: string } | null };

const done = (data: any = null): Result => ({ data, error: null });
const fail = (message: string): Result => ({ data: null, error: { message } });
const cache = new Map<string, { at: number; result: Result }>();

// `ttl` reuses an answer for that many seconds, so frequent screen timers cost few requests.
async function call(path: string, method = "GET", body?: object, ttl = 0): Promise<Result> {
  const token = localStorage.getItem(STAFF) ?? localStorage.getItem(VISITOR);
  const key = `${token} ${path}`;
  const hit = cache.get(key);
  if (method === "GET" && hit && Date.now() - hit.at < ttl * 1000) return hit.result;
  try {
    const res = await fetch(API + path, {
      method,
      headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    const result = res.ok ? done(data) : fail(data.error ?? "Request failed");
    if (method !== "GET") cache.clear();
    else if (res.ok) cache.set(key, { at: Date.now(), result });
    return result;
  } catch {
    return fail("Could not reach the server");
  }
}

const post = (path: string, body: object = {}) => call(path, "POST", body);
const del = (path: string) => call(path, "DELETE");
const id = (value: string) => encodeURIComponent(value);

async function list(path: string, name: string, shape: (row: Row) => Row = (row) => row, ttl = 0): Promise<Result> {
  const res = await call(path, "GET", undefined, ttl);
  return res.error ? res : done(res.data[name].map(shape));
}

const myId = async () => (await call("/v1/me", "GET", undefined, 60)).data?.account;

async function badges(a: Row): Promise<Result> {
  const me = await myId();
  if (!me) return done([]);
  const rows = async (path: string, name: string): Promise<Row[]> => (await call(path, "GET", undefined, 60)).data?.[name] ?? [];
  const staff = me.is_creator || me.is_moderator;
  const requests = await rows("/v1/friends/requests", "requests");
  const reports = staff ? await rows("/v1/mod/reports", "reports") : [];
  const appeals = staff ? await rows("/v1/mod/appeals", "appeals") : [];
  const team = staff ? await rows("/v1/team", "messages") : [];
  const feedback = me.is_creator ? await rows("/v1/feedback", "feedback") : [];
  const newer = (since?: string) => (r: Row) => !since || r.created_at > since;
  return done([{
    pending_friend_requests: requests.filter((r) => r.to_id === me.id && r.status === "pending").length,
    open_reports: reports.filter((r) => r.status === "open").length,
    pending_appeals: appeals.filter((r) => r.status === "pending" && !r.archived).length,
    mod_inbox_new: team.filter(newer(a._mod_inbox_last_seen)).length,
    feedback_new: feedback.filter(newer(a._feedback_last_seen)).length,
  }]);
}

const calls: Record<string, (a: Row) => Promise<Result>> = {
  // Top bar
  get_settings_badges: badges,
  get_room_counts: () => list("/v1/rooms", "rooms", (r) => ({ room: r.slug, count: r.online }), 60),
  list_feature_polls: async () => {
    const res = await list("/v1/polls", "polls", (p) => ({
      ...p,
      my_vote: p.options.find((o: Row) => o.voted_by_me)?.id ?? null,
      options: p.options.map((o: Row) => ({ ...o, voted_by_me: !!o.voted_by_me })),
    }), 60);
    return res;
  },
  list_notification_center: () => list("/v1/notifications", "notifications", (n) => ({ ...n, read: !!n.read }), 30),
  mark_notifications_read: (a) => post("/v1/notifications/read", { ids: a._ids }),
  // Time capsules are not connected yet.
  check_time_capsules: async () => done([]),

  // Profile
  set_age_from_birthdate: async (a) => {
    const pad = (n: number) => String(n).padStart(2, "0");
    const res = await post("/v1/profile", { birthdate: `${a._birth_year}-${pad(a._birth_month)}-${pad(a._birth_day)}` });
    if (res.error) return res;
    localStorage.setItem("st_cf_age", String(res.data.age));
    return done(res.data.age);
  },
  update_profile: async (a) => {
    const res = await post("/v1/account", { username: a._username, pronouns: a._pronouns, textColor: a._text_color ?? "" });
    if (res.error) return res;
    const consent = await post("/v1/profile", { dmsConsent: !!a._dms_consent });
    if (!consent.error) localStorage.setItem("st_cf_dms", a._dms_consent ? "1" : "0");
    return consent;
  },
  set_account_font: async () => done(),
  update_bio: async (a) => (a._bio ? fail("Other changes saved. Bios can't be saved in the preview yet.") : done()),
  get_my_streak: async () => {
    const res = await call("/v1/streak");
    return res.error ? res : done([{ current_streak: res.data.current, longest_streak: res.data.longest, flair: res.data.flair }]);
  },
  check_achievements: async () => {
    const res = await post("/v1/achievements");
    return res.error ? res : done(res.data.achievements);
  },

  // Friends and blocking
  list_friend_requests: async () => {
    const me = await myId();
    return list("/v1/friends/requests", "requests", (r) => ({ ...r, direction: r.to_id === me?.id ? "incoming" : "outgoing" }));
  },
  respond_friend_request: (a) => post(`/v1/friends/requests/${id(a._request_id)}`, { accept: a._accept }),
  list_my_blocks: () => list("/v1/blocks", "blocks"),
  unblock_user: (a) => del(`/v1/blocks/${id(a._block_id)}`),

  // Moderation team
  list_mod_team: () => list("/v1/team/members", "members", (m) => ({ ...m, is_creator: !!m.is_creator, is_moderator: !!m.is_moderator })),
  send_mod_team_message: (a) => post("/v1/team", { content: a._content }),
  list_mod_team_messages: () => list("/v1/team", "messages"),
  set_moderator: async (a) => (a._make_moderator ? fail("Use a moderator invite instead.") : del(`/v1/staff/moderators/${id(a._target_id)}`)),
  list_reports: () => list("/v1/mod/reports", "reports"),
  update_report_status: (a) => post(`/v1/mod/reports/${id(a._report_id)}`, { status: a._status }),
  list_active_bans: async () => {
    const res = await list("/v1/mod/bans", "bans");
    return res.error ? res : done(res.data.filter((b: Row) => b.active && Date.parse(b.lift_at) > Date.now()));
  },
  lift_ban: (a) => del(`/v1/mod/bans/${id(a._ban_id)}`),
  create_ban: (a) => post("/v1/mod/bans", { accountId: a._target_id, reason: a._reason, liftAt: a._lift_at }),
  add_strike: (a) => post(`/v1/mod/strikes/${id(a._target_id)}`, { change: "add" }),
  remove_strike: (a) => post(`/v1/mod/strikes/${id(a._target_id)}`, { change: "remove" }),
  list_ban_appeals: () => list("/v1/mod/appeals", "appeals"),
  decide_ban_appeal: (a) => post(`/v1/mod/appeals/${id(a._appeal_id)}`, { approve: a._approve }),
  reply_ban_appeal: (a) => post(`/v1/mod/appeals/${id(a._appeal_id)}`, { reply: a._reply }),

  // Developer tools
  list_feedback: () => list("/v1/feedback", "feedback"),
  get_creator_notes: async () => {
    const res = await call("/v1/site/notes");
    return res.error ? res : done(res.data.notes);
  },
  update_creator_notes: (a) => post("/v1/site/notes", { notes: a._notes }),
  list_daily_prompt_suggestions: () => list("/v1/prompts/pending", "suggestions"),
  review_daily_prompt_suggestion: (a) => post(`/v1/prompts/${id(a._suggestion_id)}`, { decision: a._decision }),
  list_all_holidays: () => list("/v1/site/holidays", "holidays", (h) => ({ ...h, enabled: !!h.enabled })),
  add_holiday: (a) => post("/v1/site/holidays", { name: a._name, emoji: a._emoji, description: a._description, startDate: a._start_date, endDate: a._end_date, accentColor: a._accent_color }),
  set_holiday_enabled: (a) => post(`/v1/site/holidays/${id(a._id)}`, { enabled: a._enabled }),
  delete_holiday: (a) => del(`/v1/site/holidays/${id(a._id)}`),
};

// Screens only use live channels here to refresh badges; their timers already do that.
const quiet: Row = { on: () => quiet, subscribe: () => quiet };

export const supabase = {
  rpc: (name: string, args: Row = {}): Promise<Result> => calls[name]?.(args) ?? screens.rpc(name, args),
  from: () => ({ insert: (v: Row) => post("/v1/feedback", { content: v.content }) }),
  channel: () => quiet,
  removeChannel: () => {},
};
