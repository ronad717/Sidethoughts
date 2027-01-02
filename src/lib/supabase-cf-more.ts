// Ban screen, announcements, site settings and custom rooms (preview builds only).
// Everything else falls through to supabase-cf-all.ts.
import { supabase as rest } from "./supabase-cf-all";
import { API, STAFF, VISITOR } from "./session-cf";

type Row = any;
type Result = { data: any; error: { message: string } | null };

const done = (data: any = null): Result => ({ data, error: null });
const fail = (message: string): Result => ({ data: null, error: { message } });
const cache = new Map<string, { at: number; result: Result }>();

async function call(path: string, body?: object, ttl = 0): Promise<Result> {
  // Settings can be read while the server renders the page, where there is no visitor.
  if (typeof window === "undefined") return fail("not available on the server");
  const token = localStorage.getItem(STAFF) ?? localStorage.getItem(VISITOR);
  const key = `${token} ${path}`;
  const hit = cache.get(key);
  if (!body && hit && Date.now() - hit.at < ttl * 1000) return hit.result;
  try {
    const res = await fetch(API + path, {
      method: body ? "POST" : "GET",
      headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    const result = res.ok ? done(data) : fail(data.error ?? "Request failed");
    if (body) cache.clear();
    else if (res.ok) cache.set(key, { at: Date.now(), result });
    return result;
  } catch {
    return fail("Could not reach the server");
  }
}

// ISO week number, matching the database rule for the weekly rotating room.
function week() {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  return Math.ceil(((d.getTime() - Date.UTC(d.getUTCFullYear(), 0, 1)) / 86400_000 + 1) / 7);
}

const calls: Record<string, (a: Row) => Promise<Result>> = {
  get_public_site_config: async () => {
    const res = await call("/v1/site", undefined, 60);
    return res.error ? res : done({ ...res.data.config, announcement: res.data.config.announcement || res.data.announcement });
  },
  update_site_agent_config: (a) => call("/v1/site", { config: a._config, announcement: a._config.announcement ?? "" }),
  list_visible_rooms: async () => {
    const res = await call("/v1/rooms", undefined, 60);
    if (res.error) return res;
    const custom: Row[] = res.data.rooms.filter((r: Row) => r.slug !== "chat" && r.slug !== "vent");
    const pool = custom.filter((r) => r.rotating);
    const current = pool.length ? [pool[week() % pool.length]] : [];
    return done([...custom.filter((r) => !r.rotating), ...current].sort((x, y) => x.slug.localeCompare(y.slug)));
  },
  list_my_ban_appeals: async () => {
    const res = await call("/v1/appeals", undefined, 30);
    return res.error ? res : done(res.data.appeals);
  },
  submit_ban_appeal: (a) => call("/v1/appeals", { banId: a._ban_id, content: a._content }),
};

export const supabase = {
  ...rest,
  rpc: (name: string, args: Row = {}): Promise<Result> => calls[name]?.(args) ?? rest.rpc(name, args),
};
