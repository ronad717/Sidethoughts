import { useEffect, useState } from "react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { useSession, STREAK_MILESTONES } from "@/lib/session";
import { supabase } from "@/integrations/supabase/client";
import { formatDuration, TEXT_COLORS, FONTS } from "@/lib/anon";
import { defaultSiteConfig, loadSiteConfig, type SiteConfig } from "@/lib/site-config";
import { HelpAnimation } from "@/components/HelpAnimation";
import { AnalyticsTab } from "@/components/AnalyticsTab";
import { AdAgentTab } from "@/components/AdAgentTab";
import { WebsiteAgentTab } from "@/components/WebsiteAgentTab";
import { SoundSettings } from "@/components/SoundSettings";
import { askHelp } from "@/lib/help.functions";
import { Copy, Sun, Moon, LogIn, LogOut, BadgeCheck, ChevronRight, ChevronLeft, User, Ban, KeyRound, MessageSquareWarning, ShieldAlert, Flag, Inbox, Search, PencilLine, BookOpen, LifeBuoy, Users, UserCheck, HelpCircle, BarChart3, Bell, Sparkles, Trash2, Flame, UserPlus, Info, Trophy, ToggleLeft, Hash, PartyPopper, Check, X } from "lucide-react";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

type SectionId =
  | "profile" | "blocked" | "theme" | "account" | "feedback" | "streaks"
  | "guidelines" | "helpline" | "modteam" | "friends" | "modinbox"
  | "appeals" | "mod" | "reports" | "cfeedback" | "userban" | "edit" | "help" | "prompts"
  | "sounds" | "seasonal" | "analytics" | "adagent" | "siteagent" | "about" | "featuretoggles" | "rooms" | "holidays" | "achievements" | "timecapsule";

interface SectionDef { id: SectionId; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number; }

export function SettingsPanel({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { account, theme, toggleTheme, refresh, loginWithCode, logout, streak } = useSession();
  const isCreator = !!account?.is_creator;
  const isMod = !!account?.is_moderator;
  const [openReports, setOpenReports] = useState(0);
  const [pendingAppeals, setPendingAppeals] = useState(0);
  const [pendingRequests, setPendingRequests] = useState(0);
  const [modInboxNew, setModInboxNew] = useState(0);
  const [feedbackNew, setFeedbackNew] = useState(0);
  const [section, setSection] = useState<SectionId | null>(null);
  useEffect(() => { if (!open) setSection(null); }, [open]);
  useEffect(() => {
    if (open && section === "modinbox" && typeof window !== "undefined") {
      localStorage.setItem("mod-inbox-last-seen", new Date().toISOString());
      setModInboxNew(0);
    }
    if (open && section === "cfeedback" && typeof window !== "undefined") {
      localStorage.setItem("feedback-last-seen", new Date().toISOString());
      setFeedbackNew(0);
    }
  }, [open, section]);
  useEffect(() => {
    if (!account) return;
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
      setPendingRequests(row?.pending_friend_requests ?? 0);
      setOpenReports(row?.open_reports ?? 0);
      setPendingAppeals(row?.pending_appeals ?? 0);
      setModInboxNew(row?.mod_inbox_new ?? 0);
      setFeedbackNew(row?.feedback_new ?? 0);
    }
    load();
    const ch = supabase.channel("settings-badges")
      .on("postgres_changes", { event: "*", schema: "public", table: "mod_team_messages" }, () => load())
      .subscribe();
    const t = setInterval(load, 10000);
    return () => { alive = false; clearInterval(t); supabase.removeChannel(ch); };
  }, [account?.id, isCreator, isMod]);

  const sections: SectionDef[] = [
    { id: "profile", label: "Profile", icon: User },
    { id: "streaks", label: streak?.current ? `Streaks & rewards · 🔥${streak.current}` : "Streaks & rewards", icon: Flame },
    { id: "friends", label: "Friend requests", icon: UserCheck, badge: pendingRequests },
    { id: "blocked", label: "Blocked users", icon: Ban },
    { id: "achievements", label: "Achievements", icon: Trophy },
    { id: "sounds", label: "Notification sounds", icon: Bell },
    { id: "seasonal", label: "Seasonal effects", icon: PartyPopper },
    { id: "theme", label: theme === "dark" ? "Light mode" : "Dark mode", icon: theme === "dark" ? Sun : Moon },
    { id: "account", label: "Account", icon: KeyRound },
    { id: "modteam", label: "Moderation team", icon: Users },
    ...((isCreator || isMod) ? [{ id: "modinbox" as SectionId, label: "Mod team inbox", icon: MessageSquareWarning, badge: modInboxNew }] : []),
    ...((isCreator || isMod) ? [{ id: "prompts" as SectionId, label: "Daily prompt suggestions", icon: BookOpen }] : []),
    { id: "guidelines", label: "Community guidelines", icon: BookOpen },
    { id: "about", label: "About Sidethoughts", icon: Info },
    { id: "help", label: "Help", icon: HelpCircle },
    { id: "helpline", label: "Crisis helplines", icon: LifeBuoy },
    { id: "feedback", label: "Feedback/Suggestions", icon: MessageSquareWarning },
    ...((isCreator || isMod) ? [{ id: "appeals" as SectionId, label: "Ban appeals", icon: ShieldAlert, badge: pendingAppeals }] : []),
    ...((isCreator || isMod) ? [{ id: "mod" as SectionId, label: "Banned users", icon: Ban }] : []),
    ...((isCreator || isMod) ? [{ id: "reports" as SectionId, label: "Reports", icon: Flag, badge: openReports }] : []),
    ...(isCreator ? [{ id: "cfeedback" as SectionId, label: "Feedback/Suggestions inbox", icon: Inbox, badge: feedbackNew }] : []),
    ...((isCreator || isMod) ? [{ id: "userban" as SectionId, label: "Search users", icon: Search }] : []),
    ...(isCreator ? [{ id: "edit" as SectionId, label: "Developer notes", icon: PencilLine }] : []),
    ...(isCreator ? [{ id: "featuretoggles" as SectionId, label: "Feature toggles", icon: ToggleLeft }] : []),
    ...(isCreator ? [{ id: "rooms" as SectionId, label: "Topic rooms", icon: Hash }] : []),
    ...(isCreator ? [{ id: "holidays" as SectionId, label: "Seasonal reskins", icon: PartyPopper }] : []),
    ...(isCreator ? [{ id: "analytics" as SectionId, label: "Site analytics", icon: BarChart3 }] : []),
    ...(isCreator ? [{ id: "adagent" as SectionId, label: "Advertisement agent", icon: Sparkles }] : []),
    ...(isCreator ? [{ id: "siteagent" as SectionId, label: "AI website editor", icon: Sparkles }] : []),
  ];

  const current = sections.find(s => s.id === section);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full sm:max-w-lg overflow-y-auto p-0">
        <SheetHeader className="p-4 border-b border-border">
          <SheetTitle className="flex items-center gap-2">
            {section ? (
              <button onClick={() => setSection(null)} className="flex items-center gap-1 hover:text-primary" aria-label="Back">
                <ChevronLeft className="w-4 h-4"/> {current?.label ?? "Settings"}
              </button>
            ) : (
              <>
                Settings
                {isCreator && <BadgeCheck className="w-4 h-4" style={{ color: "#FFC42E" }}/>}
                {isMod && !isCreator && <span title="Moderator">🛡️</span>}
              </>
            )}
          </SheetTitle>
        </SheetHeader>
        <div className="p-4">
          {!section && (
            <div className="flex flex-col divide-y divide-border rounded-lg border border-border overflow-hidden">
              {sections.map(s => {
                const Icon = s.icon;
                if (s.id === "seasonal") {
                  return (
                    <div key={s.id} className="flex items-center gap-3 px-4 py-3.5">
                      <Icon className="w-4 h-4 text-muted-foreground"/>
                      <span className="text-sm text-foreground flex-1">{s.label}</span>
                      <SeasonalEffectsSwitch/>
                    </div>
                  );
                }
                return (
                  <button
                    key={s.id}
                    onClick={() => {
                      if (s.id === "theme") { toggleTheme(); return; }
                      setSection(s.id);
                    }}
                    className="flex items-center gap-3 px-4 py-3.5 text-left hover:bg-accent/40 transition-colors"
                  >
                    <Icon className="w-4 h-4 text-muted-foreground"/>
                    <span className="text-sm text-foreground flex-1">{s.label}</span>
                    {s.badge && s.badge > 0 ? (
                      <span className="inline-flex items-center justify-center min-w-[20px] h-[20px] px-1.5 rounded-full bg-destructive text-destructive-foreground text-[10px] font-semibold">
                        {s.badge}
                      </span>
                    ) : null}
                    <ChevronRight className="w-4 h-4 text-muted-foreground"/>
                  </button>
                );
              })}
            </div>
          )}
          {section === "profile" && <ProfileTab/>}
          {section === "streaks" && <StreaksTab/>}
          {section === "friends" && <FriendRequestsTab/>}
          {section === "blocked" && <BlockedTab/>}
          {section === "sounds" && <SoundSettings/>}
          {section === "seasonal" && <SeasonalEffectsTab/>}
          {section === "analytics" && isCreator && <AnalyticsTab/>}
          {section === "adagent" && isCreator && <AdAgentTab/>}
          {section === "siteagent" && isCreator && <WebsiteAgentTab/>}
          {section === "account" && (
            <AccountTab
              onLogin={loginWithCode} onLogout={async () => { await logout(); await refresh(); toast.success("Logged out."); }}
            />
          )}
          {section === "modteam" && <ModTeamTab/>}
          {section === "modinbox" && (isCreator || isMod) && <ModInboxTab/>}
          {section === "prompts" && (isCreator || isMod) && <DailyPromptSuggestionsTab/>}
          {section === "guidelines" && <GuidelinesTab/>}
          {section === "about" && <AboutTab/>}
          {section === "achievements" && <AchievementsTab/>}
          {section === "featuretoggles" && isCreator && <FeatureTogglesTab/>}
          {section === "rooms" && isCreator && <TopicRoomsTab/>}
          {section === "holidays" && isCreator && <HolidaysTab/>}
          {section === "help" && <HelpTab/>}
          {section === "helpline" && <HelplineTab/>}
          {section === "feedback" && <FeedbackTab/>}
          {section === "appeals" && (isCreator || isMod) && <AppealsTab/>}
          {section === "mod" && (isCreator || isMod) && <BannedListTab/>}
          {section === "reports" && (isCreator || isMod) && <ReportsTab/>}
          {section === "cfeedback" && isCreator && <CreatorFeedbackTab/>}
          {section === "userban" && (isCreator || isMod) && <UserSearchTab/>}
          {section === "edit" && isCreator && <EditSiteTab/>}
        </div>
      </SheetContent>
    </Sheet>
  );
}

const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];

function ProfileTab() {
  const { account, refresh, streak } = useSession();
  const longestStreak = streak?.longest ?? 0;
  const [username, setUsername] = useState(account?.username ?? "");
  const [pronouns, setPronouns] = useState(normPronouns(account?.pronouns));
  const [dms, setDms] = useState(account?.dms_consent ?? false);
  const [color, setColor] = useState<string>(account?.text_color ?? "");
  const [font, setFont] = useState<string>(account?.font_family ?? "");
  const [bio, setBio] = useState(account?.bio ?? "");
  const dob = account?.date_of_birth ? new Date(account.date_of_birth + "T00:00:00") : null;
  const [birthDay, setBirthDay] = useState<string>(dob ? String(dob.getDate()) : "");
  const [birthMonth, setBirthMonth] = useState<string>(dob ? String(dob.getMonth() + 1) : "");
  const [birthYear, setBirthYear] = useState<string>(dob ? String(dob.getFullYear()) : "");
  const ageLocked = account?.date_of_birth != null && !account?.age_edit_available;
  const anonymous = (account?.is_anonymous ?? false) && !account?.is_creator && !account?.is_moderator;

  useEffect(() => {
    if (account) {
      setUsername(account.username);
      setPronouns(normPronouns(account.pronouns)); setDms(account.dms_consent);
      setColor(account.text_color ?? ""); setBio(account.bio ?? "");
      setFont(account.font_family ?? "");
      const d = account.date_of_birth ? new Date(account.date_of_birth + "T00:00:00") : null;
      setBirthDay(d ? String(d.getDate()) : ""); setBirthMonth(d ? String(d.getMonth() + 1) : ""); setBirthYear(d ? String(d.getFullYear()) : "");
    }
  }, [account]);

  async function saveBirthdate() {
    if (!account) return;
    const y = parseInt(birthYear), m = parseInt(birthMonth), d = parseInt(birthDay);
    if (!y || !m || !d) { toast.error("Pick a full date of birth."); return; }
    const { data, error } = await supabase.rpc("set_age_from_birthdate", {
      _caller_code: account.account_number, _birth_year: y, _birth_month: m, _birth_day: d,
    });
    if (error) { toast.error(error.message); return; }
    await refresh();
    if (typeof data === "number" && data < 13 && !account.is_creator) {
      toast.error("Age is under 13 — you have been banned.");
      return;
    }
    toast.success("Birthdate saved — your age updates itself every year from here.");
  }

  async function save() {
    if (!account) return;
    const uname = username.trim();
    if (uname.toLowerCase() !== account.username.toLowerCase()) {
      if (uname.toLowerCase().startsWith("anonymous-")) { toast.error("Usernames can't start with 'anonymous-'."); return; }
      if (uname.length < 3) { toast.error("Username too short."); return; }
      // Server enforces case-insensitive uniqueness in update_profile.
    }
    const { error } = await supabase.rpc("update_profile", {
      _caller_code: account.account_number,
      _username: uname,
      _pronouns: pronouns as unknown as string,
      _dms_consent: dms,
      _age: account.age as unknown as number,
      _text_color: (color || null) as unknown as string,
    });
    if (error) { toast.error(error.message); return; }
    if (account.is_creator && font !== (account.font_family ?? "")) {
      const { error: fontError } = await supabase.rpc("set_account_font", { _caller_code: account.account_number, _font: font || null as unknown as string });
      if (fontError) { toast.error(fontError.message); return; }
    }
    const { error: bioError } = await supabase.rpc("update_bio", { _caller_code: account.account_number, _bio: bio });
    if (bioError) { toast.error(bioError.message); return; }
    toast.success("Profile saved.");
    await refresh();
  }

  if (anonymous) {
    return (
      <div className="space-y-4">
        <div className="rounded-xl border border-border bg-muted/30 p-5 text-center space-y-2">
          <div className="text-3xl">🔒</div>
          <div className="text-sm font-medium text-foreground">Profile editing is locked</div>
          <p className="text-xs text-muted-foreground">Create your account first (Account tab) to set a username, age, bio, pronouns, and colors.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div><Label>Username</Label><Input value={username} onChange={e => setUsername(e.target.value)}/></div>

      <div>
        <Label>Date of birth {ageLocked && <span className="text-xs text-muted-foreground">(locked — cannot be changed)</span>}</Label>
        <div className="grid grid-cols-3 gap-2 mt-1">
          <Select value={birthDay} onValueChange={setBirthDay} disabled={ageLocked}>
            <SelectTrigger><SelectValue placeholder="Day"/></SelectTrigger>
            <SelectContent>{Array.from({ length: 31 }, (_, i) => i + 1).map(d => <SelectItem key={d} value={String(d)}>{d}</SelectItem>)}</SelectContent>
          </Select>
          <Select value={birthMonth} onValueChange={setBirthMonth} disabled={ageLocked}>
            <SelectTrigger><SelectValue placeholder="Month"/></SelectTrigger>
            <SelectContent>{MONTHS.map((m, i) => <SelectItem key={m} value={String(i + 1)}>{m}</SelectItem>)}</SelectContent>
          </Select>
          <Select value={birthYear} onValueChange={setBirthYear} disabled={ageLocked}>
            <SelectTrigger><SelectValue placeholder="Year"/></SelectTrigger>
            <SelectContent className="max-h-64">{Array.from({ length: 100 }, (_, i) => new Date().getFullYear() - i).map(y => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        {!ageLocked && <Button size="sm" variant="secondary" className="mt-2" onClick={saveBirthdate}>Save date of birth</Button>}
        <p className="text-xs text-muted-foreground mt-1">
          Your age is <b>never</b> visible to other users — only the site's developer and moderators, for moderation purposes. It's calculated from your birthdate and updates itself automatically every year.
        </p>
      </div>

      <div><Label htmlFor="pronouns">Pronouns</Label><select id="pronouns" value={pronouns} onChange={e => setPronouns(e.target.value)} className="mt-1 w-full rounded-md border border-border bg-background px-3 py-2 text-sm"><option value="">Prefer not to say</option><option value="she/her">she/her</option><option value="he/him">he/him</option></select></div>

      <div>
        <Label>Bio</Label>
        <Textarea value={bio} onChange={e => setBio(e.target.value.slice(0, 300))} placeholder="Tell people a little about you…" rows={3}/>
        <p className="text-xs text-muted-foreground mt-1 text-right">{bio.length}/300 · visible to others via the chat menu</p>
      </div>

      <div className="flex items-center justify-between"><Label htmlFor="dms">Allow DMs</Label><Switch id="dms" checked={dms} onCheckedChange={setDms}/></div>
      <div>
        <Label>Username color</Label>
        {account?.is_creator ? (
          <div className="mt-2 flex items-center gap-3">
            <input
              type="color"
              value={color || "#ffffff"}
              onChange={(e) => setColor(e.target.value)}
              className="h-10 w-14 cursor-pointer rounded-md border border-border bg-transparent p-1"
              aria-label="Pick any color"
              title="Color wheel — only you get this, everyone else picks from the streak-unlocked palette"
            />
            <span className="text-xs text-muted-foreground">Your own color wheel — pick literally any color.</span>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground mt-1">A new color unlocks every 5 days of your longest streak. Longest streak so far: {longestStreak} day{longestStreak === 1 ? "" : "s"}.</p>
        )}
        {!account?.is_creator && (
        <div className="mt-2 flex flex-wrap gap-2">
          {TEXT_COLORS.map((c, i) => {
            const requiredDays = i * 5;
            const unlocked = longestStreak >= requiredDays;
            return (
              <button
                key={c.name}
                type="button"
                disabled={!unlocked}
                onClick={() => unlocked && setColor(c.hex)}
                className={`px-2 py-1 rounded-md border text-xs ${color === c.hex ? "border-primary ring-1 ring-primary" : "border-border"} ${!unlocked ? "opacity-40 cursor-not-allowed" : ""}`}
                style={c.hex && unlocked ? { color: c.hex } : undefined}
                title={unlocked ? c.name : `Unlocks at a ${requiredDays}-day streak`}
              >{unlocked ? c.name : `🔒 ${requiredDays}d`}</button>
            );
          })}
        </div>
        )}
      </div>

      {account?.is_creator && (
      <div>
        <Label>Text font</Label>
        {account?.is_creator ? (
          <p className="text-xs text-muted-foreground mt-1">You can use any font on the list — no streak needed.</p>
        ) : (
          <p className="text-xs text-muted-foreground mt-1">A new font unlocks every 12 days of your longest streak — a little slower than colors.</p>
        )}
        <div className="mt-2 flex flex-wrap gap-2">
          {FONTS.map((f) => {
            const unlocked = !!account?.is_creator || longestStreak >= f.days;
            const active = font === f.family || (!font && f.family === "Inter");
            return (
              <button
                key={f.family}
                type="button"
                disabled={!unlocked}
                onClick={() => unlocked && setFont(f.family === "Inter" ? "" : f.family)}
                className={`px-2 py-1 rounded-md border text-xs ${active ? "border-primary ring-1 ring-primary" : "border-border"} ${!unlocked ? "opacity-40 cursor-not-allowed" : ""}`}
                style={unlocked ? { fontFamily: `'${f.family}', sans-serif` } : undefined}
                title={unlocked ? f.name : `Unlocks at a ${f.days}-day streak`}
              >{unlocked ? f.name : `🔒 ${f.days}d`}</button>
            );
          })}
        </div>
      </div>
      )}
      {!account?.is_creator && (
        <div className="text-xs text-muted-foreground">
          Strikes: <span className="text-foreground font-medium">{account?.strikes ?? 0}/3</span> · reaching 3 = automatic 1-hour ban.
        </div>
      )}
      <Button onClick={save} className="w-full">Save</Button>
    </div>
  );
}

function BlockedTab() {
  const { account } = useSession();
  const [rows, setRows] = useState<Array<{ id: string; blocked_username: string; blocked_id: string }>>([]);
  async function load() {
    if (!account) return;
    const { data } = await supabase.rpc("list_my_blocks", { _caller_code: account.account_number });
    setRows((data as typeof rows) ?? []);
  }
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [account?.id]);
  async function unblock(id: string) {
    if (!account) return;
    const { error } = await supabase.rpc("unblock_user", { _caller_code: account.account_number, _block_id: id });
    if (error) { toast.error(error.message); return; }
    toast.success("Unblocked.");
    load();
  }
  return (
    <div className="space-y-2">
      {rows.length === 0 && <div className="text-sm text-muted-foreground">You haven't blocked anyone.</div>}
      {rows.map(r => (
        <div key={r.id} className="flex items-center justify-between p-2 border border-border rounded-md">
          <span className="text-sm">{r.blocked_username}</span>
          <Button size="sm" variant="secondary" onClick={() => unblock(r.id)}>Unblock</Button>
        </div>
      ))}
    </div>
  );
}

function AccountTab({ onLogin, onLogout }: {
  onLogin: (code: string) => Promise<{ ok: boolean; error?: string }>;
  onLogout: () => Promise<void>;
}) {
  const { account, deleteAccount, claimAccount, createAccount } = useSession();
  const [code, setCode] = useState("");
  const [confirmText, setConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [claiming, setClaiming] = useState(false);

  async function handleDelete() {
    setDeleting(true);
    const r = await deleteAccount();
    setDeleting(false);
    if (!r.ok) { toast.error(r.error ?? "Could not delete account."); return; }
    setConfirmText("");
    toast.success("Your account and all its data have been deleted.");
  }

  async function handleClaim() {
    setClaiming(true);
    const r = await claimAccount();
    setClaiming(false);
    if (!r.ok) { toast.error(r.error ?? "Could not create your account."); return; }
    toast.success("Your account is now permanent — save your account number below!");
  }

  if (account?.is_anonymous && !account?.is_creator && !account?.is_moderator) {
    return (
      <div className="space-y-6">
        <div className="rounded-xl border border-primary/30 bg-primary/5 p-4 space-y-3">
          <div className="text-sm font-semibold text-foreground">You're browsing anonymously</div>
          <p className="text-xs text-muted-foreground">
            You don't have a permanent account number yet, and profile editing (username, age, bio, colors) is locked until you create one.
            Creating an account keeps your streak, rewards, and friends tied to a number only you know — no email or personal info needed.
          </p>
          <Button className="w-full" onClick={handleClaim} disabled={claiming}>
            <KeyRound className="w-4 h-4 mr-2"/>{claiming ? "Creating…" : "Create my account"}
          </Button>
        </div>
        <div className="space-y-2">
          <Label>Already have an account number?</Label>
          <div className="flex gap-2">
            <Input value={code} onChange={e => setCode(e.target.value)} placeholder="10-digit code" className="font-mono"/>
            <Button variant="secondary" onClick={async () => {
              const r = await onLogin(code);
              if (!r.ok) toast.error(r.error ?? "Login failed"); else { toast.success("Logged in."); setCode(""); }
            }}><LogIn className="w-4 h-4 mr-1"/> Log in</Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-border bg-card p-4 space-y-1">
        <div className="text-xs text-muted-foreground">You're logged in as</div>
        <div className="font-mono text-sm text-foreground">{account?.username}</div>
      </div>
      <div>
        <Label>Your account number</Label>
        <div className="flex gap-2 mt-1">
          <Input readOnly value={account?.account_number ?? ""} className="font-mono"/>
          <Button variant="secondary" size="icon" onClick={async () => { if (account) { await navigator.clipboard.writeText(account.account_number); toast.success("Account number copied."); } }} aria-label="Copy"><Copy className="w-4 h-4"/></Button>
        </div>
        <p className="text-xs text-muted-foreground mt-1">Keep this safe. If you lose it, your account is gone.</p>
      </div>
      <div><Button variant="secondary" className="w-full" onClick={onLogout}><LogOut className="w-4 h-4 mr-2"/> Log out</Button></div>

      <div className="rounded-xl border border-border bg-card p-4 space-y-3">
        <div className="text-sm font-medium text-foreground">Want a completely fresh start?</div>
        <p className="text-xs text-muted-foreground">
          This creates a brand new account with a new number and username. You'll stop using {account?.username} — save its number first if you want to come back to it.
        </p>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="outline" className="w-full"><UserPlus className="w-4 h-4 mr-2"/>Create a new account</Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Switch to a brand new account?</AlertDialogTitle>
              <AlertDialogDescription>
                You'll immediately switch to a new account and stop using {account?.username}. Make sure you've saved this account's number above if you want to come back to it.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={async () => { const r = await createAccount(); if (r) toast.success("New account created — you're now using it."); }}>
                Create new account
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>

      <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 space-y-3">
        <div className="text-sm font-semibold text-destructive flex items-center gap-2"><Trash2 className="w-4 h-4"/>Delete account</div>
        <p className="text-xs text-muted-foreground">
          This permanently deletes {account?.username ?? "your account"} and everything tied to it — messages, DMs, friends, blocks, game progress, and your streak. This cannot be undone.
        </p>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="destructive" className="w-full"><Trash2 className="w-4 h-4 mr-2"/>Delete my account</Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete your account permanently?</AlertDialogTitle>
              <AlertDialogDescription>
                This can't be undone. Type <b>DELETE</b> below to confirm.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <Input value={confirmText} onChange={(e) => setConfirmText(e.target.value)} placeholder="Type DELETE to confirm" />
            <AlertDialogFooter>
              <AlertDialogCancel onClick={() => setConfirmText("")}>Cancel</AlertDialogCancel>
              <AlertDialogAction
                disabled={confirmText.trim().toUpperCase() !== "DELETE" || deleting}
                onClick={handleDelete}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                {deleting ? "Deleting…" : "Permanently delete"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </div>
  );
}

function StreaksTab() {
  const { account, streak, refresh } = useSession();
  const [longest, setLongest] = useState(streak?.longest ?? 0);
  const [flair, setFlair] = useState<string | null>(account?.flair ?? null);
  const [saving, setSaving] = useState<string | null>(null);

  useEffect(() => {
    if (!account) return;
    let alive = true;
    supabase.rpc("get_my_streak", { _caller_code: account.account_number }).then(({ data }) => {
      if (!alive) return;
      const row = Array.isArray(data) && data.length > 0 ? data[0] as { current_streak: number; longest_streak: number; flair: string | null } : null;
      if (row) { setLongest(row.longest_streak); setFlair(row.flair); }
    });
    return () => { alive = false; };
  }, [account?.account_number]);

  async function equip(next: string | null) {
    if (!account) return;
    setSaving(next ?? "none");
    const { error } = await supabase.rpc("set_account_flair", { _caller_code: account.account_number, _flair: next as unknown as string });
    setSaving(null);
    if (error) { toast.error("That flair isn't unlocked yet."); return; }
    setFlair(next);
    await refresh();
    toast.success(next ? `Equipped ${next}.` : "Flair cleared.");
  }

  const current = streak?.current ?? 0;
  const nextTier = STREAK_MILESTONES.find((t) => longest < t.days);
  const daysToGo = nextTier ? nextTier.days - current : 0;

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-border bg-gradient-to-br from-primary/10 to-transparent p-5 text-center space-y-1">
        <div className="text-5xl">🔥</div>
        <div className="text-3xl font-bold text-foreground">{current}</div>
        <div className="text-sm text-muted-foreground">day streak — come back tomorrow to keep it going</div>
        <div className="text-xs text-muted-foreground pt-1">Longest streak: {longest} day{longest === 1 ? "" : "s"}</div>
      </div>

      {nextTier && (
        <div className="rounded-xl border border-primary/30 bg-primary/5 p-4 flex items-center gap-3">
          <div className="text-3xl">{nextTier.flair}</div>
          <div className="text-sm">
            <div className="font-medium text-foreground">{daysToGo <= 0 ? "Almost there!" : `${daysToGo} more day${daysToGo === 1 ? "" : "s"} to unlock "${nextTier.label}"`}</div>
            <div className="text-xs text-muted-foreground">{nextTier.blurb}</div>
          </div>
        </div>
      )}

      <div className="space-y-2">
        <Label>Rewards</Label>
        <p className="text-xs text-muted-foreground">Unlocked permanently once you hit a streak — they're yours to keep even if your streak resets.</p>
        <div className="grid grid-cols-2 gap-2">
          {STREAK_MILESTONES.map((tier) => {
            const unlocked = longest >= tier.days;
            const equipped = flair === tier.flair;
            return (
              <button
                key={tier.flair}
                disabled={!unlocked || saving !== null}
                onClick={() => equip(equipped ? null : tier.flair)}
                className={`rounded-xl border p-3 text-left transition-colors ${
                  equipped ? "border-primary bg-primary/10" : unlocked ? "border-border bg-card hover:border-primary/50" : "border-border/50 bg-muted/20 opacity-60"
                }`}
              >
                <div className="text-2xl">{unlocked ? tier.flair : "🔒"}</div>
                <div className="text-sm font-medium text-foreground mt-1">{tier.label}</div>
                <div className="text-xs text-muted-foreground">{unlocked ? (equipped ? "Equipped — tap to remove" : `${tier.days}-day streak`) : `Unlocks at ${tier.days} days`}</div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function FeedbackTab() {
  const { account } = useSession();
  const [text, setText] = useState("");
  async function send() {
    if (!text.trim() || !account) return;
    await supabase.from("feedback").insert({ account_id: account.id, username: account.username, content: text.trim() });
    toast.success("Feedback sent to the site's developer.");
    setText("");
  }
  return (
    <div className="space-y-3">
      <Textarea value={text} onChange={e => setText(e.target.value)} rows={6} placeholder="Share your feedback or suggestions..."/>
      <Button onClick={send} disabled={!text.trim()} className="w-full">Send</Button>
    </div>
  );
}

function AppealsTab() {
  const { account } = useSession();
  const [rows, setRows] = useState<Array<{ id: string; username: string | null; content: string; status: string; created_at: string; ban_id: string | null; moderator_reply: string | null; replied_by: string | null; replied_at: string | null; messages: Array<{ author: string; is_creator: boolean; content: string; created_at: string }> }>>([]);
  const [replyFor, setReplyFor] = useState<string | null>(null);
  const [reply, setReply] = useState("");

  async function load() {
    if (!account) return;
    const { data } = await supabase.rpc("list_ban_appeals", { _caller_code: account.account_number });
    setRows((data as typeof rows) ?? []);
  }
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [account?.account_number]);

  async function decide(id: string, unban: boolean) {
    if (!account) return;
    const { error } = await supabase.rpc("decide_ban_appeal", { _caller_code: account.account_number, _appeal_id: id, _approve: unban });
    if (error) { toast.error(error.message); return; }
    toast.success(unban ? "Ban lifted." : "Appeal denied; user remains banned.");
    load();
  }

  async function sendReply(id: string) {
    if (!account || !reply.trim()) return;
    const { error } = await supabase.rpc("reply_ban_appeal", { _caller_code: account.account_number, _appeal_id: id, _reply: reply.trim() });
    if (error) { toast.error(error.message); return; }
    toast.success("Reply sent to the banned user.");
    setReplyFor(null); setReply("");
    load();
  }

  return (
    <div className="space-y-2">
      {rows.length === 0 && <div className="text-sm text-muted-foreground">No appeals.</div>}
      {rows.map(r => (
        <div key={r.id} className="p-3 border border-border rounded-md space-y-2">
          <div className="text-xs text-muted-foreground">{r.username} · {new Date(r.created_at).toLocaleString()} · <span className={r.status === "pending" ? "text-primary" : "text-muted-foreground"}>{r.status}</span></div>
          <div className="text-sm whitespace-pre-wrap">{r.content}</div>
          {r.messages.length > 0 && (
            <div className="space-y-1.5 rounded-md bg-primary/5 border border-primary/20 p-2">
              <div className="text-[11px] font-medium text-muted-foreground">Every reply sent so far{r.replied_by ? ` — last handled by ${r.replied_by}` : ""}:</div>
              {r.messages.map((m, i) => (
                <div key={i} className="text-xs whitespace-pre-wrap"><b>{m.author}</b> <span className="text-muted-foreground">· {new Date(m.created_at).toLocaleString()}</span> — {m.content}</div>
              ))}
            </div>
          )}
          <div className="flex gap-2 flex-wrap">
            <Button size="sm" variant="secondary" onClick={() => setReplyFor(replyFor === r.id ? null : r.id)}>Reply</Button>
            {r.status === "pending" && <>
              <Button size="sm" variant="secondary" onClick={() => decide(r.id, false)}>Keep banned</Button>
              <Button size="sm" onClick={() => decide(r.id, true)}>Unban</Button>
            </>}
          </div>
          {replyFor === r.id && (
            <div className="space-y-2 rounded-md border border-border p-2">
              <Textarea rows={3} value={reply} onChange={e => setReply(e.target.value)} placeholder="Write a reply the banned user will see on their ban screen..."/>
              <div className="flex justify-end gap-2"><Button size="sm" variant="ghost" onClick={() => { setReplyFor(null); setReply(""); }}>Cancel</Button><Button size="sm" onClick={() => sendReply(r.id)} disabled={!reply.trim()}>Send reply</Button></div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function BannedListTab() {
  const { account } = useSession();
  const [rows, setRows] = useState<Array<{ id: string; account_id: string; reason: string; banned_by: string | null; lift_at: string; username: string | null }>>([]);
  const [editing, setEditing] = useState<{ id: string; amt: string; unit: "minutes"|"hours"|"days"|"weeks"|"months"|"years" } | null>(null);
  const [editingReason, setEditingReason] = useState<{ id: string; reason: string } | null>(null);

  async function load() {
    if (!account) return;
    const { data, error } = await supabase.rpc("list_active_bans", { _caller_code: account.account_number });
    if (error) { toast.error(error.message); return; }
    setRows((data as typeof rows) ?? []);
  }
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [account?.id]);

  async function unban(id: string) {
    if (!account) return;
    const { error } = await supabase.rpc("lift_ban", { _caller_code: account.account_number, _ban_id: id });
    if (error) { toast.error(error.message); return; }
    toast.success("Unbanned."); load();
  }

  async function saveDuration() {
    if (!editing || !account) return;
    const n = Math.max(1, parseInt(editing.amt) || 1);
    const lift = new Date();
    ({ minutes: () => lift.setMinutes(lift.getMinutes()+n), hours: () => lift.setHours(lift.getHours()+n), days: () => lift.setDate(lift.getDate()+n), weeks: () => lift.setDate(lift.getDate()+n*7), months: () => lift.setMonth(lift.getMonth()+n), years: () => lift.setFullYear(lift.getFullYear()+n) } as const)[editing.unit]();
    const { error } = await supabase.rpc("update_ban_duration", { _caller_code: account.account_number, _ban_id: editing.id, _lift_at: lift.toISOString() });
    if (error) { toast.error(error.message); return; }
    toast.success("Ban duration updated."); setEditing(null); load();
  }

  async function saveReason() {
    if (!editingReason || !account || !editingReason.reason.trim()) return;
    const { error } = await supabase.rpc("update_ban_reason", { _caller_code: account.account_number, _ban_id: editingReason.id, _reason: editingReason.reason.trim() });
    if (error) { toast.error(error.message); return; }
    toast.success("Ban reason updated."); setEditingReason(null); load();
  }

  return (
    <div className="space-y-2">
      {rows.length === 0 && <div className="text-sm text-muted-foreground">Nobody is currently banned.</div>}
      {rows.map(r => (
        <div key={r.id} className="p-3 border border-border rounded-md">
          <div className="text-sm font-medium">{r.username ?? "(unknown)"}</div>
          <div className="text-xs text-muted-foreground">Reason: {r.reason} · by {r.banned_by ?? "system"} · lifts {new Date(r.lift_at).toLocaleString()} ({formatDuration(new Date(r.lift_at).getTime() - Date.now())} left)</div>
          <div className="flex gap-2 mt-2 flex-wrap">
            <Button size="sm" variant="secondary" onClick={() => unban(r.id)}>Unban</Button>
            <Button size="sm" variant="secondary" onClick={() => setEditingReason({ id: r.id, reason: r.reason })}>Edit ban reason</Button>
            <Button size="sm" variant="secondary" onClick={() => setEditing({ id: r.id, amt: "1", unit: "days" })}>Edit duration</Button>
          </div>
          {editingReason?.id === r.id && (
            <div className="mt-2 space-y-2 rounded-md border border-primary/30 p-2">
              <Textarea rows={3} value={editingReason.reason} onChange={e => setEditingReason({ ...editingReason, reason: e.target.value })} placeholder="Ban reason"/>
              <div className="flex gap-2 justify-end"><Button size="sm" variant="ghost" onClick={() => setEditingReason(null)}>Cancel</Button><Button size="sm" onClick={saveReason}>Save reason</Button></div>
            </div>
          )}
          {editing?.id === r.id && (
            <div className="mt-2 flex gap-2 items-center">
              <Input type="number" min={1} value={editing.amt} onChange={e => setEditing({ ...editing, amt: e.target.value })} className="w-24"/>
              <Select value={editing.unit} onValueChange={v => setEditing({ ...editing, unit: v as typeof editing.unit })}>
                <SelectTrigger className="flex-1"><SelectValue/></SelectTrigger>
                <SelectContent>{(["minutes","hours","days","weeks","months","years"] as const).map(u => <SelectItem key={u} value={u}>{u}</SelectItem>)}</SelectContent>
              </Select>
              <Button size="sm" onClick={saveDuration}>Save</Button><Button size="sm" variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function ReportsTab() {
  const { account } = useSession();
  const [rows, setRows] = useState<Array<{ id: string; reporter_username: string | null; reported_username: string | null; reported_id: string | null; reason: string; status: string; created_at: string }>>([]);
  async function load() {
    if (!account) return;
    const { data } = await supabase.rpc("list_reports", { _caller_code: account.account_number });
    setRows((data as typeof rows) ?? []);
  }
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [account?.id]);
  async function dismiss(id: string) {
    if (!account) return;
    await supabase.rpc("update_report_status", { _caller_code: account.account_number, _report_id: id, _status: "dismissed" });
    load();
  }
  async function banFromReport(id: string, userId: string | null, username: string | null) {
    if (!userId || !account) return;
    const lift = new Date(); lift.setDate(lift.getDate() + 7);
    const { error } = await supabase.rpc("create_ban", { _caller_code: account.account_number, _target_id: userId, _reason: `Report: ${username}`, _lift_at: lift.toISOString() });
    if (error) { toast.error(error.message); return; }
    await supabase.rpc("update_report_status", { _caller_code: account.account_number, _report_id: id, _status: "actioned" });
    toast.success(`Banned ${username} for 7 days.`);
    load();
  }
  return (
    <div className="space-y-2">
      {rows.length === 0 && <div className="text-sm text-muted-foreground">No reports.</div>}
      {rows.map(r => (
        <div key={r.id} className="p-3 border border-border rounded-md">
          <div className="text-xs text-muted-foreground">
            <b>{r.reporter_username ?? "?"}</b> reported <b>{r.reported_username ?? "?"}</b> · {new Date(r.created_at).toLocaleString()} · <span className={r.status === "open" ? "text-primary" : ""}>{r.status}</span>
          </div>
          <div className="text-sm mt-1">{r.reason}</div>
          {r.status === "open" && (
            <div className="flex gap-2 mt-2">
              <Button size="sm" variant="secondary" onClick={() => dismiss(r.id)}>Dismiss</Button>
              <Button size="sm" onClick={() => banFromReport(r.id, r.reported_id, r.reported_username)}>Ban</Button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function CreatorFeedbackTab() {
  const [rows, setRows] = useState<Array<{ id: string; username: string | null; content: string; created_at: string }>>([]);
  const { account } = useSession();
  useEffect(() => {
    if (!account) return;
    supabase.rpc("list_feedback", { _caller_code: account.account_number }).then(({ data }) => setRows((data as typeof rows) ?? []));
  }, [account?.account_number]);
  return (
    <div className="space-y-2">
      {rows.length === 0 && <div className="text-sm text-muted-foreground">No feedback yet.</div>}
      {rows.map(r => (
        <div key={r.id} className="p-3 border border-border rounded-md">
          <div className="text-xs text-muted-foreground">{r.username ?? "?"} · {new Date(r.created_at).toLocaleString()}</div>
          <div className="text-sm mt-1">{r.content}</div>
        </div>
      ))}
    </div>
  );
}

function DailyPromptSuggestionsTab() {
  const { account } = useSession();
  const [rows, setRows] = useState<Array<{ id: string; username: string | null; content: string; created_at: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function load() {
    if (!account) { setLoading(false); return; }
    const { data, error } = await (supabase as any).rpc("list_daily_prompt_suggestions", { _caller_code: account.account_number });
    if (error) { toast.error(error.message || "Couldn't load daily prompt suggestions."); setLoading(false); return; }
    setRows((data as typeof rows) ?? []);
    setLoading(false);
  }

  useEffect(() => { void load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [account?.account_number]);

  async function review(id: string, decision: "approved" | "denied") {
    if (!account || busyId) return;
    setBusyId(id);
    const { error } = await (supabase as any).rpc("review_daily_prompt_suggestion", {
      _caller_code: account.account_number,
      _suggestion_id: id,
      _decision: decision,
    });
    setBusyId(null);
    if (error) { toast.error(error.message || "Couldn't review this suggestion."); return; }
    toast.success(decision === "approved" ? "Prompt approved and added to Daily Prompts. The author has been notified." : "Prompt suggestion denied.");
    await load();
  }

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">Suggestions are private to the moderation team and creator until reviewed. Approving one adds it to everyone's Daily Prompts notebook.</p>
      {loading && <div className="text-sm text-muted-foreground">Loading suggestions…</div>}
      {!loading && rows.length === 0 && <div className="text-sm text-muted-foreground rounded-lg border border-border p-4">No pending daily prompt suggestions.</div>}
      {rows.map((r) => (
        <div key={r.id} className="rounded-lg border border-border p-3 space-y-3">
          <div className="text-xs text-muted-foreground">{r.username ?? "Anonymous"} · {new Date(r.created_at).toLocaleString()}</div>
          <p className="text-sm whitespace-pre-wrap">{r.content}</p>
          <div className="flex gap-2">
            <Button size="sm" disabled={!!busyId} onClick={() => void review(r.id, "approved")}>
              <Check className="w-3.5 h-3.5 mr-1"/>Approve
            </Button>
            <Button size="sm" variant="outline" disabled={!!busyId} onClick={() => void review(r.id, "denied")}>
              <X className="w-3.5 h-3.5 mr-1"/>Deny
            </Button>
          </div>
        </div>
      ))}
    </div>
  );
}

function ModInboxTab() {
  const { account } = useSession();
  const [rows, setRows] = useState<Array<{ id: string; username: string | null; content: string; created_at: string }>>([]);
  async function load() {
    if (!account) return;
    const { data, error } = await supabase.rpc("list_mod_team_messages", { _caller_code: account.account_number });
    if (error) { toast.error(error.message); return; }
    setRows((data as typeof rows) ?? []);
  }
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [account?.account_number]);
  return (
    <div className="space-y-2">
      {rows.length === 0 && <div className="text-sm text-muted-foreground">No moderation team messages yet.</div>}
      {rows.map(r => (
        <div key={r.id} className="p-3 border border-border rounded-md">
          <div className="text-xs text-muted-foreground">{r.username ?? "?"} · {new Date(r.created_at).toLocaleString()}</div>
          <div className="text-sm mt-1 whitespace-pre-wrap">{r.content}</div>
        </div>
      ))}
    </div>
  );
}

function UserSearchTab() {
  const { account } = useSession();
  const isCreator = !!account?.is_creator;
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<Array<{ id: string; username: string; is_moderator: boolean; is_creator: boolean; ban_count: number; strikes: number; age: number | null; created_at: string; age_edit_available?: boolean; current_streak?: number; longest_streak?: number }>>([]);
  const [banFor, setBanFor] = useState<{ id: string; username: string } | null>(null);
  const [reason, setReason] = useState(""); const [amt, setAmt] = useState("7"); const [unit, setUnit] = useState<"minutes"|"hours"|"days"|"weeks"|"months"|"years">("days");

  async function search() {
    if (!account) return;
    const { data } = await supabase.rpc("search_users", { _caller_code: account.account_number, _q: q });
    setRows((data as typeof rows) ?? []);
  }
  async function toggleMod(r: typeof rows[number]) {
    if (r.is_creator || !account) return;
    const { error } = await supabase.rpc("set_moderator", { _caller_code: account.account_number, _target_id: r.id, _make_moderator: !r.is_moderator });
    if (error) { toast.error(error.message); return; }
    toast.success(!r.is_moderator ? `${r.username} is now a moderator.` : `${r.username} is no longer a moderator.`);
    search();
  }
  async function addStrike(r: typeof rows[number]) {
    if (!account) return;
    const { error } = await supabase.rpc("add_strike", { _caller_code: account.account_number, _target_id: r.id });
    if (error) { toast.error(error.message); return; }
    toast.success(`+1 strike for ${r.username}.`);
    search();
  }
  async function removeStrike(r: typeof rows[number]) {
    if (!account) return;
    const { error } = await supabase.rpc("remove_strike", { _caller_code: account.account_number, _target_id: r.id });
    if (error) { toast.error(error.message); return; }
    toast.success(`-1 strike for ${r.username}.`);
    search();
  }
  async function grantAgeEdit(r: typeof rows[number]) {
    if (!account?.is_creator) return;
    const { error } = await supabase.rpc("grant_age_edit", { _caller_code: account.account_number, _target_id: r.id });
    if (error) { toast.error(error.message); return; }
    toast.success(`${r.username} can edit their age one time.`);
    search();
  }
  async function submitBan() {
    if (!banFor || !account || !reason.trim()) return;
    const lift = new Date(); const n = Math.max(1, parseInt(amt) || 1);
    ({ minutes: () => lift.setMinutes(lift.getMinutes()+n), hours: () => lift.setHours(lift.getHours()+n), days: () => lift.setDate(lift.getDate()+n), weeks: () => lift.setDate(lift.getDate()+n*7), months: () => lift.setMonth(lift.getMonth()+n), years: () => lift.setFullYear(lift.getFullYear()+n) } as const)[unit]();
    const { error } = await supabase.rpc("create_ban", { _caller_code: account.account_number, _target_id: banFor.id, _reason: reason.trim(), _lift_at: lift.toISOString() });
    if (error) { toast.error(error.message); return; }
    toast.success(`Banned ${banFor.username}.`);
    setBanFor(null); setReason(""); search();
  }

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Search username" onKeyDown={e => { if (e.key === "Enter") search(); }}/>
        <Button onClick={search}>Search</Button>
      </div>
      {rows.map(r => (
        <div key={r.id} className="p-3 border border-border rounded-md">
          <div className="text-sm font-medium flex items-center gap-2">
            {r.username}
            {r.is_creator && <BadgeCheck className="w-3.5 h-3.5 text-primary"/>}
            {r.is_moderator && !r.is_creator && <span>🛡️</span>}
            <span className="text-xs text-muted-foreground ml-auto">strikes {r.strikes ?? 0}/3 · banned {r.ban_count}×</span>
          </div>
          <div className="text-xs text-muted-foreground mt-1">
            age: <span className="text-foreground">{r.age ?? "not set"}</span> · joined {new Date(r.created_at).toLocaleDateString()}
            {" · "}🔥 <span className="text-foreground">{r.current_streak ?? 0}d</span> streak{(r.longest_streak ?? 0) > (r.current_streak ?? 0) ? ` (${r.longest_streak}d best)` : ""}
          </div>
          {!r.is_creator && (
            <div className="flex gap-2 mt-2 flex-wrap">
              {isCreator && <Button size="sm" variant="secondary" onClick={() => toggleMod(r)}>{r.is_moderator ? "Remove mod" : "Make moderator"}</Button>}
              {isCreator && !r.age_edit_available && <Button size="sm" variant="secondary" onClick={() => grantAgeEdit(r)}>Allow age edit</Button>}
              <Button size="sm" variant="secondary" onClick={() => addStrike(r)}>+1 strike</Button>
              <Button size="sm" variant="secondary" onClick={() => removeStrike(r)}>−1 strike</Button>
              <Button size="sm" onClick={() => setBanFor({ id: r.id, username: r.username })}>Ban</Button>
            </div>
          )}
        </div>
      ))}
      {banFor && (
        <div className="p-3 border border-primary/40 rounded-md space-y-2">
          <div className="text-sm">Banning <b>{banFor.username}</b></div>
          <Textarea value={reason} onChange={e => setReason(e.target.value)} placeholder="Reason" rows={2}/>
          <div className="flex gap-2">
            <Input type="number" min={1} value={amt} onChange={e => setAmt(e.target.value)} className="w-24"/>
            <Select value={unit} onValueChange={v => setUnit(v as typeof unit)}>
              <SelectTrigger className="flex-1"><SelectValue/></SelectTrigger>
              <SelectContent>{(["minutes","hours","days","weeks","months","years"] as const).map(u => <SelectItem key={u} value={u}>{u}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="flex gap-2 justify-end">
            <Button variant="secondary" onClick={() => setBanFor(null)}>Cancel</Button>
            <Button onClick={submitBan}>Confirm ban</Button>
          </div>
        </div>
      )}
    </div>
  );
}

function EditSiteTab() {
  const { account } = useSession();
  const [notes, setNotes] = useState("");
  const [saved, setSaved] = useState<string | null>(null);
  useEffect(() => {
    if (!account?.is_creator) return;
    supabase.rpc("get_creator_notes", { _caller_code: account.account_number }).then(({ data, error }) => {
      if (error) toast.error(error.message);
      else setNotes((data as string) ?? "");
    });
  }, [account?.account_number, account?.is_creator]);
  async function save() {
    if (!account?.is_creator) return;
    const { error } = await supabase.rpc("update_creator_notes", { _caller_code: account.account_number, _notes: notes });
    if (error) { toast.error(error.message); return; }
    setSaved(new Date().toLocaleTimeString());
    toast.success("Developer notes saved.");
  }
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">Private scratchpad for the site's developer.</p>
      <Textarea rows={12} value={notes} onChange={e => setNotes(e.target.value)} placeholder="Ideas, todos, moderation notes..."/>
      <div className="flex items-center gap-2">
        <Button onClick={save}>Save notes</Button>
        {saved && <span className="text-xs text-muted-foreground">Saved at {saved}</span>}
      </div>
    </div>
  );
}

function normPronouns(p?: string | null) { return p === "she/her" || p === "he/him" ? p : ""; }

function AboutTab() {
  return (
    <div className="space-y-4">
      <p className="text-sm text-foreground leading-relaxed">
        Sidethoughts is a place to chat, vent, play a game, or write
        privately, anonymously, at your own pace. No profile to build, no reason required.
      </p>
      <p className="text-sm text-muted-foreground leading-relaxed">
        It's not a crisis service or a replacement for real support — just a genuinely good
        place to hang out, whichever way that looks for you.
      </p>
      <div className="flex flex-wrap gap-3 pt-1">
        <a href="/about" target="_blank" rel="noopener noreferrer" className="text-sm text-primary underline underline-offset-2">Read the full story →</a>
        <a href="/safety" target="_blank" rel="noopener noreferrer" className="text-sm text-primary underline underline-offset-2">How we keep this safe →</a>
      </div>
    </div>
  );
}

function FeatureTogglesTab() {
  const { account } = useSession();
  const [config, setConfig] = useState<Required<SiteConfig>>(defaultSiteConfig);
  const [busy, setBusy] = useState(false);
  useEffect(() => { void loadSiteConfig().then(setConfig); }, []);

  const TOGGLES: { key: keyof SiteConfig; label: string; blurb: string }[] = [
    { key: "seasonalReskinsVisible", label: "Seasonal reskins", blurb: "Holiday banners and accent colors on the room picker." },
    { key: "topicRoomsVisible", label: "Topic rooms", blurb: "Extra rotating/custom chatrooms beyond chat & vent." },
    { key: "kindnessWallVisible", label: "Kindness wall", blurb: "The public anonymous encouragement board." },
    { key: "moodCheckinVisible", label: "Mood check-in", blurb: "The daily mood picker inside the diary." },
    { key: "timeCapsuleVisible", label: "Time capsules", blurb: "Notes people write to their future selves." },
    { key: "achievementsVisible", label: "Achievements", blurb: "The badge/achievements tab in Settings." },
    { key: "coopGamesVisible", label: "Co-op games", blurb: "Trivia Duel and other invite-a-friend games." },
    { key: "ambientSoundVisible", label: "Ambient sound", blurb: "Rain/lo-fi/white noise toggle in Quiet Space." },
  ];

  async function set(key: keyof SiteConfig, value: boolean) {
    if (!account || busy) return;
    setBusy(true);
    const next = { ...config, [key]: value };
    const { error } = await supabase.rpc("update_site_agent_config", { _caller_code: account.account_number, _config: next });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    setConfig(next);
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">Turn any of these off without losing the data behind them — hide the kindness wall and its notes are still there when you turn it back on.</p>
      {TOGGLES.map(t => (
        <div key={t.key} className="flex items-center justify-between rounded-lg border border-border p-3 gap-3">
          <div>
            <div className="text-sm font-medium text-foreground">{t.label}</div>
            <div className="text-xs text-muted-foreground">{t.blurb}</div>
          </div>
          <Switch checked={!!config[t.key]} onCheckedChange={(v) => void set(t.key, v)} disabled={busy}/>
        </div>
      ))}
    </div>
  );
}

function TopicRoomsTab() {
  const { account } = useSession();
  const [rows, setRows] = useState<Array<{ slug: string; name: string; emoji: string; description: string | null; visible: boolean; rotating: boolean }>>([]);
  const [name, setName] = useState(""); const [emoji, setEmoji] = useState("💬"); const [desc, setDesc] = useState(""); const [rotating, setRotating] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);

  async function load() {
    if (!account) return;
    const { data } = await supabase.rpc("list_all_custom_rooms", { _caller_code: account.account_number });
    setRows((data as typeof rows) ?? []);
  }
  useEffect(() => { void load(); }, [account?.account_number]);

  async function addOrRename() {
    if (!account || !name.trim()) return;
    if (editing) {
      const { error } = await supabase.rpc("rename_custom_room", { _caller_code: account.account_number, _slug: editing, _name: name.trim(), _emoji: emoji, _description: desc });
      if (error) { toast.error(error.message); return; }
      toast.success("Room updated.");
    } else {
      const { error } = await supabase.rpc("add_custom_room", { _caller_code: account.account_number, _slug: name.trim(), _name: name.trim(), _emoji: emoji, _description: desc, _rotating: rotating });
      if (error) { toast.error(error.message); return; }
      toast.success("Room added.");
    }
    setName(""); setEmoji("💬"); setDesc(""); setRotating(false); setEditing(null);
    void load();
  }

  async function toggleVisible(r: typeof rows[number]) {
    if (!account) return;
    await supabase.rpc("set_custom_room_visible", { _caller_code: account.account_number, _slug: r.slug, _visible: !r.visible });
    void load();
  }

  async function del(slug: string) {
    if (!account) return;
    if (!window.confirm("Delete this room permanently? Its message history stays, but the room itself is gone.")) return;
    await supabase.rpc("delete_custom_room", { _caller_code: account.account_number, _slug: slug });
    void load();
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">Rooms marked "rotating" take turns — only one from that pool is open at a time, automatically switching to the next one each week.</p>
      <div className="rounded-lg border border-border p-3 space-y-2">
        <p className="text-sm font-medium">{editing ? `Editing "${editing}"` : "Add a room"}</p>
        <div className="flex gap-2">
          <Input value={emoji} onChange={e => setEmoji(e.target.value)} className="w-14 text-center" maxLength={4}/>
          <Input value={name} onChange={e => setName(e.target.value)} placeholder="Room name" disabled={!!editing}/>
        </div>
        <Input value={desc} onChange={e => setDesc(e.target.value)} placeholder="Short description (optional)"/>
        {!editing && (
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={rotating} onChange={e => setRotating(e.target.checked)}/> Rotating (weekly topic pool)</label>
        )}
        <div className="flex gap-2 justify-end">
          {editing && <Button size="sm" variant="ghost" onClick={() => { setEditing(null); setName(""); setEmoji("💬"); setDesc(""); }}>Cancel</Button>}
          <Button size="sm" onClick={addOrRename} disabled={!name.trim()}>{editing ? "Save" : "Add room"}</Button>
        </div>
      </div>
      <div className="space-y-2">
        {rows.map(r => (
          <div key={r.slug} className="flex items-center gap-2 rounded-lg border border-border p-2.5">
            <span className="text-lg">{r.emoji}</span>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium truncate">{r.name} {r.rotating && <span className="text-xs text-muted-foreground">(rotating)</span>}</div>
              {r.description && <div className="text-xs text-muted-foreground truncate">{r.description}</div>}
            </div>
            <Button size="sm" variant="ghost" onClick={() => { setEditing(r.slug); setName(r.name); setEmoji(r.emoji); setDesc(r.description ?? ""); }}>Rename</Button>
            <Button size="sm" variant="ghost" onClick={() => void toggleVisible(r)}>{r.visible ? "Hide" : "Show"}</Button>
            <Button size="sm" variant="ghost" className="text-destructive" onClick={() => void del(r.slug)}><Trash2 className="w-3.5 h-3.5"/></Button>
          </div>
        ))}
        {rows.length === 0 && <p className="text-sm text-muted-foreground">No topic rooms yet.</p>}
      </div>
    </div>
  );
}

function SeasonalEffectsSwitch() {
  const [enabled, setEnabled] = useState(() =>
    typeof window === "undefined" || localStorage.getItem("sidethoughts-seasonal-effects") !== "false"
  );
  function update(value: boolean) {
    setEnabled(value);
    localStorage.setItem("sidethoughts-seasonal-effects", String(value));
    window.dispatchEvent(new CustomEvent("seasonal-effects-updated", { detail: { enabled: value } }));
  }
  return <Switch aria-label="Show seasonal decorations" checked={enabled} onCheckedChange={update}/>;
}

function SeasonalEffectsTab() {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-4 rounded-lg border border-border p-4">
        <div className="space-y-1">
          <Label>Show seasonal decorations</Label>
          <p className="text-xs text-muted-foreground">Turn snowfall, holiday decorations, and seasonal effects on or off on this device.</p>
        </div>
        <SeasonalEffectsSwitch/>
      </div>
    </div>
  );
}

function HolidaysTab() {
  const { account } = useSession();
  const [rows, setRows] = useState<Array<{ id: string; name: string; emoji: string; description: string | null; start_date: string; end_date: string; accent_color: string | null; enabled: boolean }>>([]);
  const [form, setForm] = useState({ name: "", emoji: "✨", description: "", start_date: "", end_date: "", accent_color: "" });

  async function load() {
    if (!account) return;
    const { data } = await supabase.rpc("list_all_holidays", { _caller_code: account.account_number });
    setRows((data as typeof rows) ?? []);
  }
  useEffect(() => { void load(); }, [account?.account_number]);

  async function add() {
    if (!account || !form.name.trim() || !form.start_date || !form.end_date) return;
    const { error } = await supabase.rpc("add_holiday", {
      _caller_code: account.account_number, _name: form.name.trim(), _emoji: form.emoji, _description: form.description,
      _start_date: form.start_date, _end_date: form.end_date, _accent_color: form.accent_color,
    });
    if (error) { toast.error(error.message); return; }
    setForm({ name: "", emoji: "✨", description: "", start_date: "", end_date: "", accent_color: "" });
    toast.success("Holiday added.");
    void load();
  }
  async function toggle(r: typeof rows[number]) {
    if (!account) return;
    await supabase.rpc("set_holiday_enabled", { _caller_code: account.account_number, _id: r.id, _enabled: !r.enabled });
    void load();
  }
  async function del(id: string) {
    if (!account) return;
    if (!window.confirm("Remove this holiday entirely?")) return;
    await supabase.rpc("delete_holiday", { _caller_code: account.account_number, _id: id });
    void load();
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">When a holiday is active, its decorations appear throughout the website (for example, falling snow for the winter holidays and lanterns and a crescent for Ramadan). Turn any one off, edit its dates, or add your own — nothing here is fixed.</p>
      <div className="rounded-lg border border-border p-3 space-y-2">
        <p className="text-sm font-medium">Add a holiday / season</p>
        <div className="flex gap-2">
          <Input value={form.emoji} onChange={e => setForm(f => ({ ...f, emoji: e.target.value }))} className="w-14 text-center" maxLength={4}/>
          <Input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="Name"/>
        </div>
        <Textarea value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} placeholder="A short explainer people can tap '?' to read" rows={2}/>
        <div className="flex gap-2 items-center">
          <Input type="date" value={form.start_date} onChange={e => setForm(f => ({ ...f, start_date: e.target.value }))}/>
          <span className="text-muted-foreground text-xs">to</span>
          <Input type="date" value={form.end_date} onChange={e => setForm(f => ({ ...f, end_date: e.target.value }))}/>
          <Input type="color" value={form.accent_color || "#facc15"} onChange={e => setForm(f => ({ ...f, accent_color: e.target.value }))} className="w-12 p-1"/>
        </div>
        <div className="flex justify-end"><Button size="sm" onClick={add} disabled={!form.name.trim() || !form.start_date || !form.end_date}>Add</Button></div>
      </div>
      <div className="space-y-2">
        {rows.map(r => (
          <div key={r.id} className="flex items-center gap-2 rounded-lg border border-border p-2.5">
            <span className="text-lg">{r.emoji}</span>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium truncate">{r.name}</div>
              <div className="text-xs text-muted-foreground">{r.start_date} → {r.end_date}</div>
            </div>
            <Switch checked={r.enabled} onCheckedChange={() => void toggle(r)}/>
            <Button size="sm" variant="ghost" className="text-destructive" onClick={() => void del(r.id)}><Trash2 className="w-3.5 h-3.5"/></Button>
          </div>
        ))}
      </div>
    </div>
  );
}

// Display metadata only — the server (check_achievements RPC) is the source of truth for
// which keys exist and whether they've actually been earned.
const ACHIEVEMENT_DEFS: Record<string, { emoji: string; label: string; blurb: string }> = {
  first_message: { emoji: "💬", label: "First Words", blurb: "Sent your first message." },
  first_diary_entry: { emoji: "📔", label: "Dear Diary", blurb: "Wrote your first diary page." },
  prompt_explorer: { emoji: "✍️", label: "Prompt Explorer", blurb: "Answered 5 daily prompts." },
  prompt_master: { emoji: "📚", label: "Prompt Master", blurb: "Answered 20 daily prompts." },
  game_explorer: { emoji: "🎮", label: "Game Explorer", blurb: "Played 3 different games." },
  game_enthusiast: { emoji: "🕹️", label: "Game Enthusiast", blurb: "Played 8 different games." },
  friend_maker: { emoji: "🤝", label: "Friend Maker", blurb: "Made your first friend." },
  social_butterfly: { emoji: "🦋", label: "Social Butterfly", blurb: "Made 5 friends." },
  kind_soul: { emoji: "💛", label: "Kind Soul", blurb: "Posted your first kindness note." },
  kindness_regular: { emoji: "🌻", label: "Kindness Regular", blurb: "Posted 10 kindness notes." },
  beloved_note: { emoji: "💫", label: "Beloved Note", blurb: "One of your notes got 5+ hearts." },
  time_traveler: { emoji: "📬", label: "Time Traveler", blurb: "Wrote a time capsule to your future self." },
  mood_tracker: { emoji: "📈", label: "Mood Tracker", blurb: "Logged your mood 7 times." },
  night_owl: { emoji: "🦉", label: "Night Owl", blurb: "Sent a message between midnight and 4am." },
};

function AchievementsTab() {
  const { account } = useSession();
  const [earned, setEarned] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!account) return;
    void supabase.rpc("check_achievements", { _caller_code: account.account_number }).then(({ data }) => {
      const rows = (data as { achievement_key: string; earned_at: string }[]) ?? [];
      const map: Record<string, string> = {};
      rows.forEach(r => { map[r.achievement_key] = r.earned_at; });
      setEarned(map);
    });
  }, [account?.account_number]);

  const keys = Object.keys(ACHIEVEMENT_DEFS);
  const count = keys.filter(k => earned[k]).length;

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">{count} of {keys.length} unlocked.</p>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        {keys.map(k => {
          const def = ACHIEVEMENT_DEFS[k]!;
          const unlocked = !!earned[k];
          return (
            <div key={k} className={`rounded-lg border p-3 text-center ${unlocked ? "border-primary/40 bg-primary/5" : "border-border opacity-50"}`}>
              <div className="text-2xl">{unlocked ? def.emoji : "🔒"}</div>
              <div className="text-xs font-medium mt-1">{def.label}</div>
              <div className="text-[10px] text-muted-foreground mt-0.5">{def.blurb}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function GuidelinesTab() {
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">These rules exist to keep everyone here safe. Breaking any of them can get you banned.</p>
      <ul className="space-y-3 text-sm text-foreground">
        <li className="flex gap-3"><span>💜</span><span><b>Be kind.</b> People are here to hang out and be heard. React with support, not judgment.</span></li>
        <li className="flex gap-3"><span>🕶️</span><span><b>Stay anonymous.</b> Don't share personal info about yourself or others.</span></li>
        <li className="flex gap-3"><span>🚫</span><span><b>No slurs or harassment.</b> Certain words trigger an automatic 10-year ban.</span></li>
        <li className="flex gap-3"><span>🔞</span><span><b>Nothing sexual or graphic.</b> No sexual content, gore, or anything involving minors.</span></li>
        <li className="flex gap-3"><span>🩹</span><span><b>No encouraging self-harm.</b> Never push anyone toward hurting themselves or others.</span></li>
        <li className="flex gap-3"><span>🎣</span><span><b>No spam, scams, or links to unsafe places.</b></span></li>
        <li className="flex gap-3"><span>🧠</span><span><b>Not a crisis service.</b> If you or someone else is in danger, please contact a local helpline.</span></li>
        <li className="flex gap-3"><span>📮</span><span><b>Report anything shady.</b> Use the ⋯ menu on any message.</span></li>
        <li className="flex gap-3"><span>🎂</span><span><b>13+ only, and be honest about your age.</b> Age rules keep adults and minors from friending each other.</span></li>
      </ul>
      <p className="text-xs text-destructive font-medium">If you fail to follow any of the guidelines, you will get banned.</p>
    </div>
  );
}

function ModTeamTab() {
  const { account } = useSession();
  const isCreator = !!account?.is_creator;
  const [rows, setRows] = useState<Array<{ id: string; username: string; is_creator: boolean; is_moderator: boolean }>>([]);
  const [msgOpen, setMsgOpen] = useState(false);
  const [msg, setMsg] = useState("");
  useEffect(() => {
    supabase.rpc("list_mod_team").then(({ data }) => setRows((data as typeof rows) ?? []));
  }, []);
  async function sendToMods() {
    if (!account || !msg.trim()) return;
    const { error } = await supabase.rpc("send_mod_team_message", { _caller_code: account.account_number, _content: msg.trim() });
    if (error) { toast.error(error.message); return; }
    toast.success("Your message was sent to the moderation team.");
    setMsg(""); setMsgOpen(false);
  }
  // Removing a mod right here immediately drops them from this list — no need to bounce
  // through "Search users" and reopen this tab to see the change take effect.
  async function removeMod(r: typeof rows[number]) {
    if (!account || !isCreator) return;
    const { error } = await supabase.rpc("set_moderator", { _caller_code: account.account_number, _target_id: r.id, _make_moderator: false });
    if (error) { toast.error(error.message); return; }
    setRows(prev => prev.filter(x => x.id !== r.id));
    toast.success(`${r.username} is no longer a moderator.`);
  }
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">The people keeping this community safe.</p>
      <div className="rounded-lg border border-border divide-y divide-border">
        {rows.length === 0 && <div className="p-3 text-sm text-muted-foreground">No moderators yet.</div>}
        {rows.map(r => (
          <div key={r.id} className="flex items-center gap-2 p-3">
            <span className="text-sm font-medium" style={r.is_creator ? { color: "#FFC42E" } : undefined}>{r.username}</span>
            {r.is_creator && <BadgeCheck className="w-3.5 h-3.5" style={{ color: "#FFC42E" }}/>}
            {r.is_moderator && !r.is_creator && <span title="Moderator">🛡️</span>}
            <span className="ml-auto text-xs text-muted-foreground">{r.is_creator ? "Developer" : "Moderator"}</span>
            {isCreator && !r.is_creator && (
              <Button size="sm" variant="ghost" className="text-destructive h-7 px-2" onClick={() => void removeMod(r)}>Remove</Button>
            )}
          </div>
        ))}
      </div>
      {!account?.is_creator && !account?.is_moderator && (
        <>
          {!msgOpen ? (
            <Button className="w-full" onClick={() => setMsgOpen(true)}>Message the moderation team</Button>
          ) : (
            <div className="space-y-2 rounded-lg border border-border p-3">
              <Label>Message to the moderation team</Label>
              <Textarea rows={5} value={msg} onChange={e => setMsg(e.target.value)} placeholder="What would you like to tell the mod team?"/>
              <div className="flex gap-2 justify-end">
                <Button variant="secondary" onClick={() => { setMsgOpen(false); setMsg(""); }}>Cancel</Button>
                <Button onClick={sendToMods} disabled={!msg.trim()}>Send</Button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function FriendRequestsTab() {
  const { account } = useSession();
  const [rows, setRows] = useState<Array<{ id: string; from_id: string; from_username: string; to_id: string; to_username: string; status: string; direction: "incoming" | "outgoing"; created_at: string }>>([]);
  async function load() {
    if (!account) return;
    const { data } = await supabase.rpc("list_friend_requests", { _caller_code: account.account_number });
    setRows((data as typeof rows) ?? []);
  }
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [account?.id]);
  async function respond(id: string, accept: boolean) {
    if (!account) return;
    const { error } = await supabase.rpc("respond_friend_request", { _caller_code: account.account_number, _request_id: id, _accept: accept });
    if (error) { toast.error(error.message); return; }
    toast.success(accept ? "Friend request accepted. You can now DM each other." : "Friend request denied.");
    load();
  }
  const incoming = rows.filter(r => r.direction === "incoming" && r.status === "pending");
  const outgoing = rows.filter(r => r.direction === "outgoing");
  const accepted = rows.filter(r => r.status === "accepted");
  return (
    <div className="space-y-4">
      <div>
        <Label>Incoming</Label>
        {incoming.length === 0 && <div className="text-sm text-muted-foreground mt-1">No incoming friend requests.</div>}
        <div className="space-y-2 mt-2">
          {incoming.map(r => (
            <div key={r.id} className="p-3 border border-border rounded-md flex items-center gap-2">
              <span className="text-sm">{r.from_username}</span>
              <div className="ml-auto flex gap-2">
                <Button size="sm" variant="secondary" onClick={() => respond(r.id, false)}>Deny</Button>
                <Button size="sm" onClick={() => respond(r.id, true)}>Accept</Button>
              </div>
            </div>
          ))}
        </div>
      </div>
      <div>
        <Label>Sent</Label>
        {outgoing.length === 0 && <div className="text-sm text-muted-foreground mt-1">You haven't sent any friend requests.</div>}
        <div className="space-y-2 mt-2">
          {outgoing.map(r => (
            <div key={r.id} className="p-2 border border-border rounded-md text-sm flex items-center gap-2">
              <span>{r.to_username}</span>
              <span className="ml-auto text-xs text-muted-foreground">{r.status}</span>
            </div>
          ))}
        </div>
      </div>
      <div>
        <Label>Friends</Label>
        {accepted.length === 0 && <div className="text-sm text-muted-foreground mt-1">No friends yet.</div>}
        <div className="space-y-2 mt-2">
          {accepted.map(r => (
            <div key={r.id} className="p-2 border border-border rounded-md text-sm">
              {r.direction === "incoming" ? r.from_username : r.to_username}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function HelpSearch() {
  const [q, setQ] = useState("");
  const [answer, setAnswer] = useState<string | null>(null);
  const [topic, setTopic] = useState<string>("none");
  const [busy, setBusy] = useState(false);

  async function ask(e: React.FormEvent) {
    e.preventDefault();
    if (!q.trim() || busy) return;
    setBusy(true);
    setAnswer(null);
    try {
      const res = await askHelp({ data: { question: q.trim() } });
      setAnswer(res.answer);
      setTopic(res.topic ?? "none");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Sorry, I couldn't answer that.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-2xl border border-border bg-card p-4 space-y-3">
      <p className="font-semibold text-foreground">Ask about Sidethoughts</p>
      <form onSubmit={ask} className="flex gap-2">
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="e.g. how do I DM someone?"
          aria-label="Ask the help assistant"
        />
        <Button type="submit" disabled={busy || !q.trim()}>{busy ? "..." : "Ask"}</Button>
      </form>
      {answer && (
        <div className="flex gap-3 items-start">
          <HelpAnimation topic={topic}/>
          <p className="whitespace-pre-wrap text-foreground flex-1">{answer}</p>
        </div>
      )}
      <p className="text-xs text-muted-foreground">Answered by an AI assistant that only knows about Sidethoughts.</p>
    </div>
  );
}

function HelpTab() {
  return (
    <div className="space-y-4 text-sm">
      <HelpSearch />
      <p className="text-muted-foreground">A guide to the main Sidethoughts features. You can open Settings at any time to find these tools.</p>

      <section className="space-y-1">
        <h3 className="font-semibold text-foreground">Anonymous account &amp; privacy</h3>
        <p>Sidethoughts does not ask for your email, real name, or phone number. Your account is identified by a private 10-digit account code shown under <b>Settings → Profile</b>.</p>
        <ul className="list-disc pl-5 space-y-1 text-muted-foreground">
          <li>Copy your account code and keep it somewhere safe. It is the way to sign back in on another device through <b>Settings → Account</b>.</li>
          <li>If you lose the code, there is no email-based password reset.</li>
          <li>Choose a username and pronouns in Profile, set your username colour, and control whether you accept DMs.</li>
          <li>Use <b>Blocked users</b> in Settings to review or unblock people.</li>
        </ul>
      </section>

      <section className="space-y-1">
        <h3 className="font-semibold text-foreground">Rooms, chatting &amp; friends</h3>
        <p>The public <b>vent</b> room is for getting things off your chest; <b>chat</b> is for everyday conversation. Other topic rooms may be available in the room picker.</p>
        <ul className="list-disc pl-5 space-y-1 text-muted-foreground">
          <li>Use the ⋯ menu or long-press on a user's message to find actions such as sending a friend request or reporting a message.</li>
          <li>Open <b>Friend requests</b> in Settings to manage incoming and outgoing requests and see your friends.</li>
          <li>After a friend request is accepted, you can chat privately in <b>Messages</b>. Your profile's DMs setting controls whether people can contact you.</li>
          <li>Use the message options to report concerning behaviour. Stay anonymous and don't share identifying information.</li>
        </ul>
      </section>

      <section className="space-y-1">
        <h3 className="font-semibold text-foreground">Diary / Journal</h3>
        <p>Use the Diary or Journal area as a private place to write and revisit your thoughts. The journal includes a room switcher and a new-tab option for a more spacious writing view. It is designed to support offline writing when the connection is unavailable; changes that need syncing may wait until you reconnect.</p>
      </section>

      <section className="space-y-1">
        <h3 className="font-semibold text-foreground">Daily prompts</h3>
        <p>Daily prompts give you a question or idea to reflect on when you aren't sure what to write. You can answer prompts and build a writing habit over time. Some prompt suggestions may be reviewed before they become available to everyone.</p>
      </section>

      <section className="space-y-1">
        <h3 className="font-semibold text-foreground">Time capsules 📬</h3>
        <p>Create a message for your future self and choose when it should arrive. Custom time capsules support durations from <b>1 day up to 100 years</b>. An arrival sound can let you know when a capsule is ready. Check the time-capsule area for your available capsule controls and status.</p>
      </section>

      <section className="space-y-1">
        <h3 className="font-semibold text-foreground">Notifications 🔔</h3>
        <p>Open the notification bell or inbox to review updates in one place. Notifications have read/unread states so you can tell which items you've already checked. Notification sounds can be adjusted under <b>Settings → Notification sounds</b>.</p>
      </section>

      <section className="space-y-1">
        <h3 className="font-semibold text-foreground">Games 🎮</h3>
        <p>Open <b>Games</b> from the site's navigation to explore the available mini-games. Game progress and controls vary by game; follow the instructions shown inside each one. Your achievements can include milestones for exploring games.</p>
      </section>

      <section className="space-y-1">
        <h3 className="font-semibold text-foreground">Streaks &amp; achievements 🏆</h3>
        <ul className="list-disc pl-5 space-y-1 text-muted-foreground">
          <li><b>Streaks &amp; rewards</b> shows your activity streak and available milestones.</li>
          <li><b>Achievements</b> tracks milestones such as sending your first message, writing a diary entry, answering daily prompts, trying games, making friends, and posting kindness notes.</li>
          <li>Some features also include collections or progress of their own. Check each section for your current progress.</li>
        </ul>
      </section>

      <section className="space-y-1">
        <h3 className="font-semibold text-foreground">Settings &amp; personalisation</h3>
        <ul className="list-disc pl-5 space-y-1 text-muted-foreground">
          <li><b>Light / Dark mode</b> changes the site's appearance.</li>
          <li><b>Notification sounds</b> lets you adjust sound preferences.</li>
          <li><b>About Sidethoughts</b> has information about the site; <b>Community guidelines</b> explains the rules.</li>
          <li><b>Feedback/Suggestions</b> is where you can send ideas or report a problem to the team.</li>
          <li>Seasonal banners or topic rooms may appear when enabled by the site team.</li>
        </ul>
      </section>

      <section className="space-y-1">
        <h3 className="font-semibold text-foreground">Safety, reports &amp; bans</h3>
        <ul className="list-disc pl-5 space-y-1 text-muted-foreground">
          <li>Be respectful. Harassment, slurs, sexual content, graphic content, scams, and encouragement of self-harm are not allowed.</li>
          <li>Use the ⋯ menu on a message to report something concerning.</li>
          <li>Moderators review reports and can apply strikes or bans. If a ban screen offers an appeal, use it to contact the moderation team.</li>
          <li>Sidethoughts is not an emergency or crisis service. If someone is in immediate danger, contact local emergency services or a crisis helpline.</li>
        </ul>
      </section>

      <p className="text-xs text-muted-foreground">Tip: if a feature mentioned here isn't visible, it may not be enabled for your account or may have moved. Be kind, protect your privacy, and take care of yourself.</p>
    </div>
  );
}

function HelplineTab() {
  const lines: { region: string; name: string; contact: string; href?: string }[] = [
    { region: "International", name: "Find A Helpline", contact: "findahelpline.com", href: "https://findahelpline.com" },
    { region: "USA", name: "988 Suicide & Crisis Lifeline", contact: "Call or text 988", href: "tel:988" },
    { region: "USA", name: "Crisis Text Line", contact: "Text HOME to 741741", href: "sms:741741" },
    { region: "UK & ROI", name: "Samaritans", contact: "116 123", href: "tel:116123" },
    { region: "Canada", name: "Talk Suicide Canada", contact: "1-833-456-4566", href: "tel:18334564566" },
    { region: "Australia", name: "Lifeline", contact: "13 11 14", href: "tel:131114" },
    { region: "EU", name: "European Emergency", contact: "112", href: "tel:112" },
  ];
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">If you or someone you know is in crisis, please reach out to a trained professional. This app is not a crisis service.</p>
      <div className="rounded-lg border border-border divide-y divide-border">
        {lines.map(l => (
          <a key={l.name} href={l.href} target="_blank" rel="noreferrer" className="flex items-center gap-3 p-3 hover:bg-accent/40">
            <div className="flex-1">
              <div className="text-sm font-medium text-foreground">{l.name}</div>
              <div className="text-xs text-muted-foreground">{l.region} · {l.contact}</div>
            </div>
            <ChevronRight className="w-4 h-4 text-muted-foreground"/>
          </a>
        ))}
      </div>
    </div>
  );
}