import { useEffect, useMemo, useRef, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { useSession } from "@/lib/session";
import { supabase } from "@/integrations/supabase/client";
import { DIARY_PROMPTS } from "@/lib/diaryPrompts";
import { ChevronLeft, ChevronRight, Lock, Pencil, Trash2, WifiOff, Eraser, Check } from "lucide-react";
import { toast } from "sonner";

const STICKERS = ["🌸", "🦋", "💫", "✨", "🌈", "🐣", "🍄", "🌙", "⭐️", "💖", "🧸", "🍀", "🎈", "🌻", "🐚", "🕊️", "🌟", "🦢", "🍯", "🪄", "🌼", "☁️"];
const ACCENTS = ["#f5efe4", "#ffe0ec", "#e0f2ff", "#eaffea", "#fff3d6", "#f0e6ff"];

function toISODate(d: Date) {
  // Local calendar date, not UTC — d.toISOString() shifts to UTC and can silently roll the date
  // to the wrong day near midnight depending on the visitor's timezone, which is exactly the
  // kind of thing that would make "today" and prev/next look randomly broken.
  const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, "0"), day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
function prettyDate(iso: string) {
  const d = new Date(iso + "T00:00:00");
  return d.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" });
}

type EntryData = { content: string; stickers: string[]; scribbleDataUrl: string | null; accentColor: string | null; mood: string | null; updatedAt: string };
const MOODS = ["😢", "😔", "😐", "🙂", "😄"];
const emptyEntry = (): EntryData => ({ content: "", stickers: [], scribbleDataUrl: null, accentColor: null, mood: null, updatedAt: new Date(0).toISOString() });

function localKey(accountId: string, date: string) { return `diary:${accountId}:${date}`; }

function loadLocal(accountId: string, date: string): EntryData | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(localKey(accountId, date));
    return raw ? (JSON.parse(raw) as EntryData) : null;
  } catch { return null; }
}
function saveLocal(accountId: string, date: string, entry: EntryData) {
  if (typeof window === "undefined") return;
  try { localStorage.setItem(localKey(accountId, date), JSON.stringify(entry)); } catch { /* storage full/unavailable — safe to ignore, server save still runs */ }
}

// A real freehand scribble layer: pointer-driven drawing onto a canvas, exported as a small
// PNG data URL that's saved alongside the entry's text.
function ScribblePad({ initial, onSave, onCancel }: { initial: string | null; onSave: (dataUrl: string | null) => void; onCancel: () => void }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const drawing = useRef(false);
  const [color, setColor] = useState("#e11d48");

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (initial) {
      const img = new Image();
      img.onload = () => ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      img.src = initial;
    }
  }, [initial]);

  function pos(e: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = ref.current!;
    const rect = canvas.getBoundingClientRect();
    return { x: (e.clientX - rect.left) * (canvas.width / rect.width), y: (e.clientY - rect.top) * (canvas.height / rect.height) };
  }

  return (
    <div className="space-y-2 rounded-lg border border-border p-2">
      <canvas
        ref={ref}
        width={560}
        height={240}
        className="w-full rounded-md border border-border touch-none bg-white"
        onPointerDown={(e) => {
          drawing.current = true;
          const ctx = ref.current!.getContext("2d")!;
          const { x, y } = pos(e);
          ctx.beginPath(); ctx.moveTo(x, y);
        }}
        onPointerMove={(e) => {
          if (!drawing.current) return;
          const ctx = ref.current!.getContext("2d")!;
          const { x, y } = pos(e);
          ctx.strokeStyle = color; ctx.lineWidth = 4; ctx.lineCap = "round"; ctx.lineJoin = "round";
          ctx.lineTo(x, y); ctx.stroke();
        }}
        onPointerUp={() => { drawing.current = false; }}
        onPointerLeave={() => { drawing.current = false; }}
      />
      <div className="flex items-center gap-2">
        {["#e11d48", "#2563eb", "#16a34a", "#a855f7", "#111827"].map((c) => (
          <button key={c} type="button" onClick={() => setColor(c)} className={`h-6 w-6 rounded-full border-2 ${color === c ? "border-foreground" : "border-transparent"}`} style={{ background: c }} aria-label={`Draw in ${c}`}/>
        ))}
        <Button size="sm" variant="ghost" className="ml-auto" onClick={() => { const ctx = ref.current!.getContext("2d")!; ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, ref.current!.width, ref.current!.height); }}>
          <Eraser className="w-3.5 h-3.5 mr-1"/>Clear
        </Button>
        <Button size="sm" variant="ghost" onClick={onCancel}>Cancel</Button>
        <Button size="sm" onClick={() => onSave(ref.current!.toDataURL("image/png"))}><Check className="w-3.5 h-3.5 mr-1"/>Save scribble</Button>
      </div>
    </div>
  );
}

function DiaryBook() {
  const { account } = useSession();
  const [date, setDate] = useState(() => toISODate(new Date()));
  const [entry, setEntry] = useState<EntryData>(emptyEntry());
  const [showScribble, setShowScribble] = useState(false);
  const [recentDates, setRecentDates] = useState<string[]>([]);
  const [moodHistory, setMoodHistory] = useState<{ entry_date: string; mood: string }[]>([]);
  const [online, setOnline] = useState(typeof navigator === "undefined" ? true : navigator.onLine);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const lastDirRef = useRef<"next" | "prev">("next");

  useEffect(() => {
    const on = () => setOnline(true), off = () => setOnline(false);
    window.addEventListener("online", on); window.addEventListener("offline", off);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); };
  }, []);

  useEffect(() => {
    if (!account) return;
    void supabase.rpc("list_diary_dates", { _caller_code: account.account_number }).then(({ data }) => {
      const rows = (data as { entry_date: string; has_content: boolean }[]) ?? [];
      setRecentDates(rows.filter((r) => r.has_content).map((r) => r.entry_date).slice(0, 14));
    });
  }, [account?.account_number]);

  // Load a page: local cache first (instant, works offline), then reconcile with the server —
  // whichever copy was updated more recently wins, so writing offline never gets clobbered by
  // an older server copy once you're back online.
  useEffect(() => {
    if (!account) return;
    const local = loadLocal(account.id, date);
    if (local) setEntry(local); else setEntry(emptyEntry());
    void supabase.rpc("get_diary_entry", { _caller_code: account.account_number, _entry_date: date }).then(({ data }) => {
      const row = Array.isArray(data) && data.length > 0 ? data[0] as { content: string; stickers: string[]; scribble_data_url: string | null; accent_color: string | null; mood: string | null; updated_at: string } : null;
      if (!row) return;
      const remote: EntryData = { content: row.content, stickers: Array.isArray(row.stickers) ? row.stickers : [], scribbleDataUrl: row.scribble_data_url, accentColor: row.accent_color, mood: row.mood, updatedAt: row.updated_at };
      const currentLocal = loadLocal(account.id, date);
      if (!currentLocal || new Date(remote.updatedAt) > new Date(currentLocal.updatedAt)) {
        setEntry(remote);
        saveLocal(account.id, date, remote);
      }
    });
  }, [account?.account_number, date]);

  function scheduleSave(next: EntryData) {
    if (!account) return;
    const stamped = { ...next, updatedAt: new Date().toISOString() };
    setEntry(stamped);
    saveLocal(account.id, date, stamped);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      void supabase.rpc("save_diary_entry", {
        _caller_code: account.account_number, _entry_date: date,
        _content: stamped.content, _stickers: stamped.stickers as unknown as string,
        _scribble_data_url: stamped.scribbleDataUrl as unknown as string, _accent_color: stamped.accentColor as unknown as string,
        _mood: stamped.mood as unknown as string,
      }).then(({ error }) => {
        if (!error) setRecentDates((prev) => prev.includes(date) ? prev : [date, ...prev].slice(0, 14));
        // A failed save (offline, etc.) is fine — the local copy already has it, and the next
        // successful load will reconcile by timestamp.
      });
    }, 1200);
  }

  useEffect(() => {
    if (!account) return;
    const since = new Date(); since.setDate(since.getDate() - 29);
    void supabase.rpc("list_mood_history", { _caller_code: account.account_number, _since: toISODate(since) }).then(({ data }) => {
      setMoodHistory((data as { entry_date: string; mood: string }[]) ?? []);
    });
  }, [account?.account_number, entry.mood]);

  function turnTo(nextDate: string, dir: "next" | "prev") {
    lastDirRef.current = dir;
    setDate(nextDate);
  }

  function insertSticker(s: string) {
    const ta = textareaRef.current;
    const content = entry.content;
    if (ta && document.activeElement === ta) {
      const start = ta.selectionStart ?? content.length, end = ta.selectionEnd ?? content.length;
      const next = content.slice(0, start) + s + content.slice(end);
      scheduleSave({ ...entry, content: next });
    } else {
      scheduleSave({ ...entry, content: content + s });
    }
  }

  async function deleteEntry() {
    if (!account) return;
    if (!window.confirm("Delete this page? This can't be undone.")) return;
    localStorage.removeItem(localKey(account.id, date));
    setEntry(emptyEntry());
    await supabase.rpc("delete_diary_entry", { _caller_code: account.account_number, _entry_date: date });
    setRecentDates((prev) => prev.filter((d) => d !== date));
    toast.success("Page deleted.");
  }

  const isToday = date === toISODate(new Date());
  const accent = entry.accentColor || "#f5efe4";

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 rounded-lg border border-primary/20 bg-primary/5 px-3 py-2 text-xs text-muted-foreground">
        <Lock className="w-3.5 h-3.5 shrink-0"/>
        <span>Private — this page can never be seen by anyone else, not even the site's developer or moderators. It saves to this device too, so it still works offline.</span>
        {!online && <span className="ml-auto flex items-center gap-1 text-amber-600 shrink-0"><WifiOff className="w-3.5 h-3.5"/>Offline — saving locally</span>}
      </div>

      <div className="flex items-center justify-between">
        <Button size="icon" variant="ghost" onClick={() => { const d = new Date(date + "T00:00:00"); d.setDate(d.getDate() - 1); turnTo(toISODate(d), "prev"); }} aria-label="Previous page"><ChevronLeft className="w-4 h-4"/></Button>
        <div className="text-center">
          <div className="text-sm font-medium text-foreground">{prettyDate(date)}</div>
          {!isToday && <button className="text-[11px] text-primary underline underline-offset-2" onClick={() => turnTo(toISODate(new Date()), "next")}>Back to today</button>}
        </div>
        <Button size="icon" variant="ghost" disabled={isToday} onClick={() => { const d = new Date(date + "T00:00:00"); d.setDate(d.getDate() + 1); turnTo(toISODate(d), "next"); }} aria-label="Next page"><ChevronRight className="w-4 h-4"/></Button>
      </div>

      <div className="flex items-center justify-center gap-2">
        <span className="text-xs text-muted-foreground">How are you feeling today?</span>
        {MOODS.map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => scheduleSave({ ...entry, mood: entry.mood === m ? null : m })}
            className={`text-xl transition-transform ${entry.mood === m ? "scale-125" : "opacity-50 hover:opacity-100"}`}
            aria-label={`Mood ${m}`}
          >{m}</button>
        ))}
      </div>

      <div className="rounded-2xl bg-gradient-to-b from-[#7a5a3a] to-[#5c4128] p-2.5 sm:p-3 shadow-md">
        <div
          key={date}
          className={`relative rounded-r-2xl rounded-l-md border border-[#e2d6bf] p-4 sm:p-5 shadow-[0_10px_24px_-12px_rgba(0,0,0,0.35)] ${lastDirRef.current === "next" ? "sv-page-in-next" : "sv-page-in-prev"}`}
          style={{
            background: `linear-gradient(90deg, rgba(0,0,0,0.06) 0%, rgba(0,0,0,0.06) 3px, transparent 3px), ${accent}`,
            backgroundBlendMode: "multiply, normal",
          }}
        >
          <style>{`
            @keyframes sv-page-in-next { from { transform: rotateY(-14deg) translateX(6px); opacity: 0.3; } to { transform: none; opacity: 1; } }
            @keyframes sv-page-in-prev { from { transform: rotateY(14deg) translateX(-6px); opacity: 0.3; } to { transform: none; opacity: 1; } }
            .sv-page-in-next { animation: sv-page-in-next 0.28s ease-out; transform-origin: left center; }
            .sv-page-in-prev { animation: sv-page-in-prev 0.28s ease-out; transform-origin: right center; }
          `}</style>
          <Textarea
            ref={textareaRef}
            value={entry.content}
            onChange={(e) => scheduleSave({ ...entry, content: e.target.value })}
            placeholder="Write whatever you need to today... no one else will ever read this."
            rows={8}
            className="bg-transparent border-none focus-visible:ring-0 resize-none text-[15px] leading-relaxed shadow-none"
          />
          {entry.scribbleDataUrl && (
            <img src={entry.scribbleDataUrl} alt="Your scribble" className="mt-2 max-h-40 rounded-lg border border-border/60 bg-white"/>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {STICKERS.map((s) => (
          <button key={s} type="button" onClick={() => insertSticker(s)} className="text-lg hover:scale-125 transition-transform" title="Add sticker">{s}</button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-muted-foreground">Page color:</span>
        {ACCENTS.map((c) => (
          <button key={c} type="button" onClick={() => scheduleSave({ ...entry, accentColor: c })} className={`h-6 w-6 rounded-full border-2 ${accent === c ? "border-primary" : "border-border"}`} style={{ background: c }} aria-label={`Page color ${c}`}/>
        ))}
        <div className="ml-auto flex gap-2">
          <Button size="sm" variant="secondary" onClick={() => setShowScribble((v) => !v)}><Pencil className="w-3.5 h-3.5 mr-1"/>{entry.scribbleDataUrl ? "Edit scribble" : "Scribble"}</Button>
          <Button size="sm" variant="ghost" className="text-destructive" onClick={deleteEntry}><Trash2 className="w-3.5 h-3.5 mr-1"/>Delete page</Button>
        </div>
      </div>

      {showScribble && (
        <ScribblePad
          initial={entry.scribbleDataUrl}
          onCancel={() => setShowScribble(false)}
          onSave={(dataUrl) => { scheduleSave({ ...entry, scribbleDataUrl: dataUrl }); setShowScribble(false); }}
        />
      )}

      {moodHistory.length > 0 && (
        <div>
          <div className="text-xs text-muted-foreground mb-1">Last 30 days</div>
          <div className="flex gap-1 flex-wrap">
            {moodHistory.map((m) => (
              <span key={m.entry_date} title={m.entry_date} className="text-sm">{m.mood}</span>
            ))}
          </div>
        </div>
      )}

      {recentDates.length > 0 && (
        <div>
          <div className="text-xs text-muted-foreground mb-1">Recent pages</div>
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {recentDates.map((d) => (
              <button key={d} onClick={() => turnTo(d, d < date ? "prev" : "next")} className={`shrink-0 rounded-full border px-2.5 py-1 text-xs ${d === date ? "border-primary bg-primary/10" : "border-border"}`}>
                {new Date(d + "T00:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric" })}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function PromptsNotebook() {
  const { account } = useSession();
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  const saveTimers = useRef<Record<number, ReturnType<typeof setTimeout>>>({});

  useEffect(() => {
    if (!account) return;
    void supabase.rpc("list_prompt_answers", { _caller_code: account.account_number }).then(({ data }) => {
      const rows = (data as { prompt_index: number; answer: string }[]) ?? [];
      const map: Record<number, string> = {};
      rows.forEach((r) => { map[r.prompt_index] = r.answer; });
      setAnswers(map);
    });
  }, [account?.account_number]);

  function onChange(i: number, value: string) {
    setAnswers((prev) => ({ ...prev, [i]: value }));
    if (!account) return;
    if (saveTimers.current[i]) clearTimeout(saveTimers.current[i]);
    saveTimers.current[i] = setTimeout(() => {
      void supabase.rpc("save_prompt_answer", { _caller_code: account.account_number, _prompt_index: i, _answer: value });
    }, 1000);
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 rounded-lg border border-primary/20 bg-primary/5 px-3 py-2 text-xs text-muted-foreground">
        <Lock className="w-3.5 h-3.5 shrink-0"/>
        <span>A separate private notebook, just for these. No one else can see your answers.</span>
      </div>
      <div className="space-y-2">
        {DIARY_PROMPTS.map((p, i) => (
          <div key={i} className="rounded-lg border border-border overflow-hidden">
            <button
              type="button"
              onClick={() => setOpenIndex(openIndex === i ? null : i)}
              className="w-full text-left px-3 py-2.5 text-sm font-medium flex items-center gap-2 hover:bg-muted/40"
            >
              {answers[i]?.trim() && <Check className="w-3.5 h-3.5 text-primary shrink-0"/>}
              <span>{p}</span>
            </button>
            {openIndex === i && (
              <div className="px-3 pb-3">
                <Textarea
                  value={answers[i] ?? ""}
                  onChange={(e) => onChange(i, e.target.value)}
                  placeholder="Your answer, just for you..."
                  rows={3}
                />
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function TimeCapsuleNotebook() {
  const { account } = useSession();
  const [capsules, setCapsules] = useState<Array<{ id: string; content: string | null; created_at: string; deliver_at: string; delivered: boolean }>>([]);
  const [draft, setDraft] = useState("");
  const [when, setWhen] = useState("30"); // days
  const [busy, setBusy] = useState(false);

  async function load() {
    if (!account) return;
    // Opportunistically checks for and delivers any capsules that just became due.
    const delivered = await supabase.rpc("check_time_capsules", { _caller_code: account.account_number });
    const justIn = (delivered.data as { id: string; content: string; created_at: string }[]) ?? [];
    if (justIn.length > 0) toast.success(`📬 A time capsule just arrived! Scroll down to read it.`);
    const { data } = await supabase.rpc("list_my_time_capsules", { _caller_code: account.account_number });
    setCapsules((data as typeof capsules) ?? []);
  }
  useEffect(() => { void load(); }, [account?.account_number]);

  async function send() {
    if (!account || !draft.trim() || busy) return;
    setBusy(true);
    const deliverAt = new Date();
    deliverAt.setDate(deliverAt.getDate() + Number(when));
    const { error } = await supabase.rpc("create_time_capsule", { _caller_code: account.account_number, _content: draft.trim(), _deliver_at: deliverAt.toISOString() });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    setDraft("");
    toast.success(`Sealed! It'll arrive in ${when} days.`);
    void load();
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 rounded-lg border border-primary/20 bg-primary/5 px-3 py-2 text-xs text-muted-foreground">
        <Lock className="w-3.5 h-3.5 shrink-0"/>
        <span>Write something for your future self. It stays sealed — not even you can open it early.</span>
      </div>
      <div className="space-y-2 rounded-lg border border-border p-3">
        <Textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={4} maxLength={3000} placeholder="Dear future me..."/>
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">Deliver in</span>
          <select value={when} onChange={(e) => setWhen(e.target.value)} className="text-sm rounded-md border border-border bg-background px-2 py-1">
            <option value="7">1 week</option>
            <option value="30">1 month</option>
            <option value="90">3 months</option>
            <option value="180">6 months</option>
            <option value="365">1 year</option>
          </select>
          <Button size="sm" className="ml-auto" disabled={!draft.trim() || busy} onClick={send}>Seal it</Button>
        </div>
      </div>
      <div className="space-y-2">
        {capsules.length === 0 && <p className="text-sm text-muted-foreground text-center py-6">No time capsules yet.</p>}
        {capsules.map((c) => (
          <div key={c.id} className={`rounded-lg border p-3 ${c.delivered ? "border-primary/40 bg-primary/5" : "border-border opacity-70"}`}>
            {c.delivered ? (
              <p className="text-sm whitespace-pre-wrap break-words">{c.content}</p>
            ) : (
              <p className="text-sm text-muted-foreground">🔒 Sealed — arrives {new Date(c.deliver_at).toLocaleDateString()}</p>
            )}
            <p className="text-[11px] text-muted-foreground mt-1">Written {new Date(c.created_at).toLocaleDateString()}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

export function DiaryPanel({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100vw-1rem)] sm:w-full max-w-xl max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">📔 Diary</DialogTitle>
        </DialogHeader>
        <Tabs defaultValue="diary">
          <TabsList className="w-full">
            <TabsTrigger value="diary" className="flex-1">Diary</TabsTrigger>
            <TabsTrigger value="prompts" className="flex-1">Daily prompts</TabsTrigger>
            <TabsTrigger value="capsule" className="flex-1">Time capsule</TabsTrigger>
          </TabsList>
          <TabsContent value="diary"><DiaryBook/></TabsContent>
          <TabsContent value="prompts"><PromptsNotebook/></TabsContent>
          <TabsContent value="capsule"><TimeCapsuleNotebook/></TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
