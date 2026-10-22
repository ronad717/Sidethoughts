import { useEffect, useMemo, useRef, useState } from "react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { useSession } from "@/lib/session";
import { supabase } from "@/integrations/supabase/client";
import { DIARY_PROMPTS } from "@/lib/diaryPrompts";
import { ArrowLeft, ChevronLeft, ChevronRight, Lock, Pencil, Trash2, WifiOff, Eraser, Check, Plus, X } from "lucide-react";
import { toast } from "sonner";

const STICKERS = ["🌸","🦋","💫","✨","🌈","🐣","🍄","🌙","⭐️","💖","🧸","🍀","🎈","🌻","🐚","🕊️","🌟","🦢","🍯","🪄","🌼","☁️","🐰","🐻","🐱","🐶","🦊","🐼","🐥","🦄","🍓","🍒","🍑","🧁","🍪","🍩","🍵","📚","✏️","🎀","💌","🔮","🌷","🌺","🪻","🍂","❄️","☀️","🌊","🎧"];
const ACCENTS = ["#f5efe4", "#ffe0ec", "#e0f2ff", "#eaffea", "#fff3d6", "#f0e6ff"];

// Ink colours for diary text only. The page backgrounds are always light, so every ink here is a
// dark, readable shade; the first two are free and the rest unlock every 5 days of streak.
const INK_COLORS = [
  { hex: "#2b2118", name: "Brown", days: 0 }, { hex: "#1f2937", name: "Slate", days: 0 },
  { hex: "#1e3a8a", name: "Navy", days: 5 }, { hex: "#7f1d1d", name: "Maroon", days: 10 },
  { hex: "#14532d", name: "Forest", days: 15 }, { hex: "#581c87", name: "Plum", days: 20 },
  { hex: "#9d174d", name: "Berry", days: 25 }, { hex: "#0f766e", name: "Teal", days: 30 },
  { hex: "#b45309", name: "Amber", days: 40 }, { hex: "#be123c", name: "Crimson", days: 50 },
];
const DEFAULT_INK = "#2b2118";
const SCRIBBLE_COLORS = ["#111827","#6b7280","#e11d48","#f97316","#f59e0b","#eab308","#84cc16","#16a34a","#0d9488","#0ea5e9","#2563eb","#7c3aed","#c026d3","#ec4899","#92400e","#ffffff"];

const STAMP_IDS = ["heart","star","flower","cloud","sun","moon","leaf","cat","paw","bow","rainbow","butterfly"];
function Stamp({ id, size = 32 }: { id: string; size?: number }) {
  const c = { width: size, height: size, viewBox: "0 0 32 32", xmlns: "http://www.w3.org/2000/svg", "aria-hidden": true } as const;
  switch (id) {
    case "heart": return (<svg {...c}><path d="M16 28C6 21 3 15 3 10.5A6.5 6.5 0 0 1 16 8a6.5 6.5 0 0 1 13 2.5C29 15 26 21 16 28z" fill="#f472b6" stroke="#be185d" strokeWidth="1.5" strokeLinejoin="round"/></svg>);
    case "star": return (<svg {...c}><polygon points="16,3 20,12 30,13 22.5,19.5 25,29 16,24 7,29 9.5,19.5 2,13 12,12" fill="#fbbf24" stroke="#b45309" strokeWidth="1.5" strokeLinejoin="round"/></svg>);
    case "flower": return (<svg {...c}><g fill="#fb7185" stroke="#be123c" strokeWidth="1"><circle cx="16" cy="8" r="5"/><circle cx="24" cy="14" r="5"/><circle cx="21" cy="24" r="5"/><circle cx="11" cy="24" r="5"/><circle cx="8" cy="14" r="5"/></g><circle cx="16" cy="16" r="4.5" fill="#fde047" stroke="#ca8a04" strokeWidth="1"/></svg>);
    case "cloud": return (<svg {...c}><path d="M9 25a6 6 0 0 1-.5-12A8 8 0 0 1 24 14a5.5 5.5 0 0 1 0 11z" fill="#e0f2fe" stroke="#0284c7" strokeWidth="1.5" strokeLinejoin="round"/></svg>);
    case "sun": return (<svg {...c}><g stroke="#f59e0b" strokeWidth="2" strokeLinecap="round"><path d="M16 3v4M16 25v4M3 16h4M25 16h4M7 7l3 3M22 22l3 3M25 7l-3 3M10 22l-3 3"/></g><circle cx="16" cy="16" r="6" fill="#fde047" stroke="#f59e0b" strokeWidth="1.5"/></svg>);
    case "moon": return (<svg {...c}><path d="M21 4a12 12 0 1 0 7 20A10 10 0 0 1 21 4z" fill="#fde68a" stroke="#d97706" strokeWidth="1.5" strokeLinejoin="round"/></svg>);
    case "leaf": return (<svg {...c}><path d="M5 27C5 13 13 5 27 5c0 14-8 22-22 22z" fill="#86efac" stroke="#15803d" strokeWidth="1.5" strokeLinejoin="round"/><path d="M5 27L20 12" stroke="#15803d" strokeWidth="1.5" strokeLinecap="round"/></svg>);
    case "cat": return (<svg {...c}><path d="M5 6l6 5h10l6-5v15a11 8 0 0 1-22 0z" fill="#fcd9b6" stroke="#b45309" strokeWidth="1.5" strokeLinejoin="round"/><circle cx="12" cy="19" r="1.6" fill="#3b2a1a"/><circle cx="20" cy="19" r="1.6" fill="#3b2a1a"/><path d="M14.5 22.5q1.5 1.5 3 0" stroke="#3b2a1a" strokeWidth="1.2" fill="none" strokeLinecap="round"/></svg>);
    case "paw": return (<svg {...c}><ellipse cx="16" cy="21" rx="7.5" ry="6" fill="#c4b5fd" stroke="#6d28d9" strokeWidth="1.2"/><g fill="#c4b5fd" stroke="#6d28d9" strokeWidth="1.2"><circle cx="7.5" cy="13" r="3"/><circle cx="13" cy="8" r="3"/><circle cx="19" cy="8" r="3"/><circle cx="24.5" cy="13" r="3"/></g></svg>);
    case "bow": return (<svg {...c}><path d="M16 16L4 8v16z" fill="#f9a8d4" stroke="#be185d" strokeWidth="1.3" strokeLinejoin="round"/><path d="M16 16l12-8v16z" fill="#f9a8d4" stroke="#be185d" strokeWidth="1.3" strokeLinejoin="round"/><circle cx="16" cy="16" r="3.5" fill="#ec4899" stroke="#be185d" strokeWidth="1.2"/></svg>);
    case "rainbow": return (<svg {...c}><g fill="none" strokeWidth="3" strokeLinecap="round"><path d="M4 25a12 12 0 0 1 24 0" stroke="#f87171"/><path d="M8.5 25a7.5 7.5 0 0 1 15 0" stroke="#fbbf24"/><path d="M13 25a3 3 0 0 1 6 0" stroke="#60a5fa"/></g></svg>);
    case "butterfly": return (<svg {...c}><g stroke="#6d28d9" strokeWidth="1.1"><circle cx="10" cy="11" r="6" fill="#c4b5fd"/><circle cx="22" cy="11" r="6" fill="#c4b5fd"/><circle cx="11" cy="21" r="5" fill="#f0abfc"/><circle cx="21" cy="21" r="5" fill="#f0abfc"/></g><rect x="15" y="7" width="2" height="19" rx="1" fill="#4c1d95"/></svg>);
    default: return null;
  }
}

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

type EntryData = { content: string; stickers: string[]; scribbles: string[]; accentColor: string | null; mood: string | null; textColor: string | null; updatedAt: string };
const MOODS = ["😢", "😔", "😐", "🙂", "😄"];
const emptyEntry = (): EntryData => ({ content: "", stickers: [], scribbles: [], accentColor: null, mood: null, textColor: null, updatedAt: new Date(0).toISOString() });

function localKey(accountId: string, date: string) { return `diary:${accountId}:${date}`; }

function loadLocal(accountId: string, date: string): EntryData | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(localKey(accountId, date));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<EntryData> & { scribbleDataUrl?: string | null };
    // Normalize old cached shapes (a single scribbleDataUrl instead of a scribbles array) so a
    // page saved locally before the multi-scribble update doesn't crash on load.
    const scribbles = Array.isArray(parsed.scribbles)
      ? parsed.scribbles
      : parsed.scribbleDataUrl
        ? [parsed.scribbleDataUrl]
        : [];
    return {
      content: parsed.content ?? "",
      stickers: Array.isArray(parsed.stickers) ? parsed.stickers : [],
      scribbles,
      accentColor: parsed.accentColor ?? null,
      mood: parsed.mood ?? null,
      textColor: parsed.textColor ?? null,
      updatedAt: parsed.updatedAt ?? new Date(0).toISOString(),
    };
  } catch { return null; }
}
function saveLocal(accountId: string, date: string, entry: EntryData) {
  if (typeof window === "undefined") return;
  try { localStorage.setItem(localKey(accountId, date), JSON.stringify(entry)); } catch { /* storage full/unavailable — safe to ignore, server save still runs */ }
}

// A real freehand scribble layer: pointer-driven drawing onto a canvas, exported as a small
// PNG data URL that's saved alongside the entry's text.
function ScribblePad({ initial, onSave, onCancel, onDelete }: { initial: string | null; onSave: (dataUrl: string | null) => void; onCancel: () => void; onDelete?: () => void }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const drawing = useRef(false);
  const [color, setColor] = useState("#e11d48");
  const [tool, setTool] = useState<"pen" | "eraser">("pen");
  const [size, setSize] = useState(4);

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
    <div className="space-y-4 rounded-xl border border-border p-4 sm:p-5">
      <canvas
        ref={ref}
        width={1000}
        height={480}
        className="w-full min-h-[260px] sm:min-h-[360px] lg:min-h-[420px] rounded-lg border border-border touch-none bg-white"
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
          ctx.strokeStyle = tool === "eraser" ? "#ffffff" : color; ctx.lineWidth = tool === "eraser" ? size * 4 : size; ctx.lineCap = "round"; ctx.lineJoin = "round";
          ctx.lineTo(x, y); ctx.stroke();
        }}
        onPointerUp={() => { drawing.current = false; }}
        onPointerLeave={() => { drawing.current = false; }}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant={tool === "pen" ? "default" : "ghost"} onClick={() => setTool("pen")}><Pencil className="w-3.5 h-3.5 mr-1"/>Pen</Button>
        <Button size="sm" variant={tool === "eraser" ? "default" : "ghost"} onClick={() => setTool("eraser")}><Eraser className="w-3.5 h-3.5 mr-1"/>Eraser</Button>
        {[2, 4, 8, 14].map((n) => (
          <button key={n} type="button" onClick={() => setSize(n)} className={`grid h-6 w-6 place-items-center rounded-full border ${size === n ? "border-foreground" : "border-border"}`} aria-label={`Brush size ${n}`}><span className="rounded-full bg-foreground" style={{ width: Math.min(n, 14) + 2, height: Math.min(n, 14) + 2 }}/></button>
        ))}
        <span className="basis-full"/>
        {SCRIBBLE_COLORS.map((c) => (
          <button key={c} type="button" onClick={() => { setColor(c); setTool("pen"); }} className={`h-6 w-6 rounded-full border-2 ${color === c && tool === "pen" ? "border-foreground" : "border-border"}`} style={{ background: c }} aria-label={`Draw in ${c}`}/>
        ))}
        <Button size="sm" variant="ghost" className="ml-auto" onClick={() => { const ctx = ref.current!.getContext("2d")!; ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, ref.current!.width, ref.current!.height); }}>
          <Eraser className="w-3.5 h-3.5 mr-1"/>Clear all
        </Button>
        <Button size="sm" variant="ghost" onClick={onCancel}>Cancel</Button>
        {onDelete && <Button size="sm" variant="ghost" className="text-destructive" onClick={onDelete}><X className="w-3.5 h-3.5 mr-1"/>Delete page</Button>}
        <Button size="sm" onClick={() => onSave(ref.current!.toDataURL("image/png"))}><Check className="w-3.5 h-3.5 mr-1"/>Save page</Button>
      </div>
    </div>
  );
}

function DiaryBook() {
  const { account, streak } = useSession();
  const offlineAccountNumber = typeof window !== "undefined" ? localStorage.getItem("anon-account-number") : null;
  const accountNumber = account?.account_number ?? offlineAccountNumber;
  const accountId = account?.id ?? (offlineAccountNumber
    ? (localStorage.getItem(`diary-local-account-id:${offlineAccountNumber}`) || `offline:${offlineAccountNumber}`)
    : null);
  const longestStreak = streak?.longest ?? 0;

  // Remember the stable local diary key while online so entries remain available if a later
  // visit starts without a connection and the account RPC cannot complete.
  useEffect(() => {
    if (account && typeof window !== "undefined") {
      localStorage.setItem(`diary-local-account-id:${account.account_number}`, account.id);
    }
  }, [account?.account_number, account?.id]);
  const [date, setDate] = useState(() => toISODate(new Date()));
  const [entry, setEntry] = useState<EntryData>(emptyEntry());
  const [showScribble, setShowScribble] = useState(false);
  const [scribbleIndex, setScribbleIndex] = useState<number | null>(null); // null = adding a new page
  const [recentDates, setRecentDates] = useState<string[]>([]);
  const [moodHistory, setMoodHistory] = useState<{ entry_date: string; mood: string }[]>([]);
  const [online, setOnline] = useState(typeof navigator === "undefined" ? true : navigator.onLine);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const lastDirRef = useRef<"next" | "prev">("next");
  const [dirty, setDirty] = useState(false);
  const [savedAt, setSavedAt] = useState<Date | null>(null);

  useEffect(() => {
    const on = () => {
      setOnline(true);
      // Offline edits are stored locally; retry syncing when the connection returns.
      if (accountId && accountNumber) {
        const latest = loadLocal(accountId, date);
        if (latest) persist(latest);
      }
    };
    const off = () => setOnline(false);
    window.addEventListener("online", on); window.addEventListener("offline", off);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); };
  }, [accountId, accountNumber, date]);

  useEffect(() => {
    if (!account || !navigator.onLine) return;
    void supabase.rpc("list_diary_dates", { _caller_code: account.account_number }).then(({ data }) => {
      const rows = (data as { entry_date: string; has_content: boolean }[]) ?? [];
      setRecentDates(rows.filter((r) => r.has_content).map((r) => r.entry_date).slice(0, 14));
    });
  }, [account?.account_number]);

  // Load a page: local cache first (instant, works offline), then reconcile with the server —
  // whichever copy was updated more recently wins, so writing offline never gets clobbered by
  // an older server copy once you're back online.
  useEffect(() => {
    if (!accountId) return;
    // If a page was first written during a fully offline visit, migrate its temporary local
    // key to the real account ID once the account becomes available again.
    if (account && offlineAccountNumber) {
      const offlineCopy = loadLocal(`offline:${offlineAccountNumber}`, date);
      const accountCopy = loadLocal(account.id, date);
      if (offlineCopy && (!accountCopy || new Date(offlineCopy.updatedAt) > new Date(accountCopy.updatedAt))) {
        saveLocal(account.id, date, offlineCopy);
      }
    }
    const local = loadLocal(accountId, date);
    if (local) setEntry(local); else setEntry(emptyEntry());
    if (!account || !navigator.onLine) return;
    void supabase.rpc("get_diary_entry", { _caller_code: account.account_number, _entry_date: date }).then(({ data }) => {
      const row = Array.isArray(data) && data.length > 0 ? data[0] as { content: string; stickers: string[]; scribbles: string[]; accent_color: string | null; mood: string | null; text_color?: string | null; updated_at: string } : null;
      const currentLocal = loadLocal(accountId, date);
      if (!row) {
        if (currentLocal && new Date(currentLocal.updatedAt).getTime() > 0) persist(currentLocal);
        return;
      }
      const remote: EntryData = { content: row.content, stickers: Array.isArray(row.stickers) ? row.stickers : [], scribbles: Array.isArray(row.scribbles) ? row.scribbles : [], accentColor: row.accent_color, mood: row.mood, textColor: row.text_color ?? null, updatedAt: row.updated_at };
      if (!currentLocal || new Date(remote.updatedAt) > new Date(currentLocal.updatedAt)) {
        setEntry(remote);
        saveLocal(accountId, date, remote);
      } else if (new Date(currentLocal.updatedAt) > new Date(remote.updatedAt)) {
        // A newer local copy means it was edited while offline; sync it instead of losing it.
        persist(currentLocal);
      }
    });
  }, [account?.account_number, account?.id, accountId, date]);

  function persist(stamped: EntryData, announce = false) {
    if (!accountNumber || !accountId || !navigator.onLine) {
      if (announce) {
        setDirty(false);
        setSavedAt(new Date());
        toast.success("Saved on this device. It will sync when you're back online.");
      }
      return;
    }
    void supabase.rpc("save_diary_entry", {
      _caller_code: accountNumber, _entry_date: date,
      _content: stamped.content, _stickers: stamped.stickers as unknown as string,
      _scribbles: stamped.scribbles as unknown as string, _accent_color: stamped.accentColor as unknown as string,
      _mood: stamped.mood as unknown as string, _text_color: stamped.textColor as unknown as string,
    }).then(({ error }) => {
      if (!error) {
        setRecentDates((prev) => prev.includes(date) ? prev : [date, ...prev].slice(0, 14));
        setDirty(false); setSavedAt(new Date());
        if (announce) toast.success("Saved");
      } else if (announce) {
        toast.error("Couldn't reach the server — it's saved on this device and will sync later.");
      }
    });
  }

  function scheduleSave(next: EntryData) {
    if (!accountId) return;
    const stamped = { ...next, updatedAt: new Date().toISOString() };
    setEntry(stamped);
    setDirty(true);
    saveLocal(accountId, date, stamped);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    if (account && navigator.onLine) saveTimer.current = setTimeout(() => persist(stamped), 1200);
  }

  function saveNow() {
    if (!accountId) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    const stamped = { ...entry, updatedAt: new Date().toISOString() };
    saveLocal(accountId, date, stamped);
    persist(stamped, true);
  }

  function addStamp(id: string) {
    if (entry.stickers.length >= 16) { toast("That page is full of stamps — tap one to remove it."); return; }
    scheduleSave({ ...entry, stickers: [...entry.stickers, id] });
  }

  useEffect(() => {
    if (!account || !navigator.onLine) return;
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
    if (!accountId) return;
    if (!window.confirm("Delete this page? This can't be undone.")) return;
    localStorage.removeItem(localKey(accountId, date));
    setEntry(emptyEntry());
    if (account && navigator.onLine) {
      await supabase.rpc("delete_diary_entry", { _caller_code: accountNumber, _entry_date: date });
      setRecentDates((prev) => prev.filter((d) => d !== date));
    }
    toast.success(account && navigator.onLine ? "Page deleted." : "Page deleted from this device.");
  }

  const isToday = date === toISODate(new Date());
  const accent = entry.accentColor || "#f5efe4";

  return (
    <div className="space-y-5 sm:space-y-6">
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

      <div className="rounded-2xl bg-gradient-to-b from-[#7a5a3a] to-[#5c4128] p-3 sm:p-4 lg:p-5 shadow-md">
        <div
          key={date}
          className={`relative rounded-r-2xl rounded-l-md border border-[#e2d6bf] p-5 sm:p-8 lg:p-10 shadow-[0_10px_24px_-12px_rgba(0,0,0,0.35)] ${lastDirRef.current === "next" ? "sv-page-in-next" : "sv-page-in-prev"}`}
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
            rows={14}
            className="min-h-[360px] sm:min-h-[460px] lg:min-h-[560px] bg-transparent border-none focus-visible:ring-0 resize-y text-base sm:text-[17px] leading-8 shadow-none placeholder:text-black/40" style={{ color: entry.textColor || DEFAULT_INK }}
          />
          {entry.stickers.some((id) => STAMP_IDS.includes(id)) && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {entry.stickers.map((id, i) => STAMP_IDS.includes(id) ? (
                <button key={`${id}-${i}`} type="button" title="Tap to remove" onClick={() => scheduleSave({ ...entry, stickers: entry.stickers.filter((_, k) => k !== i) })} className="hover:opacity-70"><Stamp id={id} size={30}/></button>
              ) : null)}
            </div>
          )}
          {entry.scribbles.length > 0 && (
            <div className="mt-2 flex gap-2 flex-wrap">
              {entry.scribbles.map((s, i) => (
                <button key={i} type="button" onClick={() => { setScribbleIndex(i); setShowScribble(true); }} className="relative rounded-lg border border-border/60 overflow-hidden hover:border-primary">
                  <img src={s} alt={`Scribble page ${i + 1}`} className="h-24 w-24 sm:h-28 sm:w-28 object-cover bg-white"/>
                  <span className="absolute bottom-0.5 right-0.5 text-[9px] bg-black/50 text-white rounded px-1">{i + 1}</span>
                </button>
              ))}
            </div>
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
          <Button size="sm" variant="secondary" onClick={() => { setScribbleIndex(null); setShowScribble(true); }}><Plus className="w-3.5 h-3.5 mr-1"/>Scribble page</Button>
          <Button size="sm" onClick={saveNow}><Check className="w-3.5 h-3.5 mr-1"/>Save</Button>
          <Button size="sm" variant="ghost" className="text-destructive" onClick={deleteEntry}><Trash2 className="w-3.5 h-3.5 mr-1"/>Delete page</Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-muted-foreground">Ink:</span>
        {INK_COLORS.map((c) => {
          const unlocked = !!account?.is_creator || longestStreak >= c.days;
          const active = (entry.textColor || DEFAULT_INK) === c.hex;
          return (
            <button key={c.hex} type="button" disabled={!unlocked}
              title={unlocked ? c.name : `Unlocks at a ${c.days}-day streak`}
              onClick={() => scheduleSave({ ...entry, textColor: c.hex })}
              className={`h-6 w-6 rounded-full border-2 ${active ? "border-primary ring-1 ring-primary" : "border-border"} ${unlocked ? "" : "opacity-30 cursor-not-allowed"}`}
              style={{ background: c.hex }} aria-label={`Ink ${c.name}`}/>
          );
        })}
        <span className="ml-auto text-xs text-muted-foreground">{dirty ? "Saving…" : savedAt ? "Saved ✓" : ""}</span>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-xs text-muted-foreground mr-1">Stamps:</span>
        {STAMP_IDS.map((id) => (
          <button key={id} type="button" onClick={() => addStamp(id)} className="hover:scale-110 transition-transform" aria-label={`Add ${id} stamp`}><Stamp id={id} size={28}/></button>
        ))}
      </div>

      {showScribble && (
        <ScribblePad
          initial={scribbleIndex != null ? entry.scribbles[scribbleIndex] ?? null : null}
          onCancel={() => setShowScribble(false)}
          onDelete={scribbleIndex != null ? () => {
            scheduleSave({ ...entry, scribbles: entry.scribbles.filter((_, i) => i !== scribbleIndex) });
            setShowScribble(false);
          } : undefined}
          onSave={(dataUrl) => {
            if (!dataUrl) { setShowScribble(false); return; }
            const next = [...entry.scribbles];
            if (scribbleIndex != null) next[scribbleIndex] = dataUrl; else next.push(dataUrl);
            scheduleSave({ ...entry, scribbles: next });
            setShowScribble(false);
          }}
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
  const [savedIdx, setSavedIdx] = useState<Record<number, boolean>>({});
  const [approvedPrompts, setApprovedPrompts] = useState<Array<{ prompt_index: number; content: string }>>([]);
  const [suggestion, setSuggestion] = useState("");
  const [submittingSuggestion, setSubmittingSuggestion] = useState(false);

  useEffect(() => {
    if (!account) return;
    void supabase.rpc("list_prompt_answers", { _caller_code: account.account_number }).then(({ data }) => {
      const rows = (data as { prompt_index: number; answer: string }[]) ?? [];
      const map: Record<number, string> = {};
      rows.forEach((r) => { map[r.prompt_index] = r.answer; });
      setAnswers(map);
    });
  }, [account?.account_number]);

  useEffect(() => {
    if (!account) return;
    let alive = true;
    const loadApprovedPrompts = async () => {
      const { data, error } = await (supabase as any).rpc("list_approved_daily_prompts", { _caller_code: account.account_number });
      if (alive && !error && Array.isArray(data)) setApprovedPrompts(data);
    };
    void loadApprovedPrompts();
    const timer = window.setInterval(() => { void loadApprovedPrompts(); }, 15000);
    return () => { alive = false; window.clearInterval(timer); };
  }, [account?.account_number]);

  const promptItems = [
    ...DIARY_PROMPTS.map((content, prompt_index) => ({ content, prompt_index })),
    ...approvedPrompts.map((prompt) => ({ content: prompt.content, prompt_index: prompt.prompt_index })),
  ].sort((a, b) => a.prompt_index - b.prompt_index);

  async function submitSuggestion() {
    const content = suggestion.trim();
    if (!account) { toast.error("Please sign in to suggest a daily prompt."); return; }
    if (content.length < 3 || content.length > 250) { toast.error("Your suggestion must be between 3 and 250 characters."); return; }
    setSubmittingSuggestion(true);
    const { error } = await (supabase as any).rpc("submit_daily_prompt_suggestion", {
      _caller_code: account.account_number,
      _content: content,
    });
    setSubmittingSuggestion(false);
    if (error) { toast.error(error.message || "Couldn't send your suggestion."); return; }
    setSuggestion("");
    toast.success("Suggestion sent to the moderation team and creator for review.");
  }

  function onChange(i: number, value: string) {
    setAnswers((prev) => ({ ...prev, [i]: value }));
    setSavedIdx((prev) => ({ ...prev, [i]: false }));
    if (!account) return;
    if (saveTimers.current[i]) clearTimeout(saveTimers.current[i]);
    saveTimers.current[i] = setTimeout(() => {
      void supabase.rpc("save_prompt_answer", { _caller_code: account.account_number, _prompt_index: i, _answer: value }).then(({ error }) => { if (!error) setSavedIdx((prev) => ({ ...prev, [i]: true })); });
    }, 1000);
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 rounded-lg border border-primary/20 bg-primary/5 px-3 py-2 text-xs text-muted-foreground">
        <Lock className="w-3.5 h-3.5 shrink-0"/>
        <span>A separate private notebook, just for these. No one else can see your answers.</span>
      </div>
      <div className="space-y-2">
        {promptItems.map(({ content: p, prompt_index: i }) => (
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
                <div className="mt-2 flex items-center gap-2">
                  <Button size="sm" onClick={() => {
                    if (!account) return;
                    if (saveTimers.current[i]) clearTimeout(saveTimers.current[i]);
                    void supabase.rpc("save_prompt_answer", { _caller_code: account.account_number, _prompt_index: i, _answer: answers[i] ?? "" }).then(({ error }) => {
                      if (error) toast.error("Couldn't save that right now."); else { setSavedIdx((prev) => ({ ...prev, [i]: true })); toast.success("Saved"); }
                    });
                  }}><Check className="w-3.5 h-3.5 mr-1"/>Save</Button>
                  <span className="text-xs text-muted-foreground">{savedIdx[i] ? "Saved ✓" : ""}</span>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
      <div className="rounded-xl border border-border p-4 space-y-3">
        <div>
          <h3 className="text-sm font-semibold">Suggest a daily prompt</h3>
          <p className="text-xs text-muted-foreground mt-1">Have an idea for a question? Send it to the moderation team and creator. It will only be added if approved.</p>
        </div>
        <Textarea
          value={suggestion}
          onChange={(e) => setSuggestion(e.target.value.slice(0, 250))}
          placeholder="Write a thoughtful daily prompt..."
          rows={3}
          maxLength={250}
        />
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs text-muted-foreground">{suggestion.length}/250</span>
          <Button size="sm" onClick={() => void submitSuggestion()} disabled={submittingSuggestion || suggestion.trim().length < 3}>
            {submittingSuggestion ? "Sending..." : "Send suggestion"}
          </Button>
        </div>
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

  const [customTime, setCustomTime] = useState({ years: 0, days: 1, hours: 0, minutes: 0, seconds: 0 });
  const customSeconds = customTime.years * 365 * 86400 + customTime.days * 86400 + customTime.hours * 3600 + customTime.minutes * 60 + customTime.seconds;
  const customTimeValid = customSeconds >= 86400 && customSeconds <= 100 * 365 * 86400;

  async function load() {
    if (!account) return;
    // Delivery is checked in the app shell, so the alert also works outside the Diary tab.
    const { data } = await supabase.rpc("list_my_time_capsules", { _caller_code: account.account_number });
    setCapsules((data as typeof capsules) ?? []);
  }
  useEffect(() => {
    void load();
    const timer = window.setInterval(() => { void load(); }, 10000);
    return () => window.clearInterval(timer);
  }, [account?.account_number]);

  async function send() {
    if (!account || !draft.trim() || busy) return;
    const durationSeconds = when === "custom" ? customSeconds : Number(when) * 86400;
    if (durationSeconds < 86400 || durationSeconds > 100 * 365 * 86400) {
      toast.error("Choose a duration between 1 day and 100 years.");
      return;
    }
    setBusy(true);
    const deliverAt = new Date(Date.now() + durationSeconds * 1000);
    const { error } = await supabase.rpc("create_time_capsule", { _caller_code: account.account_number, _content: draft.trim(), _deliver_at: deliverAt.toISOString() });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    setDraft("");
    const durationLabel = when === "custom"
      ? [customTime.years && `${customTime.years} year${customTime.years === 1 ? "" : "s"}`, customTime.days && `${customTime.days} day${customTime.days === 1 ? "" : "s"}`, customTime.hours && `${customTime.hours} hour${customTime.hours === 1 ? "" : "s"}`, customTime.minutes && `${customTime.minutes} minute${customTime.minutes === 1 ? "" : "s"}`, customTime.seconds && `${customTime.seconds} second${customTime.seconds === 1 ? "" : "s"}`].filter(Boolean).join(", ")
      : when === "7" ? "1 week" : when === "30" ? "1 month" : when === "90" ? "3 months" : when === "180" ? "6 months" : "1 year";
    toast.success(`Sealed! It'll arrive in ${durationLabel}.`);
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
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="capsule-when" className="text-xs text-muted-foreground">Deliver in</label>
          <select id="capsule-when" value={when} onChange={(e) => setWhen(e.target.value)} className="text-sm rounded-md border border-border bg-background px-2 py-1">
            <option value="7">1 week</option>
            <option value="30">1 month</option>
            <option value="90">3 months</option>
            <option value="180">6 months</option>
            <option value="365">1 year</option>
            <option value="custom">Custom time</option>
          </select>
          <Button size="sm" className="ml-auto" disabled={!draft.trim() || busy || (when === "custom" && !customTimeValid)} onClick={send}>Seal it</Button>
        </div>
        {when === "custom" && (
          <div className="space-y-2 pt-2">
            <p className="text-xs text-muted-foreground">Choose 1 day up to 100 years. A year is counted as 365 days for custom durations.</p>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {([
                { key: "years", label: "Years", max: 100 },
                { key: "days", label: "Days", max: 364 },
                { key: "hours", label: "Hours", max: 23 },
                { key: "minutes", label: "Minutes", max: 59 },
                { key: "seconds", label: "Seconds", max: 59 },
              ] as const).map(({ key, label, max }) => (
                <label key={key} className="flex flex-col gap-1 text-xs text-muted-foreground">
                  {label}
                  <input
                    type="number"
                    min={0}
                    max={max}
                    step={1}
                    inputMode="numeric"
                    value={customTime[key]}
                    onChange={(e) => {
                      const raw = Number(e.target.value);
                      setCustomTime((prev) => ({ ...prev, [key]: Math.max(0, Math.min(max, Number.isFinite(raw) ? Math.floor(raw) : 0)) }));
                    }}
                    className="w-full rounded-md border border-border bg-background px-2 py-2 text-sm text-foreground"
                  />
                </label>
              ))}
            </div>
            {!customTimeValid && <p className="text-xs text-destructive">The duration must be at least 1 day and no more than 100 years.</p>}
          </div>
        )}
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

// Full-screen, like the chat rooms — not a popup. The creator asked for this specifically so
// the diary feels like its own real space rather than a modal dialog stacked on top of the app.
export function DiaryFullScreen({ onBack }: { onBack: () => void }) {
  return (
    <div className="flex-1 flex flex-col min-h-0 max-w-6xl w-full mx-auto">
      <div className="flex items-center gap-3 border-b border-border px-4 py-3 sm:px-6 sm:py-4">
        <Button variant="ghost" size="icon" onClick={onBack} aria-label="Back" className="shrink-0">
          <ArrowLeft className="w-5 h-5"/>
        </Button>
        <span className="text-xl sm:text-2xl font-medium flex items-center gap-2">📔 Diary</span>
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-5 sm:px-6 sm:py-6 lg:px-8">
        <Tabs defaultValue="diary">
          <TabsList className="w-full">
            <TabsTrigger value="diary" className="flex-1">Diary</TabsTrigger>
            <TabsTrigger value="prompts" className="flex-1">Daily prompts</TabsTrigger>
            <TabsTrigger value="capsule" className="flex-1">Time capsule</TabsTrigger>
          </TabsList>
          <TabsContent value="diary" className="mt-5 sm:mt-6"><DiaryBook/></TabsContent>
          <TabsContent value="prompts" className="mt-5 sm:mt-6"><PromptsNotebook/></TabsContent>
          <TabsContent value="capsule" className="mt-5 sm:mt-6"><TimeCapsuleNotebook/></TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
