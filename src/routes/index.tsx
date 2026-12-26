import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, lazy, Suspense } from "react";
import { AgeGate } from "@/components/AgeGate";
import { Welcome } from "@/components/Welcome";
import { Guidelines } from "@/components/Guidelines";
import { RoomPicker } from "@/components/RoomPicker";
import { ChatRoom } from "@/components/ChatRoom";
import { BanScreen } from "@/components/BanScreen";
import { SeasonalDecorations } from "@/components/SeasonalDecorations";

// Lazy-loaded: these are always mounted (each manages its own open/closed state via an `open`
// prop) but a first-time visitor won't touch any of them before AgeGate/Welcome/Guidelines/
// RoomPicker — bundling their code into the critical initial chunk only slows down the very
// first paint. Splitting them into separate chunks lets the browser fetch them in the
// background while the person is still reading the welcome/guidelines screens.
const SettingsPanel = lazy(() => import("@/components/SettingsPanel").then((m) => ({ default: m.SettingsPanel })));
const DMsPanel = lazy(() => import("@/components/DMsPanel").then((m) => ({ default: m.DMsPanel })));
const QuietSpace = lazy(() => import("@/components/QuietSpace").then((m) => ({ default: m.QuietSpace })));
const GamesPanel = lazy(() => import("@/components/GamesPanel").then((m) => ({ default: m.GamesPanel })));
const DiaryFullScreen = lazy(() => import("@/components/DiaryPanel").then((m) => ({ default: m.DiaryFullScreen })));
const KindnessWall = lazy(() => import("@/components/KindnessWall").then((m) => ({ default: m.KindnessWall })));
const PartnersPanel = lazy(() => import("@/components/PartnersPanel").then((m) => ({ default: m.PartnersPanel })));
const PostsRoom = lazy(() => import("@/components/PostsRoom").then((m) => ({ default: m.PostsRoom })));
const FeaturePollsRoom = lazy(() => import("@/components/FeaturePollsRoom").then((m) => ({ default: m.FeaturePollsRoom })));
const NotificationsPanel = lazy(() => import("@/components/NotificationsPanel").then((m) => ({ default: m.NotificationsPanel })));
import { useSession } from "@/lib/session";
import { defaultSiteConfig, loadSiteConfig, useAnnouncementStatus } from "@/lib/site-config";
import { useCustomRooms } from "@/lib/customRooms";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { AppWindow, Settings, MessageSquare, BadgeCheck, Leaf, Handshake, Gamepad2, Megaphone, BookOpen, Sparkles, Ellipsis, Bell } from "lucide-react";
import { AnnouncementsPanel } from "@/components/AnnouncementsPanel";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { toast } from "sonner";
import { playSound, primeAudio } from "@/lib/sounds";
import { useRef } from "react";

export const Route = createFileRoute("/")({ component: Index });

function Index() {
  return <><SeasonalDecorations /><IndexContent /></>;
}

function IndexContent() {
  const { account, loading, activeBan, welcomeSeen, ageConfirmed, ageBlocked, guidelinesAccepted, currentRoom, setCurrentRoom } = useSession();
  const customRooms = useCustomRooms();
  const activeCustomRoom = customRooms.find((r) => r.slug === currentRoom) ?? null;
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [dmsOpen, setDmsOpen] = useState(false);
  const [notificationUnreadCount, setNotificationUnreadCount] = useState(0);
  const [quietOpen, setQuietOpen] = useState(false);
  const [gamesOpen, setGamesOpen] = useState(false);
  const [kindnessOpen, setKindnessOpen] = useState(false);
  const [partnersOpen, setPartnersOpen] = useState(false);
  const [journalTab, setJournalTab] = useState(() => typeof window !== "undefined" && window.location.hash === "#journal");
  const [unread, setUnread] = useState(0);
  const [counts, setCounts] = useState({ vent: 0, chat: 0 });
  const [modBadge, setModBadge] = useState(0);
  const prev = useRef<{ dm: number; fr: number; mod: number; fb: number } | null>(null);
  const prevUnread = useRef(0);
  const knownNotificationIds = useRef<Set<string> | null>(null);

  const isMod = !!(account?.is_creator || account?.is_moderator);
  const openJournal = () => { window.open("/#journal", "_blank", "noopener,noreferrer"); };

  useEffect(() => {
    const syncJournalHash = () => setJournalTab(window.location.hash === "#journal");
    window.addEventListener("hashchange", syncJournalHash);
    return () => window.removeEventListener("hashchange", syncJournalHash);
  }, []);

  useEffect(() => { primeAudio(); }, []);

  // Watch Feature Polls in the background so people hear an alert even when they're
  // in another room. The first successful load establishes a baseline and stays silent.
  useEffect(() => {
    if (!account?.account_number) return;
    let alive = true;
    let knownPollIds: Set<string> | null = null;

    async function checkForNewPolls() {
      const { data, error } = await supabase.rpc("list_feature_polls", {
        _caller_code: account!.account_number,
      });
      if (!alive || error || !Array.isArray(data)) return;

      const currentIds = new Set((data as Array<{ id: string }>).map((poll) => poll.id));
      if (knownPollIds && [...currentIds].some((id) => !knownPollIds!.has(id))) {
        playSound("alert");
      }
      knownPollIds = currentIds;
    }

    void checkForNewPolls();
    const timer = window.setInterval(() => { void checkForNewPolls(); }, 15000);
    return () => { alive = false; window.clearInterval(timer); };
  }, [account?.account_number]);

  // Check due time capsules in the background, regardless of which room or tab is open.
  // The database returns only newly delivered capsules, so each arrival plays one alert.
  useEffect(() => {
    if (!account?.account_number) return;
    let alive = true;

    async function checkTimeCapsules() {
      const { data, error } = await supabase.rpc("check_time_capsules", {
        _caller_code: account!.account_number,
      });
      if (!alive || error || !Array.isArray(data)) return;
      if (data.length > 0) playSound("alert");
    }

    void checkTimeCapsules();
    const timer = window.setInterval(() => { void checkTimeCapsules(); }, 10000);
    return () => { alive = false; window.clearInterval(timer); };
  }, [account?.account_number]);

  // Gentle break reminder after 2 continuous hours in this tab — not nagging, dismissible,
  // and it resets its own timer once shown so it won't repeat every few minutes after.
  useEffect(() => {
    const START_KEY = "sv-session-start";
    const SNOOZE_KEY = "sv-break-snoozed-at";
    let start = Number(sessionStorage.getItem(START_KEY));
    if (!start) { start = Date.now(); sessionStorage.setItem(START_KEY, String(start)); }
    const TWO_HOURS = 2 * 60 * 60 * 1000;
    const check = () => {
      const snoozedAt = Number(sessionStorage.getItem(SNOOZE_KEY) || 0);
      const since = Math.max(start, snoozedAt);
      if (Date.now() - since >= TWO_HOURS) {
        sessionStorage.setItem(SNOOZE_KEY, String(Date.now()));
        toast.message("You've been here a couple hours 🌿 — a quick break might feel good.", {
          duration: 12000,
          action: { label: "I'm okay", onClick: () => sessionStorage.setItem(SNOOZE_KEY, String(Date.now())) },
        });
      }
    };
    const t = setInterval(check, 5 * 60 * 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (unread > prevUnread.current) playSound("dm");
    prevUnread.current = unread;
  }, [unread]);

  useEffect(() => {
    if (!account) { setModBadge(0); return; }
    let alive = true;
    async function load() {
      const lastSeen = typeof window !== "undefined" ? localStorage.getItem("mod-inbox-last-seen") : null;
      const feedbackLastSeen = typeof window !== "undefined" ? localStorage.getItem("feedback-last-seen") : null;
      const { data } = await supabase.rpc("get_settings_badges", {
        _caller_code: account!.account_number,
        _mod_inbox_last_seen: lastSeen ?? undefined,
        _feedback_last_seen: feedbackLastSeen ?? undefined,
      });
      if (!alive) return;
      const row = Array.isArray(data) && data.length > 0 ? data[0] as {
        pending_friend_requests: number; open_reports: number; pending_appeals: number; mod_inbox_new: number; feedback_new: number;
      } : null;
      if (!row) { setModBadge(0); return; }
      const fr = row.pending_friend_requests ?? 0;
      const modCount = (row.open_reports ?? 0) + (row.pending_appeals ?? 0) + (row.mod_inbox_new ?? 0);
      const fb = account!.is_creator ? (row.feedback_new ?? 0) : 0;
      if (prev.current) {
        if (fr > prev.current.fr) playSound("friend");
        else if (modCount > prev.current.mod) playSound("mod");
        else if (fb > prev.current.fb) playSound("alert");
      }
      prev.current = { dm: 0, fr, mod: modCount, fb };
      // The settings-gear "+N" badge previously only summed friend requests + reports/appeals/mod
      // inbox — feedback played its alert sound but never actually added to the number, so the
      // badge looked like it lost count of what it was for. Feedback now counts toward it too.
      setModBadge(fr + modCount + fb);
    }
    load();
    const ch = supabase.channel("gearbadge")
      .on("postgres_changes", { event: "*", schema: "public", table: "mod_team_messages" }, () => load())
      .subscribe();
    const t = setInterval(load, 10000);
    return () => { alive = false; clearInterval(t); supabase.removeChannel(ch); };
  }, [account?.id, isMod, account]);

  useEffect(() => {
    async function load() {
      const { data } = await supabase.rpc("get_room_counts");
      const c = { vent: 0, chat: 0 };
      (data ?? []).forEach((r: { room: string | null; count: number }) => {
        if (r.room === "vent" || r.room === "chat") c[r.room] = r.count;
      });
      setCounts(c);
    }
    load();
    const t = setInterval(load, 5_000);
    return () => clearInterval(t);
  }, []);

  // Keep a persistent inbox count and play one alert for newly arriving notifications.
  // Existing notifications establish a silent baseline; opening the inbox never auto-marks them read.
  useEffect(() => {
    if (!account?.account_number) {
      setNotificationUnreadCount(0);
      knownNotificationIds.current = null;
      return;
    }
    let alive = true;
    async function loadNotifications() {
      const { data, error } = await supabase.rpc("list_notification_center", {
        _caller_code: account!.account_number,
      });
      if (!alive || error || !Array.isArray(data)) return;
      const rows = data as Array<{ id: string; content: string; created_at: string; read: boolean }>;
      const allIds = new Set(rows.map((n) => n.id));
      const unreadRows = rows.filter((n) => !n.read);
      if (knownNotificationIds.current) {
        const hasNew = unreadRows.some((n) =>
          !knownNotificationIds.current!.has(n.id) &&
          !n.content.startsWith("📬 A time capsule note you wrote to yourself just arrived.")
        );
        if (hasNew) playSound("alert");
      }
      knownNotificationIds.current = allIds;
      setNotificationUnreadCount(unreadRows.length);
    }
    void loadNotifications();
    const timer = window.setInterval(() => { void loadNotifications(); }, 8000);
    return () => { alive = false; window.clearInterval(timer); };
  }, [account?.account_number]);

  if (loading) {
    return (
      <main className="min-h-screen bg-background px-6 py-16 text-foreground">
        <div className="mx-auto max-w-3xl space-y-6">
          <p className="text-sm font-medium tracking-wide text-muted-foreground">SIDETHOUGHTS</p>
          <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">
            Anonymous conversations, chat, and posts — without judgment
          </h1>
          <p className="max-w-2xl text-lg leading-relaxed text-muted-foreground">
            Share what's on your mind, post everyday updates, or talk with people anonymously.
            SideThoughts is a welcoming place for honest conversations, quiet moments, and a little company.
          </p>
          <div className="grid gap-3 sm:grid-cols-3">
            <section className="rounded-xl border border-border p-4">
              <h2 className="font-semibold">Share anonymously</h2>
              <p className="mt-1 text-sm text-muted-foreground">No public profile or personal introduction needed.</p>
            </section>
            <section className="rounded-xl border border-border p-4">
              <h2 className="font-semibold">Chat or just browse</h2>
              <p className="mt-1 text-sm text-muted-foreground">Join conversations, read community posts, or take a quiet break.</p>
            </section>
            <section className="rounded-xl border border-border p-4">
              <h2 className="font-semibold">A moderated space</h2>
              <p className="mt-1 text-sm text-muted-foreground">Community guidelines and reporting help keep things respectful.</p>
            </section>
          </div>
          <p className="text-sm text-muted-foreground">
            Your space to express yourself, connect at your own pace, and leave whenever you like.
          </p>
          <nav className="flex flex-wrap gap-4 text-sm underline underline-offset-4">
            <a href="/about">About SideThoughts</a>
            <a href="/safety">Safety and moderation</a>
          </nav>
        </div>
      </main>
    );
  }
  if (activeBan) return <BanScreen/>;
  if (ageBlocked) return <AgeGate/>;
  if (!welcomeSeen) return <Welcome/>;
  if (!ageConfirmed) return <AgeGate/>;
  if (!guidelinesAccepted) return <Guidelines/>;
  // Use the root app shell with a URL fragment for the separate journal tab. The fragment
  // keeps the same cached app URL, so opening the journal still works when the device is offline.
  if (journalTab) {
    return (
      <div className="h-dvh overflow-hidden flex flex-col bg-background">
        <DiaryFullScreen onBack={() => { window.location.hash = ""; setJournalTab(false); }}/>
        <Suspense fallback={null}>
          <SettingsPanel open={settingsOpen} onOpenChange={setSettingsOpen}/>
        </Suspense>
      </div>
    );
  }
  if (!currentRoom) return (
    <>
      <RoomPicker onPick={setCurrentRoom} onQuiet={() => setQuietOpen(true)} onGames={() => setGamesOpen(true)}/>
      <TopBar
        room={null} counts={counts} unread={unread} modBadge={modBadge} isMod={isMod}
        notificationUnreadCount={notificationUnreadCount} onNotificationCountChange={setNotificationUnreadCount}
        onSettings={() => setSettingsOpen(true)} onDMs={() => setDmsOpen(true)} onQuiet={() => setQuietOpen(true)} onGames={() => setGamesOpen(true)}
        onSwitchRoom={setCurrentRoom} onPartners={() => setPartnersOpen(true)} onDiary={openJournal} onKindness={() => setKindnessOpen(true)}
      />
      <Suspense fallback={null}>
        <SettingsPanel open={settingsOpen} onOpenChange={setSettingsOpen}/>
        <DMsPanel open={dmsOpen} onOpenChange={setDmsOpen} onUnreadChange={setUnread}/>
        <QuietSpace open={quietOpen} onOpenChange={setQuietOpen}/>
        <GamesPanel open={gamesOpen} onOpenChange={setGamesOpen}/>
        <PartnersPanel open={partnersOpen} onOpenChange={setPartnersOpen}/>
        <KindnessWall open={kindnessOpen} onOpenChange={setKindnessOpen}/>
      </Suspense>
    </>
  );

  if (currentRoom === "diary") {
    return (
      <div className="h-dvh overflow-hidden flex flex-col bg-background">
        <DiaryFullScreen onBack={() => setCurrentRoom(null)}/>
        <Suspense fallback={null}>
          <SettingsPanel open={settingsOpen} onOpenChange={setSettingsOpen}/>
        </Suspense>
      </div>
    );
  }

  return (
    <div className="h-dvh overflow-hidden flex flex-col bg-background">
      <TopBar
        room={currentRoom} counts={counts} unread={unread} modBadge={modBadge} isMod={isMod}
        notificationUnreadCount={notificationUnreadCount} onNotificationCountChange={setNotificationUnreadCount}
        onSettings={() => setSettingsOpen(true)} onDMs={() => setDmsOpen(true)} onQuiet={() => setQuietOpen(true)} onGames={() => setGamesOpen(true)}
        onSwitchRoom={setCurrentRoom} onPartners={() => setPartnersOpen(true)} onDiary={openJournal} onKindness={() => setKindnessOpen(true)}
      />
      <div className="flex-1 flex flex-col min-h-0 max-w-4xl w-full mx-auto">
        <Suspense fallback={<div className="grid flex-1 place-items-center text-sm text-muted-foreground">Loading posts…</div>}>
          {currentRoom === "posts" ? <PostsRoom onBack={() => setCurrentRoom(null)} /> : currentRoom === "feature-polls" ? <FeaturePollsRoom onBack={() => setCurrentRoom(null)} /> : <ChatRoom room={currentRoom} customRoomInfo={activeCustomRoom}/>}
        </Suspense>
      </div>
      <Suspense fallback={null}>
        <SettingsPanel open={settingsOpen} onOpenChange={setSettingsOpen}/>
        <DMsPanel open={dmsOpen} onOpenChange={setDmsOpen} onUnreadChange={setUnread}/>
        <QuietSpace open={quietOpen} onOpenChange={setQuietOpen}/>
        <GamesPanel open={gamesOpen} onOpenChange={setGamesOpen}/>
        <PartnersPanel open={partnersOpen} onOpenChange={setPartnersOpen}/>
        <KindnessWall open={kindnessOpen} onOpenChange={setKindnessOpen}/>
      </Suspense>
      <div className="hidden">{account?.username}</div>
    </div>
  );
}

function TopBar({ room, counts, unread, modBadge, isMod, notificationUnreadCount, onNotificationCountChange, onSettings, onDMs, onQuiet, onGames, onSwitchRoom, onPartners, onDiary, onKindness }: {
  room: string | null;
  counts: { vent: number; chat: number };
  unread: number;
  modBadge: number;
  isMod: boolean;
  notificationUnreadCount: number;
  onNotificationCountChange: (count: number) => void;
  onSettings: () => void; onDMs: () => void; onQuiet: () => void; onGames: () => void;
  onSwitchRoom: (r: string) => void;
  onPartners: () => void;
  onDiary: () => void;
  onKindness: () => void;
}) {
  const { account, streak, loading: sessionLoading } = useSession();
  const [siteConfig, setSiteConfig] = useState(defaultSiteConfig);
  useEffect(() => { void loadSiteConfig().then(setSiteConfig); }, []);
  const customRooms = useCustomRooms();
  const activeCustomRoom = customRooms.find((r) => r.slug === room) ?? null;
  const [dmsVisible, setDmsVisible] = useState(true);
  const { visible: announcementsVisible, hasAnnouncement, unreadCount: announcementUnreadCount, markSeen: markAnnouncementSeen } = useAnnouncementStatus();
  const [announcementOpen, setAnnouncementOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const showAnnouncementIcon = (announcementsVisible && hasAnnouncement) || !!account?.is_creator;
  useEffect(() => {
    void loadSiteConfig().then((c) => setDmsVisible(c.dmsVisible !== false));
    const onUpdate = (event: Event) => {
      const detail = (event as CustomEvent<{ dmsVisible?: boolean }>).detail;
      if (detail) setDmsVisible(detail.dmsVisible !== false);
    };
    window.addEventListener("site-config-updated", onUpdate);
    return () => window.removeEventListener("site-config-updated", onUpdate);
  }, []);
  return (
    <div className="sticky top-0 z-30 border-b border-border bg-background/80 backdrop-blur">
      <div className="max-w-4xl mx-auto w-full px-2 sm:px-4 py-2 sm:py-3 flex items-center gap-2 min-w-0">
        <div className="min-w-0 flex-1 text-xs text-muted-foreground flex items-center gap-1">
          <span className="truncate max-w-[7rem] sm:max-w-none" style={account?.is_creator ? { color: account.text_color || "#FFC42E", fontWeight: 600 } : (account?.text_color ? { color: account.text_color } : undefined)}>{account?.username ?? (sessionLoading ? "loading..." : "guest")}</span>
          {account?.pronouns && <span className="text-muted-foreground">({account.pronouns})</span>}
          {account?.is_creator && <BadgeCheck className="w-3.5 h-3.5 text-primary"/>}
          {account?.flair && <span title="Streak reward">{account.flair}</span>}
          {!!streak?.current && streak.current > 1 && (
            <span className="hidden sm:inline-flex items-center gap-0.5 text-[11px] text-muted-foreground" title={`${streak.current}-day streak`}>
              🔥{streak.current}
            </span>
          )}
          {account?.is_moderator && !account?.is_creator && <span>🛡️</span>}
          {!account?.is_creator && (account?.strikes ?? 0) > 0 && (
            <span className="ml-1 px-1.5 py-0.5 rounded bg-destructive/20 text-destructive text-[10px] font-semibold">
              {account?.strikes}/3 strikes
            </span>
          )}
        </div>
        <div className="sv-topbar-actions ml-auto flex items-center gap-0.5 sm:gap-1.5 overflow-x-auto min-w-0">
          {showAnnouncementIcon && (
            <div className="relative">
              <Button
                variant="ghost" size="icon" className="h-9 w-9 sm:h-10 sm:w-10 shrink-0" aria-label="Announcements"
                onClick={() => { setAnnouncementOpen(true); markAnnouncementSeen(); }}
              >
                <Megaphone className="w-5 h-5"/>
              </Button>
              {announcementUnreadCount > 0 && (
                <span className="absolute top-1 right-1 text-[10px] bg-primary text-primary-foreground rounded-full min-w-4 h-4 grid place-items-center px-1 font-semibold">
                  +{announcementUnreadCount}
                </span>
              )}
            </div>
          )}
          <div className="relative">
            <Button
              variant="ghost" size="icon" className="h-9 w-9 sm:h-10 sm:w-10 shrink-0"
              aria-label="Notifications" title="Notifications"
              onClick={() => setNotificationsOpen(true)}
            >
              <Bell className="w-5 h-5"/>
            </Button>
            {notificationUnreadCount > 0 && (
              <span className="absolute top-1 right-1 text-[10px] bg-primary text-primary-foreground rounded-full min-w-4 h-4 grid place-items-center px-1 font-semibold">
                {notificationUnreadCount > 99 ? "99+" : notificationUnreadCount}
              </span>
            )}
          </div>
          {room && (
            <div className="text-xs px-2 py-1 rounded-full bg-secondary text-secondary-foreground mr-1">
              {room === "vent" ? "🕯️" : room === "mod" ? "🛡️" : room === "chat" ? "💬" : room === "posts" ? "📝" : room === "feature-polls" ? "🗳️" : activeCustomRoom?.emoji ?? "💬"} {room === "mod" ? "mod chat" : room === "posts" ? "posts" : room === "feature-polls" ? "feature polls" : activeCustomRoom?.name ?? room}
            </div>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="h-9 w-9 sm:h-10 sm:w-10 shrink-0" aria-label="Switch room"><AppWindow className="w-5 h-5"/></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => onSwitchRoom("chat")}>💬 chat <span className="ml-auto text-xs text-muted-foreground">{counts.chat}</span></DropdownMenuItem>
              <DropdownMenuItem onClick={() => onSwitchRoom("vent")}>🌧️ vent <span className="ml-auto text-xs text-muted-foreground">{counts.vent}</span></DropdownMenuItem>
              <DropdownMenuItem onClick={() => onSwitchRoom("posts")}>📝 posts</DropdownMenuItem>
              <DropdownMenuItem onClick={() => onSwitchRoom("feature-polls")}>🗳️ feature polls</DropdownMenuItem>
              <DropdownMenuItem onClick={onDiary}><BookOpen className="w-4 h-4 mr-2"/>Journal</DropdownMenuItem>
              {customRooms.map((r) => (
                <DropdownMenuItem key={r.slug} onClick={() => onSwitchRoom(r.slug)}>{r.emoji} {r.name}</DropdownMenuItem>
              ))}
              {isMod && <DropdownMenuItem onClick={() => onSwitchRoom("mod")}>🛡️ mod chat</DropdownMenuItem>}
            </DropdownMenuContent>
          </DropdownMenu>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="h-9 w-9 sm:h-10 sm:w-10 shrink-0" aria-label="More" title="More"><Ellipsis className="w-5 h-5"/></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={onPartners}><Handshake className="w-4 h-4 mr-2"/>Partners</DropdownMenuItem>
              <DropdownMenuItem onClick={onGames}><Gamepad2 className="w-4 h-4 mr-2"/>Games</DropdownMenuItem>
              <DropdownMenuItem onClick={onQuiet}><Leaf className="w-4 h-4 mr-2"/>Quiet Corner</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button variant="ghost" size="icon" onClick={onDiary} className="h-9 w-9 sm:h-10 sm:w-10 shrink-0" aria-label="Open journal in a new tab" title="Journal"><BookOpen className="w-5 h-5"/></Button>
          {siteConfig.kindnessWallVisible && (
            <Button variant="ghost" size="icon" onClick={onKindness} className="h-9 w-9 sm:h-10 sm:w-10 shrink-0" aria-label="Kindness Wall"><Sparkles className="w-5 h-5"/></Button>
          )}
          {dmsVisible && (
            <div className="relative">
              <Button variant="ghost" size="icon" onClick={onDMs} className="h-9 w-9 sm:h-10 sm:w-10 shrink-0" aria-label="Messages"><MessageSquare className="w-5 h-5"/></Button>
              {unread > 0 && <span className="absolute top-1 right-1 text-[10px] bg-primary text-primary-foreground rounded-full min-w-4 h-4 grid place-items-center px-1">+{unread}</span>}
            </div>
          )}
        </div>
        <div className="relative shrink-0 ml-1">
            <Button variant="ghost" size="icon" onClick={onSettings} className="h-9 w-9 sm:h-10 sm:w-10 shrink-0" aria-label="Settings"><Settings className="w-5 h-5"/></Button>
            {modBadge > 0 && (
              <span className="absolute top-1 right-1 text-[10px] bg-destructive text-destructive-foreground rounded-full min-w-4 h-4 grid place-items-center px-1 font-semibold">
                +{modBadge}
              </span>
            )}
          </div>
      </div>
      <AnnouncementsPanel open={announcementOpen} onOpenChange={setAnnouncementOpen}/>
      <Suspense fallback={null}>
        <NotificationsPanel
          open={notificationsOpen}
          onOpenChange={setNotificationsOpen}
          onUnreadChange={onNotificationCountChange}
        />
      </Suspense>
    </div>
  );
}
