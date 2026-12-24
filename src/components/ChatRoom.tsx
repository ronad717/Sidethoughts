import { useCallback, useEffect, useMemo, useRef, useState, memo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useSession, type Account } from "@/lib/session";
import { getSessionElapsedMs } from "@/lib/sessionTime";
import { detectSlur, REACTION_EMOJIS, SAFE_GIFS, usernameStyle } from "@/lib/anon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { MoreHorizontal, SmilePlus, Send, Image as ImageIcon, ShieldCheck, BadgeCheck, Reply, X, ChevronDown, Zap, Trash2 } from "lucide-react";

// Gives a handler a permanently stable identity for React.memo, while always calling the
// latest version of its logic — no stale closures, no dependency arrays to get wrong.
function useStableCallback<T extends (...args: never[]) => unknown>(fn: T): T {
  const ref = useRef(fn);
  useEffect(() => { ref.current = fn; });
  return useCallback(((...args: never[]) => ref.current(...args)) as T, []);
}

interface Message {
  id: string;
  room: string;
  account_id: string;
  username: string;
  content: string | null;
  gif_url: string | null;
  is_creator: boolean;
  is_moderator: boolean;
  reactions: Record<string, string[]>;
  created_at: string;
  reply_to_id: string | null;
  reply_snippet: string | null;
  reply_username: string | null;
  text_color: string | null;
  pronouns: string | null;
  flair: string | null;
  font_family: string | null;
}

type RoomType = string;

// Rate-limit constants
const MAX_GIF_PER_WINDOW = 3;      // 3 per 10min
const GIF_WINDOW_MS = 10 * 60_000;
const MAX_WORDS = 300;
const NEW_SESSION_MSG_INTERVAL_MS = 15_000;          // under 30 minutes on the site: 1 message per 15s
const ESTABLISHED_SESSION_MSG_INTERVAL_MS = 7_000;   // 30+ minutes on the site: 1 message per 7s
const SESSION_ESTABLISHED_AFTER_MS = 30 * 60_000;
const CURRENT_YEAR = new Date().getFullYear();
const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];

export function ChatRoom({ room, customRoomInfo }: { room: RoomType; customRoomInfo?: { name: string; description: string | null } | null }) {
  const { account, refresh } = useSession();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [blockedIds, setBlockedIds] = useState<Set<string>>(new Set());
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const autoStickRef = useRef(true);
  const [newCount, setNewCount] = useState(0);
  const [showJump, setShowJump] = useState(false);
  const [gifQuery, setGifQuery] = useState("");
  const [gifPickerOpen, setGifPickerOpen] = useState(false);
  const [gifResults, setGifResults] = useState(SAFE_GIFS.slice(0, 24));
  const [gifLoading, setGifLoading] = useState(false);
  const [gifApiConfigured, setGifApiConfigured] = useState(true);

  // Debounced live search against the real Giphy API (server-side key, "g"-rated only). Falls
  // back to the bundled static list if GIPHY_API_KEY isn't configured, so the picker still works
  // out of the box.
  useEffect(() => {
    const t = setTimeout(() => {
      setGifLoading(true);
      fetch(`/api/gifs/search?q=${encodeURIComponent(gifQuery.trim())}`)
        .then((r) => r.json())
        .then((json: { ok: boolean; configured: boolean; results: { title: string; url: string }[] }) => {
          setGifApiConfigured(json.configured);
          if (json.configured && json.ok && json.results.length > 0) {
            setGifResults(json.results);
          } else if (!json.configured) {
            const q = gifQuery.trim().toLowerCase();
            setGifResults(q ? SAFE_GIFS.filter((g) => g.title.toLowerCase().includes(q)) : SAFE_GIFS.slice(0, 24));
          } else {
            setGifResults([]);
          }
        })
        .catch(() => {
          const q = gifQuery.trim().toLowerCase();
          setGifResults(q ? SAFE_GIFS.filter((g) => g.title.toLowerCase().includes(q)) : SAFE_GIFS.slice(0, 24));
        })
        .finally(() => setGifLoading(false));
    }, 350);
    return () => clearTimeout(t);
  }, [gifQuery]);

  // Rate-limit tracking
  const msgTimesRef = useRef<number[]>([]);
  const gifTimesRef = useRef<number[]>([]);

  // Report / Ban / Strike modals
  const [reportTarget, setReportTarget] = useState<{ id: string; username: string } | null>(null);
  const [reportReason, setReportReason] = useState("");
  const [banTarget, setBanTarget] = useState<{ id: string; username: string } | null>(null);
  const [banReason, setBanReason] = useState("");
  const [banAmount, setBanAmount] = useState("7");
  const [banUnit, setBanUnit] = useState<"minutes" | "hours" | "days" | "weeks" | "months" | "years">("days");
  const [friendTarget, setFriendTarget] = useState<{ id: string; username: string } | null>(null);
  const [bioTarget, setBioTarget] = useState<{ username: string; bio: string | null; pronouns: string | null; flair: string | null } | null>(null);
  const [bioLoading, setBioLoading] = useState(false);
  const [friendDay, setFriendDay] = useState<string>("");
  const [friendMonth, setFriendMonth] = useState<string>("");
  const [friendYear, setFriendYear] = useState<string>("");
  const [memberAges, setMemberAges] = useState<Record<string, number | null>>({});
  const [memberStreaks, setMemberStreaks] = useState<Record<string, { current: number; longest: number }>>({});

  const isMod = !!(account?.is_creator || account?.is_moderator);

  // Mods & creator can see the age and streak of message authors — load them as messages come
  // in. This goes through an RPC rather than a direct table read: accounts' RLS policy blocks
  // direct SELECTs entirely (by design), and login_streaks has no direct access at all.
  useEffect(() => {
    if (!isMod || !account) return;
    const missing = Array.from(new Set(messages.map(m => m.account_id))).filter(id => !(id in memberAges));
    if (missing.length === 0) return;
    supabase.rpc("get_member_details", { _caller_code: account.account_number, _account_ids: missing }).then(({ data }) => {
      if (!data) return;
      const rows = data as { id: string; age: number | null; current_streak: number; longest_streak: number }[];
      setMemberAges(prev => {
        const next = { ...prev };
        rows.forEach(a => { next[a.id] = a.age; });
        return next;
      });
      setMemberStreaks(prev => {
        const next = { ...prev };
        rows.forEach(a => { next[a.id] = { current: a.current_streak, longest: a.longest_streak }; });
        return next;
      });
    });
  }, [messages, isMod, account, memberAges]);

  // Gentle break reminder every 2 hours of continuous session.
  useEffect(() => {
    if (!account) return;
    const t = setInterval(() => {
      toast("Time for a break 💜", {
        description: "You've been here for a while. Take a few minutes for yourself.",
        duration: 10_000,
      });
    }, 2 * 60 * 60 * 1000);
    return () => clearInterval(t);
  }, [account?.id]);

  // Load & subscribe
  useEffect(() => {
    let mounted = true;
    // Reset scroll-stick on room switch so the newest message shows.
    autoStickRef.current = true;
    setNewCount(0);
    setShowJump(false);
    async function load() {
      if (room === "mod") {
        if (!account || !isMod) return;
        const { data } = await supabase.rpc("list_mod_messages", { _caller_code: account.account_number });
        if (mounted && data) setMessages(((data as Message[]) ?? []).slice().reverse());
      } else {
        const { data } = await supabase.from("messages").select("*").eq("room", room).order("created_at", { ascending: false }).limit(35);
        if (mounted && data) setMessages((data as Message[]).reverse());
      }
    }
    void load();

    if (room === "mod") {
      // No realtime for mod room (RLS hides rows) — poll every 3s.
      const t = setInterval(load, 3000);
      return () => { mounted = false; clearInterval(t); };
    }

    const ch = supabase.channel(`room:${room}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `room=eq.${room}` }, (payload) => {
        setMessages(prev => {
          const next = [...prev, payload.new as Message];
          return next.slice(-35);
        });
        if (!autoStickRef.current && (payload.new as Message).account_id !== account?.id) {
          setNewCount(c => c + 1);
        }
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "messages", filter: `room=eq.${room}` }, (payload) => {
        setMessages(prev => prev.map(m => m.id === (payload.new as Message).id ? payload.new as Message : m));
      })
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "messages" }, (payload) => {
        setMessages(prev => prev.filter(m => m.id !== (payload.old as Message).id));
      })
      .subscribe();
    return () => { mounted = false; supabase.removeChannel(ch); };
  }, [room, account?.id, isMod, account?.account_number]);

  // Blocks
  useEffect(() => {
    if (!account) return;
    async function loadBlocks() {
      const { data } = await supabase.from("blocks").select("blocked_id").eq("blocker_id", account!.id);
      setBlockedIds(new Set((data ?? []).map((b: { blocked_id: string }) => b.blocked_id)));
    }
    void loadBlocks();
  }, [account]);

  // Presence heartbeat
  useEffect(() => {
    if (!account || room === "mod") return;
    async function beat() {
      await supabase.rpc("upsert_presence", { _caller_code: account!.account_number, _room: room });
    }
    void beat();
    const t = setInterval(beat, 8_000);
    return () => { clearInterval(t); void supabase.rpc("clear_presence", { _caller_code: account!.account_number }); };
  }, [account, room]);

  // Scroll handling — auto-stick to bottom unless the user has scrolled up. Deliberately simple:
  // a single scroll-to-bottom on new messages, plus one deferred re-check for late-loading
  // images/fonts. An earlier version used a ResizeObserver that tore down and rebuilt on every
  // message change, which could fight the user's own scroll position — this is safer even
  // though it's less pixel-perfect for very late-loading content.
  useEffect(() => {
    if (!scrollRef.current) return;
    const el = scrollRef.current;
    if (autoStickRef.current) {
      el.scrollTop = el.scrollHeight;
      setNewCount(0);
      const t = setTimeout(() => {
        if (autoStickRef.current && scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
      }, 150);
      return () => clearTimeout(t);
    }
  }, [messages]);

  function onScroll() {
    const el = scrollRef.current;
    if (!el) return;
    const dist = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = dist < 60;
    autoStickRef.current = nearBottom;
    setShowJump(!nearBottom);
    if (nearBottom) setNewCount(0);
  }

  function jumpToBottom() {
    if (!scrollRef.current) return;
    scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    autoStickRef.current = true;
    setNewCount(0);
    setShowJump(false);
  }

  const visibleMessages = useMemo(() => {
    if (account?.is_creator) return messages;
    return messages.filter(m => !blockedIds.has(m.account_id));
  }, [messages, blockedIds, account]);

  function checkRateLimit(kind: "msg" | "gif"): string | null {
    try {
      if (account?.is_creator || account?.is_moderator) return null; // creator and mod team exempt
      const now = Date.now();
      if (kind === "msg") {
        const established = getSessionElapsedMs() >= SESSION_ESTABLISHED_AFTER_MS;
        const interval = established ? ESTABLISHED_SESSION_MSG_INTERVAL_MS : NEW_SESSION_MSG_INTERVAL_MS;
        msgTimesRef.current = msgTimesRef.current.filter(t => now - t < interval);
        if (msgTimesRef.current.length >= 1) {
          return `Slow down — only 1 message every ${Math.round(interval / 1000)} seconds.`;
        }
      } else {
        gifTimesRef.current = gifTimesRef.current.filter(t => now - t < GIF_WINDOW_MS);
        if (gifTimesRef.current.length >= MAX_GIF_PER_WINDOW) return "GIF limit reached — only 3 GIFs every 10 minutes.";
      }
      return null;
    } catch {
      // A rate-limit check failing should never mean the whole chat becomes unusable —
      // fail open (allow the message) rather than silently blocking everything.
      return null;
    }
  }

  async function send() {
    const text = input.trim();
    if (!text || !account) return;
    const words = text.split(/\s+/).filter(Boolean).length;
    if (!account.is_creator && words > MAX_WORDS) {
      toast.error(`Messages are limited to ${MAX_WORDS} words.`);
      return;
    }
    const slur = detectSlur(text);
    if (slur && !account.is_creator) {
      const lift = new Date(); lift.setFullYear(lift.getFullYear() + 10);
      await supabase.rpc("self_ban", { _caller_code: account.account_number, _reason: "slur detected", _lift_at: lift.toISOString() });
      toast.error("Slur detected — you have been banned.");
      setTimeout(() => window.location.reload(), 800);
      return;
    }
    const err = checkRateLimit("msg");
    if (err) { toast.error(err); return; }

    const replySnippet = replyTo ? (replyTo.content ?? (replyTo.gif_url ? "[gif]" : "")).slice(0, 120) : null;
    const currentReply = replyTo;
    setInput(""); setReplyTo(null);
    msgTimesRef.current.push(Date.now());
    autoStickRef.current = true;
    if (room === "mod") {
      const { data: inserted, error } = await supabase.rpc("send_mod_message", {
        _caller_code: account.account_number,
        _content: text,
        _gif_url: null as unknown as string,
        _reply_to_id: (currentReply?.id ?? null) as unknown as string,
        _reply_username: (currentReply?.username ?? null) as unknown as string,
        _reply_snippet: (replySnippet ?? null) as unknown as string,
      });
      if (error) { toast.error(error.message); return; }
      const row = Array.isArray(inserted) ? inserted[0] : inserted;
      if (row) setMessages(prev => prev.some(m => m.id === (row as Message).id) ? prev : [...prev, row as Message].slice(-35));
    } else {
      const { error } = await supabase.from("messages").insert({
        room, account_id: account.id, username: account.username,
        content: text, reactions: {} as Record<string, string[]>,
        text_color: account.text_color ?? null,
        font_family: account.font_family ?? null,
        flair: account.flair ?? null,
        reply_to_id: currentReply?.id ?? null,
        reply_username: currentReply?.username ?? null,
        reply_snippet: replySnippet,
      });
      if (error) { toast.error(error.message); return; }
    }
  }

  async function sendGif(url: string) {
    if (!account) return;
    const err = checkRateLimit("gif");
    if (err) { toast.error(err); return; }
    const replySnippet = replyTo ? (replyTo.content ?? (replyTo.gif_url ? "[gif]" : "")).slice(0, 120) : null;
    const currentReply = replyTo;
    setReplyTo(null);
    gifTimesRef.current.push(Date.now());
    autoStickRef.current = true;
    if (room === "mod") {
      const { data: inserted, error } = await supabase.rpc("send_mod_message", {
        _caller_code: account.account_number,
        _content: null as unknown as string,
        _gif_url: url,
        _reply_to_id: (currentReply?.id ?? null) as unknown as string,
        _reply_username: (currentReply?.username ?? null) as unknown as string,
        _reply_snippet: (replySnippet ?? null) as unknown as string,
      });
      if (error) { toast.error(error.message); return; }
      const row = Array.isArray(inserted) ? inserted[0] : inserted;
      if (row) setMessages(prev => prev.some(m => m.id === (row as Message).id) ? prev : [...prev, row as Message].slice(-35));
    } else {
      const { error } = await supabase.from("messages").insert({
        room, account_id: account.id, username: account.username,
        content: null, gif_url: url, reactions: {} as Record<string, string[]>,
        flair: account.flair ?? null,
        font_family: account.font_family ?? null,
        reply_to_id: currentReply?.id ?? null,
        reply_username: currentReply?.username ?? null,
        reply_snippet: replySnippet,
      });
      if (error) toast.error(error.message);
    }
  }

  // Reactions: one emoji per user, toggle off if same. Server-side via RPC.
  async function react(msg: Message, emoji: string) {
    if (!account) return;
    const { error } = await supabase.rpc("toggle_reaction", {
      _caller_code: account.account_number, _message_id: msg.id, _emoji: emoji,
    });
    if (error) toast.error(error.message);
  }

  async function blockUser(m: Message) {
    if (!account || m.account_id === account.id) return;
    await supabase.from("blocks").insert({
      blocker_id: account.id, blocked_id: m.account_id, blocked_username: m.username,
    });
    setBlockedIds(prev => new Set(prev).add(m.account_id));
    toast.success(`Blocked ${m.username}`);
  }

  function openFriend(m: Message) {
    if (!account) return;
    setFriendTarget({ id: m.account_id, username: m.username });
    setFriendDay("");
    setFriendMonth("");
    setFriendYear("");
  }

  async function openBio(m: Message) {
    if (!account) return;
    setBioLoading(true);
    setBioTarget({ username: m.username, bio: null, pronouns: m.pronouns ?? null, flair: null });
    const { data } = await supabase.rpc("get_account_bio", { _caller_code: account.account_number, _target_id: m.account_id });
    const row = Array.isArray(data) && data.length > 0 ? data[0] as { username: string; bio: string | null; pronouns: string | null; flair: string | null } : null;
    setBioLoading(false);
    if (row) setBioTarget(row);
  }

  async function sendFriendRequest() {
    if (!account || !friendTarget) return;
    if (account.age == null) {
      const day = parseInt(friendDay, 10);
      const month = parseInt(friendMonth, 10);
      const year = parseInt(friendYear, 10);
      const dob = new Date(year, month - 1, day);
      const validDob =
        Number.isFinite(day) && day >= 1 && day <= 31 &&
        Number.isFinite(month) && month >= 1 && month <= 12 &&
        Number.isFinite(year) && year >= 1900 && year <= CURRENT_YEAR &&
        dob.getFullYear() === year && dob.getMonth() === month - 1 && dob.getDate() === day;
      if (!validDob) {
        toast.error("Please enter your date of birth before sending a friend request.");
        return;
      }
      const { data: savedAge, error: pErr } = await supabase.rpc("set_age_from_birthdate", {
        _caller_code: account.account_number,
        _birth_year: year,
        _birth_month: month,
        _birth_day: day,
      });
      if (pErr) { toast.error(pErr.message); return; }
      if (typeof savedAge === "number" && savedAge < 15) {
        toast.error("Age is under 15 — you have been banned.");
        setTimeout(() => window.location.reload(), 800);
        return;
      }
      await refresh();
    }
    const { error } = await supabase.rpc("send_friend_request", { _caller_code: account.account_number, _to_id: friendTarget.id });
    if (error) {
      if (/target-no-age/i.test(error.message)) {
        toast.error("You can not friend this user because they do not have their age entered.");
      } else if (/already-friends/i.test(error.message)) {
        toast.success("you are already friends with this user. You can message them now though the DMS section.");
      } else if (/age gap/i.test(error.message)) {
        toast.error("You cannot friend this user due to our community guidelines.");
      } else {
        toast.error(error.message);
      }
      return;
    }
    toast.success(`Friend request sent to ${friendTarget.username}.`);
    setFriendTarget(null); setFriendDay(""); setFriendMonth(""); setFriendYear("");
  }

  async function inviteToChess(msg: { account_id: string; username: string }) {
    if (!account) return;
    const { error } = await supabase.rpc("send_chess_invite", {
      _caller_code: account.account_number,
      _to_id: msg.account_id,
    });
    if (error) { toast.error(error.message); return; }
    toast.success(`Chess invite sent to ${msg.username}. Open Quiet Space then Chess to play.`);
  }

  async function submitReport() {
    if (!reportTarget || !account || !reportReason.trim()) return;
    await supabase.from("reports").insert({
      reporter_id: account.id, reported_id: reportTarget.id,
      reporter_username: account.username, reported_username: reportTarget.username,
      reason: reportReason.trim(),
    });
    toast.success("Report sent to moderation.");
    setReportTarget(null); setReportReason("");
  }

  async function submitBan() {
    if (!banTarget || !banReason.trim() || !account) return;
    const lift = new Date();
    const n = Math.max(1, parseInt(banAmount) || 1);
    const map: Record<string, () => void> = {
      minutes: () => lift.setMinutes(lift.getMinutes() + n),
      hours: () => lift.setHours(lift.getHours() + n),
      days: () => lift.setDate(lift.getDate() + n),
      weeks: () => lift.setDate(lift.getDate() + n * 7),
      months: () => lift.setMonth(lift.getMonth() + n),
      years: () => lift.setFullYear(lift.getFullYear() + n),
    };
    map[banUnit]();
    const { error } = await supabase.rpc("create_ban", { _caller_code: account.account_number, _target_id: banTarget.id, _reason: banReason.trim(), _lift_at: lift.toISOString() });
    if (error) { toast.error(error.message); return; }
    toast.success(`Banned ${banTarget.username}.`);
    setBanTarget(null); setBanReason(""); setBanAmount("7");
  }

  async function strikeUser(m: Message) {
    if (!account) return;
    const { data, error } = await supabase.rpc("add_strike", { _caller_code: account.account_number, _target_id: m.account_id });
    if (error) { toast.error(error.message); return; }
    const total = (data as number) ?? 0;
    if (total >= 3) {
      toast.error(`${m.username} now has ${total} strikes — please ban this user.`, { duration: 8000 });
      setBanTarget({ id: m.account_id, username: m.username });
      setBanReason(`Reached ${total} strikes`);
    } else {
      toast.success(`Strike added — ${m.username} has ${total} strike${total === 1 ? "" : "s"}.`);
    }
  }

  async function unstrikeUser(m: Message) {
    if (!account) return;
    const { data, error } = await supabase.rpc("remove_strike", { _caller_code: account.account_number, _target_id: m.account_id });
    if (error) { toast.error(error.message); return; }
    const total = (data as number) ?? 0;
    toast.success(`-1 strike — ${m.username} now has ${total} strike${total === 1 ? "" : "s"}.`);
  }

  async function deleteMessage(m: Message) {
    if (!account?.is_creator) return; // only creator
    const { error } = await supabase.rpc("delete_message", {
      _caller_code: account.account_number, _message_id: m.id,
    });
    if (error) toast.error(error.message);
  }

  const roomLabel = room === "mod" ? "mod chat" : customRoomInfo?.name ?? room;

  // Stable handler identities so MessageItem's React.memo can actually skip re-rendering
  // messages that haven't changed — without these, memo would be a no-op since a new
  // function reference on every prop would always look "changed" to a shallow comparison.
  const stableReact = useStableCallback(react);
  const stableBlock = useStableCallback(blockUser);
  const stableReport = useStableCallback((msg: Message) => { setReportTarget({ id: msg.account_id, username: msg.username }); });
  const stableFriend = useStableCallback(openFriend);
  const stableChessInvite = useStableCallback(inviteToChess);
  const stableBan = useStableCallback((msg: Message) => { setBanTarget({ id: msg.account_id, username: msg.username }); });
  const stableStrike = useStableCallback(strikeUser);
  const stableUnstrike = useStableCallback(unstrikeUser);
  const stableDelete = useStableCallback(deleteMessage);
  const stableViewBio = useStableCallback(openBio);
  const stableJumpTo = useStableCallback((id: string) => {
    const el = document.getElementById(`msg-${id}`);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
  });

  return (
    <div className="flex-1 flex flex-col min-h-0 relative">
      <h1 className="sr-only">
        {room === "mod" ? "Moderator chatroom" : room === "vent" ? "Vent chatroom — anonymous venting" : room === "chat" ? "Casual chatroom — anonymous chat" : customRoomInfo?.description || "Anonymous chatroom"}
      </h1>
      <div ref={scrollRef} onScroll={onScroll} className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 sm:px-4 md:px-8 py-4 sm:py-6 space-y-3">
        {visibleMessages.length === 0 && (
          <div className="text-center text-muted-foreground text-sm py-16">
            No messages yet in {roomLabel}. Be the first to say something.
          </div>
        )}
        {visibleMessages.map(m => (
          <MessageItem
            key={m.id}
            m={m}
            me={account}
            onReact={stableReact}
            onBlock={stableBlock}
            onReport={stableReport}
            onFriend={stableFriend}
            onChessInvite={stableChessInvite}
            onBan={stableBan}
            onStrike={stableStrike}
            onUnstrike={stableUnstrike}
            onReply={setReplyTo}
            onDelete={stableDelete}
            memberAge={isMod ? memberAges[m.account_id] ?? null : null}
            memberStreak={isMod ? memberStreaks[m.account_id] ?? null : null}
            showAge={isMod}
            onJumpTo={stableJumpTo}
            onViewBio={stableViewBio}
          />
        ))}
      </div>

      {showJump && (
        <button
          onClick={jumpToBottom}
          className="absolute right-4 bottom-24 z-10 flex items-center gap-1 rounded-full bg-primary text-primary-foreground px-3 py-1.5 shadow-lg text-xs font-medium hover:opacity-90"
          aria-label="Jump to newest messages"
        >
          <ChevronDown className="w-4 h-4" />
          {newCount > 0 ? `+${newCount} new message${newCount === 1 ? "" : "s"}` : "Newest"}
        </button>
      )}

      {replyTo && (
        <div className="border-t border-border px-3 py-2 flex items-center gap-2 bg-secondary/40">
          <Reply className="w-4 h-4 text-muted-foreground shrink-0" />
          <div className="text-xs flex-1 min-w-0">
            <div className="text-muted-foreground">Replying to <b className="text-foreground">{replyTo.username}</b></div>
            <div className="truncate">{replyTo.content ?? "[gif]"}</div>
          </div>
          <Button variant="ghost" size="icon" aria-label="Cancel reply" onClick={() => setReplyTo(null)}>
            <X className="w-4 h-4" />
          </Button>
        </div>
      )}

      <div className="border-t border-border p-2 sm:p-3 md:p-4 flex gap-1.5 sm:gap-2 items-center bg-card/90 backdrop-blur sticky bottom-0 z-20 pb-[calc(0.5rem+env(safe-area-inset-bottom))]">
        <Popover open={gifPickerOpen} onOpenChange={setGifPickerOpen}>
          <PopoverTrigger asChild>
            <Button variant="ghost" size="icon" aria-label="Send GIF"><ImageIcon className="w-5 h-5"/></Button>
          </PopoverTrigger>
          <PopoverContent className="w-80 max-w-[calc(100vw-2rem)] p-2">
            <Input
              value={gifQuery}
              onChange={e => setGifQuery(e.target.value)}
              placeholder="Search GIFs..."
              className="mb-2 h-9"
            />
            <div className="grid grid-cols-3 gap-2 max-h-72 overflow-y-auto">
              {gifResults.map((g, i) => (
                <button key={`${g.url}-${i}`} onClick={() => { void sendGif(g.url); setGifPickerOpen(false); }} title={g.title} className="rounded-md overflow-hidden border border-border hover:border-primary h-20">
                  <PickerThumb src={g.url} alt={g.title}/>
                </button>
              ))}
              {gifResults.length === 0 && !gifLoading && (
                <p className="col-span-3 py-6 text-center text-xs text-muted-foreground">No GIFs match that.</p>
              )}
            </div>
          </PopoverContent>
        </Popover>
        <Input
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); } }}
          placeholder={room === "vent" ? "let it out..." : room === "mod" ? "mod-only chat..." : "say something..."}
          className="flex-1"
        />
        <Button onClick={send} size="icon" aria-label="Send"><Send className="w-4 h-4"/></Button>
      </div>

      <Dialog open={!!reportTarget} onOpenChange={o => !o && setReportTarget(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Report {reportTarget?.username}</DialogTitle></DialogHeader>
          <Textarea value={reportReason} onChange={e => setReportReason(e.target.value)} placeholder="What's the reason for this report?" rows={4}/>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setReportTarget(null)}>Cancel</Button>
            <Button onClick={submitReport} disabled={!reportReason.trim()}>Send report</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!banTarget} onOpenChange={o => !o && setBanTarget(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Ban {banTarget?.username}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <Textarea value={banReason} onChange={e => setBanReason(e.target.value)} placeholder="Ban reason" rows={3}/>
            <div className="flex gap-2 items-center">
              <Input type="number" min={1} value={banAmount} onChange={e => setBanAmount(e.target.value)} className="w-24"/>
              <Select value={banUnit} onValueChange={v => setBanUnit(v as typeof banUnit)}>
                <SelectTrigger className="flex-1"><SelectValue/></SelectTrigger>
                <SelectContent>
                  {(["minutes","hours","days","weeks","months","years"] as const).map(u => (
                    <SelectItem key={u} value={u}>{u}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setBanTarget(null)}>Cancel</Button>
            <Button onClick={submitBan} disabled={!banReason.trim()}>Ban user</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!friendTarget} onOpenChange={o => !o && setFriendTarget(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Send friend request to {friendTarget?.username}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            {account?.age == null ? (
              <>
                <div className="rounded-md border border-primary/40 bg-accent/30 p-3 text-sm">
                  Enter your date of birth to send friend requests. Your age is private and can not be visible to any users; only the moderation team and creator can view the age for moderation purposes.
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <label className="text-xs text-muted-foreground">
                    Day
                    <Input type="number" min={1} max={31} value={friendDay} onChange={e => setFriendDay(e.target.value)} placeholder="DD" className="mt-1"/>
                  </label>
                  <label className="text-xs text-muted-foreground">
                    Month
                    <Select value={friendMonth} onValueChange={setFriendMonth}>
                      <SelectTrigger className="mt-1"><SelectValue placeholder="Month"/></SelectTrigger>
                      <SelectContent>{MONTHS.map((n, i) => <SelectItem key={n} value={String(i + 1)}>{n}</SelectItem>)}</SelectContent>
                    </Select>
                  </label>
                  <label className="text-xs text-muted-foreground">
                    Year
                    <Input type="number" min={1900} max={CURRENT_YEAR} value={friendYear} onChange={e => setFriendYear(e.target.value)} placeholder="YYYY" className="mt-1"/>
                  </label>
                </div>
              </>
            ) : (
              <div className="text-sm text-muted-foreground">
                They'll get a friend request in their <b>Friend requests</b> tab. You can only DM each other once they accept.
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setFriendTarget(null)}>Cancel</Button>
            <Button onClick={sendFriendRequest}>Send request</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!bioTarget} onOpenChange={(open) => { if (!open) setBioTarget(null); }}>
        <DialogContent className="w-[calc(100vw-1rem)] sm:w-full max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {bioTarget?.username} {bioTarget?.flair && <span>{bioTarget.flair}</span>}
            </DialogTitle>
          </DialogHeader>
          {bioLoading ? (
            <div className="text-sm text-muted-foreground py-4 text-center">Loading…</div>
          ) : (
            <div className="space-y-2">
              {bioTarget?.pronouns && <div className="text-xs text-muted-foreground">{bioTarget.pronouns}</div>}
              <p className="text-sm text-foreground whitespace-pre-wrap break-words">
                {bioTarget?.bio || "This person hasn't written a bio yet."}
              </p>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

// Message pruning is handled server-side now; clients cannot delete messages.

// Some GIF links can go dead over time (the host removes/renames the file). Rather than a
// silently blank image — which reads as "sending GIFs is broken" even though the message sent
// fine — this shows a clear, honest fallback so the failure is visible for what it is.
function GifImage({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div className="mt-2 rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground max-w-[220px]">
        This GIF couldn't load — the link may be broken.
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
      className="mt-2 rounded-lg max-h-56 max-w-full w-auto"
    />
  );
}

// Picker thumbnails: a dead link here just fades to a neutral placeholder instead of leaving
// an ugly blank square in the grid, and clicking it still won't send a broken GIF.
function PickerThumb({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return <div className="w-full h-20 grid place-items-center bg-muted/40 text-[10px] text-muted-foreground text-center px-1">unavailable</div>;
  }
  return <img src={src} alt={alt} loading="lazy" onError={() => setFailed(true)} className="w-full h-20 object-cover"/>;
}

const MessageItem = memo(function MessageItem({ m, me, onReact, onBlock, onReport, onFriend, onChessInvite, onBan, onStrike, onUnstrike, onReply, onDelete, onJumpTo, onViewBio, memberAge, memberStreak, showAge }: {
  m: Message; me: Account | null;
  onReact: (m: Message, e: string) => void;
  onBlock: (m: Message) => void;
  onReport: (m: Message) => void;
  onFriend: (m: Message) => void;
  onChessInvite: (m: Message) => void;
  onBan: (m: Message) => void;
  onStrike: (m: Message) => void;
  onUnstrike: (m: Message) => void;
  onReply: (m: Message) => void;
  onDelete: (m: Message) => void;
  onJumpTo: (id: string) => void;
  onViewBio: (m: Message) => void;
  memberAge: number | null;
  memberStreak: { current: number; longest: number } | null;
  showAge: boolean;
}) {
  const isMine = me && m.account_id === me.id;
  const canModerate = !!(me?.is_creator || me?.is_moderator);
  const canDelete = !!me?.is_creator;
  const time = new Date(m.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const reactions = Object.entries(m.reactions || {}).filter(([, u]) => (u as string[]).length > 0);

  return (
    <div id={`msg-${m.id}`} className={`flex ${isMine ? "justify-end" : "justify-start"}`}>
      <div data-message-bubble className={`max-w-[80%] rounded-2xl border ${isMine ? "border-primary/60 bg-accent/40" : "border-border bg-card"} px-4 py-2.5`}>
        {m.reply_to_id && (
          <button
            type="button"
            onClick={() => onJumpTo(m.reply_to_id!)}
            className="mb-1.5 block w-full text-left border-l-2 border-primary/60 pl-2 py-1 rounded-sm bg-secondary/40 hover:bg-secondary/60"
          >
            <div className="text-[10px] text-muted-foreground">Replying to {m.reply_username}</div>
            <div className="text-xs text-foreground/80 truncate">{m.reply_snippet}</div>
          </button>
        )}
        <div className="flex items-center gap-1.5 text-xs">
          <span
            className="font-medium"
            style={usernameStyle({ isCreator: m.is_creator, textColor: m.text_color })}
          >{m.username}</span>
          {m.flair && <span title="Streak reward">{m.flair}</span>}
          {m.pronouns && <span className="text-muted-foreground text-[10px]">({m.pronouns})</span>}
          {showAge && memberAge != null && (
            <span className="text-[10px] text-muted-foreground" title="Only mods & creator can see this">· age {memberAge}</span>
          )}
          {showAge && memberStreak && (memberStreak.current > 0 || memberStreak.longest > 0) && (
            <span className="text-[10px] text-muted-foreground" title="Only mods & creator can see this — current streak (longest ever)">
              · 🔥 {memberStreak.current}d{memberStreak.longest > memberStreak.current ? ` (${memberStreak.longest}d best)` : ""}
            </span>
          )}
          {m.is_creator && <BadgeCheck className="w-3.5 h-3.5 text-primary" aria-label="Site developer"/>}
          {m.is_moderator && !m.is_creator && <span title="Moderator">🛡️</span>}
          <span className="text-muted-foreground">· {time}</span>
          <div className="ml-auto flex items-center gap-0.5">
            <button
              onClick={() => onReply(m)}
              className="p-1.5 rounded hover:bg-secondary text-muted-foreground"
              aria-label="Reply"
              title="Reply"
            >
              <Reply className="w-4 h-4"/>
            </button>
            <Popover>
              <PopoverTrigger asChild>
                <button className="p-1.5 rounded hover:bg-secondary text-muted-foreground" aria-label="React"><SmilePlus className="w-4 h-4"/></button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-1">
                <div className="flex gap-1">
                  {REACTION_EMOJIS.map(e => (
                    <button key={e} onClick={() => onReact(m, e)} className="text-lg hover:scale-125 transition-transform px-1">{e}</button>
                  ))}
                </div>
              </PopoverContent>
            </Popover>
            {(canDelete || !isMine) && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button className="p-1.5 rounded hover:bg-secondary text-muted-foreground" aria-label="More"><MoreHorizontal className="w-4 h-4"/></button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="max-w-[calc(100vw-2rem)]">
                  {!isMine && <DropdownMenuItem onClick={() => onFriend(m)}>Friend user</DropdownMenuItem>}
                  {!isMine && <DropdownMenuItem onClick={() => onViewBio(m)}>View bio</DropdownMenuItem>}
                  {!isMine && <DropdownMenuItem onClick={() => onChessInvite(m)}>Invite to chess</DropdownMenuItem>}
                  {!isMine && <DropdownMenuItem onClick={() => onBlock(m)}>Block user</DropdownMenuItem>}
                  {!isMine && <DropdownMenuItem onClick={() => onReport(m)}>Report user</DropdownMenuItem>}
                  {canModerate && !isMine && !m.is_creator && (
                    <>
                      <DropdownMenuSeparator/>
                      <DropdownMenuItem onClick={() => onBan(m)} className="text-destructive">
                        <ShieldCheck className="w-4 h-4 mr-2"/> Ban user
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => onStrike(m)}>
                        <Zap className="w-4 h-4 mr-2"/> Strike user
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => onUnstrike(m)}>
                        <Zap className="w-4 h-4 mr-2"/> -1 strike
                      </DropdownMenuItem>
                    </>
                  )}
                  {canDelete && (
                    <>
                      <DropdownMenuSeparator/>
                      <DropdownMenuItem onClick={() => onDelete(m)} className="text-destructive">
                        <Trash2 className="w-4 h-4 mr-2"/> Delete message
                      </DropdownMenuItem>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        </div>
        {m.content && (
          <div className="mt-1 text-sm break-words whitespace-pre-wrap text-foreground" style={m.font_family ? { fontFamily: `'${m.font_family}', 'Inter', sans-serif` } : undefined}>
            {m.content}
          </div>
        )}
        {m.gif_url && (
          <GifImage
            src={m.gif_url}
            alt={`Animated GIF shared by ${m.username ?? "an anonymous member"}`}
          />
        )}
        {reactions.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1">
            {reactions.map(([e, users]) => (
              <button
                key={e}
                onClick={() => onReact(m, e)}
                className={`text-xs px-1.5 py-0.5 rounded-full border ${(users as string[]).includes(me?.id ?? "") ? "border-primary bg-accent" : "border-border bg-secondary"}`}
              >{e} {(users as string[]).length}</button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
});