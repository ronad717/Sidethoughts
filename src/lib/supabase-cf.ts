// Stands in for `supabase` in the screens listed in vite.config.ts (preview builds only),
// turning each database call into a request to the Cloudflare backend.
import { API, STAFF, VISITOR } from "./session-cf";

type Row = any;
type Result = { data: any; error: { message: string } | null };

const cache = new Map<string, Result>();

async function call(path: string, method = "GET", body?: object): Promise<Result> {
  const token = localStorage.getItem(STAFF) ?? localStorage.getItem(VISITOR);
  const key = `${token} ${path}`;
  // A hidden tab reuses the last answer, to save free-tier requests.
  if (method === "GET" && document.hidden && cache.has(key)) return cache.get(key)!;
  try {
    const res = await fetch(API + path, {
      method,
      headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    const result: Result = res.ok ? { data, error: null } : { data: null, error: { message: data.error ?? "Request failed" } };
    if (method === "GET" && res.ok) cache.set(key, result);
    return result;
  } catch {
    return { data: null, error: { message: "Could not reach the server" } };
  }
}

const post = (path: string, body: object = {}) => call(path, "POST", body);

// Reads a list and reshapes each row into what the screen expects.
async function list(path: string, name: string, shape: (row: Row) => Row = (row) => row): Promise<Result> {
  const res = await call(path);
  return res.error ? res : { data: res.data[name].map(shape), error: null };
}

const id = (value: string) => encodeURIComponent(value);

const calls: Record<string, (a: Row) => Promise<Result>> = {
  // Messages
  list_my_friends: () => list("/v1/friends", "friends", (f) => ({ ...f, unread_count: f.unread, is_banned: !!f.banned_until, ban_lift_at: f.banned_until })),
  list_dm_thread: (a) => list(`/v1/dms/${id(a._other_id)}`, "messages"),
  mark_dm_thread_read: (a) => post(`/v1/dms/${id(a._other_id)}/read`),
  send_dm: (a) => post(`/v1/dms/${id(a._recipient_id)}`, { content: a._content }),
  send_chess_invite: (a) => post("/v1/chess", { toId: a._to_id }),

  // Posts
  list_community_posts: () => list("/v1/posts", "posts", (p) => ({ ...p, supported_by_me: !!p.supported })),
  list_community_post_reports: () => list("/v1/posts/reports", "reports", (r) => ({ ...r, post_body: r.body })),
  create_community_post: (a) => post("/v1/posts", { body: a._body }),
  toggle_community_post_support: (a) => post(`/v1/posts/${id(a._post_id)}/support`),
  reply_to_community_post: (a) => post(`/v1/posts/${id(a._post_id)}/reply`, { body: a._body }),
  moderate_community_post: (a) => post(`/v1/posts/${id(a._post_id)}/hide`, { hide: a._hide }),
  report_community_post: (a) => post(`/v1/posts/${id(a._post_id)}/report`, { reason: a._reason }),

  // Feature polls
  list_feature_polls: () => list("/v1/polls", "polls", (p) => ({
    ...p,
    my_vote: p.options.find((o: Row) => o.voted_by_me)?.id ?? null,
    options: p.options.map((o: Row) => ({ ...o, voted_by_me: !!o.voted_by_me })),
  })),
  create_feature_poll: (a) => post("/v1/polls", { title: a._title, description: a._description, options: a._options }),
  delete_feature_poll: (a) => call(`/v1/polls/${id(a._poll_id)}`, "DELETE"),
  vote_feature_poll: (a) => post(`/v1/polls/${id(a._poll_id)}/vote`, { optionId: a._option_id }),

  // Kindness Wall
  list_kindness_wall: () => list("/v1/kindness", "notes", (n) => ({ ...n, hearted_by_me: !!n.hearted })),
  post_kindness_note: (a) => post("/v1/kindness", { content: a._content }),
  toggle_kindness_heart: (a) => post(`/v1/kindness/${id(a._note_id)}/heart`),
  hide_kindness_note: (a) => post(`/v1/kindness/${id(a._note_id)}/hide`),

  // Notifications
  list_notification_center: () => list("/v1/notifications", "notifications", (n) => ({ ...n, read: !!n.read })),
  mark_notifications_read: (a) => post("/v1/notifications/read", { ids: a._ids }),
};

export const supabase = {
  rpc: (name: string, args: Row = {}): Promise<Result> =>
    calls[name]?.(args) ?? Promise.resolve({ data: null, error: { message: "Not available in the preview yet" } }),
};
