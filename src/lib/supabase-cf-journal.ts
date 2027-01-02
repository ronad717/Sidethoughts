// Stands in for `supabase` in DiaryPanel.tsx. Journal entries, prompt answers and time
// capsules stay in this browser. Only prompt suggestions go to the server.
import { deleteLocal, isUnlocked, listLocal, saveLocal } from "./local-journal";
import { supabase as server } from "./supabase-cf-more";
import { API, STAFF, VISITOR } from "./session-cf";

type Row = any;
type Result = { data: any; error: { message: string } | null };
const done = (data: any = null): Result => ({ data, error: null });

async function request(path: string, body?: object): Promise<Result> {
  const token = localStorage.getItem(STAFF) ?? localStorage.getItem(VISITOR);
  try {
    const res = await fetch(API + path, {
      method: body ? "POST" : "GET",
      headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json();
    return res.ok ? done(data) : { data: null, error: { message: data.error ?? "Request failed" } };
  } catch {
    return { data: null, error: { message: "Could not reach the server" } };
  }
}

const entries = () => listLocal<Row>("entries");
const byDate = (a: Row, b: Row) => a.entry_date.localeCompare(b.entry_date);

const calls: Record<string, (a: Row) => Promise<Result>> = {
  list_diary_dates: async () =>
    done((await entries()).sort(byDate).reverse().map((e) => ({ entry_date: e.entry_date, has_content: !!(e.content || e.stickers?.length || e.scribbles?.length) }))),
  get_diary_entry: async (a) => done((await entries()).filter((e) => e.entry_date === a._entry_date)),
  save_diary_entry: async (a) => {
    await saveLocal("entries", {
      entry_date: a._entry_date, content: a._content, stickers: a._stickers, scribbles: a._scribbles,
      accent_color: a._accent_color, mood: a._mood, text_color: a._text_color, updated_at: new Date().toISOString(),
    });
    return done();
  },
  delete_diary_entry: async (a) => { await deleteLocal("entries", a._entry_date); return done(); },
  list_mood_history: async (a) => done((await entries()).filter((e) => e.mood && e.entry_date >= a._since).sort(byDate)),
  list_prompt_answers: async () => done(await listLocal("answers")),
  save_prompt_answer: async (a) => { await saveLocal("answers", { prompt_index: a._prompt_index, answer: a._answer }); return done(); },
  list_my_time_capsules: async () => {
    const capsules = await listLocal<Row>("capsules");
    return done(capsules
      .sort((a, b) => a.deliver_at.localeCompare(b.deliver_at))
      .map((c) => ({ ...c, delivered: isUnlocked(c), content: isUnlocked(c) ? c.content : null })));
  },
  create_time_capsule: async (a) => {
    await saveLocal("capsules", { id: crypto.randomUUID(), content: a._content, created_at: new Date().toISOString(), deliver_at: a._deliver_at });
    return done();
  },
  list_approved_daily_prompts: async () => {
    const res = await request("/v1/prompts");
    return res.error ? res : done(res.data.prompts);
  },
  submit_daily_prompt_suggestion: (a) => request("/v1/prompts", { content: a._content }),
};

export const supabase = {
  ...server,
  rpc: async (name: string, args: Row = {}): Promise<Result> => {
    try {
      return await (calls[name]?.(args) ?? server.rpc(name, args));
    } catch {
      return { data: null, error: { message: "This browser could not save to its storage" } };
    }
  },
};
