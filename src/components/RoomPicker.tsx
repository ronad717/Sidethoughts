import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/lib/session";
import { todaysPrompt } from "@/lib/dailyPrompt";
import { useGameActivity } from "@/games/presence";
import { defaultSiteConfig, loadSiteConfig, mergeSiteConfig, SiteConfig } from "@/lib/site-config";
import { useCustomRooms } from "@/lib/customRooms";
import { Share2, HelpCircle } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { toast } from "sonner";

type Holiday = { id: string; name: string; emoji: string; description: string | null; accent_color: string | null };

export function RoomPicker({ onPick, onQuiet, onGames }: { onPick: (r: string) => void; onQuiet?: () => void; onGames?: () => void }) {
  const { account } = useSession();
  const [counts, setCounts] = useState({ vent: 0, chat: 0 });
  const [visits, setVisits] = useState<{ unique: number; total: number } | null>(null);
  const { total: playingNow } = useGameActivity();
  const prompt = todaysPrompt();
  const [siteConfig, setSiteConfig] = useState(defaultSiteConfig);
  const customRooms = useCustomRooms();
  const [holiday, setHoliday] = useState<Holiday | null>(null);
  const [holidayInfoOpen, setHolidayInfoOpen] = useState(false);

  useEffect(() => {
    supabase.rpc("get_active_holiday").then(({ data }) => {
      const row = Array.isArray(data) && data.length > 0 ? (data[0] as Holiday) : null;
      setHoliday(row);
    });
  }, []);

  useEffect(() => {
    void loadSiteConfig().then(setSiteConfig);
    const onUpdate = (event: Event) => {
      const detail = (event as CustomEvent<SiteConfig>).detail;
      if (detail) setSiteConfig(mergeSiteConfig(detail));
    };
    window.addEventListener("site-config-updated", onUpdate);
    return () => window.removeEventListener("site-config-updated", onUpdate);
  }, []);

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

  useEffect(() => {
    if (!account?.is_creator) return;
    let alive = true;
    async function loadVisits() {
      const { data } = await supabase.rpc("get_visit_stats", { _caller_code: account!.account_number });
      if (!alive) return;
      const row = Array.isArray(data) && data.length > 0 ? data[0] as { unique_visitors: number; total_visits: number } : null;
      if (row) setVisits({ unique: row.unique_visitors, total: Number(row.total_visits) });
    }
    loadVisits();
    const t = setInterval(loadVisits, 30_000);
    return () => { alive = false; clearInterval(t); };
  }, [account?.is_creator, account?.account_number]);

  return (
    <div className="min-h-[100dvh] grid place-items-center p-3 sm:p-6 bg-background app-glow">
      <div className="w-full max-w-3xl animate-rise">
        {siteConfig.seasonalReskinsVisible && holiday && (
          <div
            className="mb-4 sm:mb-6 flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm"
            style={{ borderColor: (holiday.accent_color || "#facc15") + "55", background: (holiday.accent_color || "#facc15") + "1a" }}
          >
            <span className="text-lg">{holiday.emoji}</span>
            <span className="font-medium text-foreground">{holiday.name}</span>
            {holiday.description && (
              <Popover open={holidayInfoOpen} onOpenChange={setHolidayInfoOpen}>
                <PopoverTrigger asChild>
                  <button aria-label={`About ${holiday.name}`} className="ml-1 text-muted-foreground hover:text-foreground">
                    <HelpCircle className="w-4 h-4"/>
                  </button>
                </PopoverTrigger>
                <PopoverContent className="w-72 text-sm">{holiday.description}</PopoverContent>
              </Popover>
            )}
          </div>
        )}
        <div className="text-center mb-6 sm:mb-10">
          <h1 className="text-3xl sm:text-4xl md:text-5xl font-semibold text-foreground">Where do you want to go?</h1>
          {account?.username && (
            <p className="mt-3 text-muted-foreground">
              You're signed in as <span className="text-foreground font-medium" style={account.text_color ? { color: account.text_color } : undefined}>{account.username}</span>
            </p>
          )}
          {account?.is_creator && visits && (
            <p className="mt-2 text-sm text-muted-foreground">
              🌐 <span className="text-foreground font-medium">{visits.unique}</span> unique visitors · <span className="text-foreground font-medium">{visits.total}</span> total visits
            </p>
          )}
        </div>
                <button
                        onClick={() => onPick("posts")}
                        className="group rounded-2xl sm:rounded-3xl border border-border surface-card hover:surface-card-hover p-5 sm:p-10 text-left hover:border-primary/60"
                      >
                        <div className="text-4xl sm:text-5xl mb-4 sm:mb-5 transition-transform group-hover:scale-110">📝</div>
                        <div className="flex items-center justify-between gap-4">
                          <h2 className="text-2xl sm:text-3xl md:text-4xl font-semibold text-foreground">Posts</h2>
                          <span className="text-sm px-3 py-1.5 rounded-full bg-secondary text-secondary-foreground whitespace-nowrap">community feed</span>
                        </div>
                        <p className="mt-3 text-base md:text-lg text-muted-foreground">share anything — random thoughts, daily moments, facts, or vents</p>
                      </button>
        
        {(() => {
          const promptSection = prompt && (
            <div
              key="prompt"
              className="mb-4 sm:mb-6 w-full rounded-xl sm:rounded-2xl border border-border/70 bg-secondary/30 hover:bg-secondary/50 px-4 py-3 text-left transition-colors flex items-start gap-2"
            >
              <button onClick={() => onPick("chat")} className="flex-1 min-w-0 text-left">
                <span className="text-[11px] uppercase tracking-wide text-muted-foreground">Today's prompt</span>
                <p className="mt-0.5 text-sm sm:text-base text-foreground">{prompt}</p>
              </button>
              <button
                aria-label="Share today's prompt"
                title="Share today's prompt"
                className="shrink-0 mt-4 text-muted-foreground hover:text-foreground p-1"
                onClick={async (e) => {
                  e.stopPropagation();
                  const shareText = `${siteConfig.brandName}'s prompt of the day: "${prompt}"\nVent, chat, or just think it through anonymously: ${window.location.origin}`;
                  if (navigator.share) {
                    try { await navigator.share({ text: shareText }); } catch { /* user cancelled the share sheet — nothing to do */ }
                    return;
                  }
                  try {
                    await navigator.clipboard.writeText(shareText);
                    toast.success("Copied — paste it anywhere you like.");
                  } catch {
                    toast.error("Couldn't copy that. Try selecting the text manually.");
                  }
                }}
              >
                <Share2 className="w-4 h-4"/>
              </button>
            </div>
          );

          const roomsSection = (
            <div key="rooms" className="grid gap-3 sm:gap-6 mb-3 sm:mb-6">
              <button
                onClick={() => onPick("chat")}
                className="group rounded-2xl sm:rounded-3xl border border-border surface-card hover:surface-card-hover p-5 sm:p-10 text-left hover:border-primary/60"
              >
                <div className="text-4xl sm:text-5xl mb-4 sm:mb-5 transition-transform group-hover:scale-110">💬</div>
                <div className="flex items-center justify-between gap-4">
                  <h2 className="text-2xl sm:text-3xl md:text-4xl font-semibold text-foreground">{siteConfig.sectionLabels.chat}</h2>
                  <span className="text-sm px-3 py-1.5 rounded-full bg-secondary text-secondary-foreground whitespace-nowrap">{counts.chat} online</span>
                </div>
                <p className="mt-3 text-base md:text-lg text-muted-foreground">just talk — no topic, no reason needed</p>
              </button>
              <button
                onClick={() => onPick("vent")}
                className="group rounded-2xl sm:rounded-3xl border border-border surface-card hover:surface-card-hover p-5 sm:p-10 text-left hover:border-primary/60"
              >
                <div className="text-4xl sm:text-5xl mb-4 sm:mb-5 transition-transform group-hover:scale-110">🌧️</div>
                <div className="flex items-center justify-between gap-4">
                  <h2 className="text-2xl sm:text-3xl md:text-4xl font-semibold text-foreground">{siteConfig.sectionLabels.vent}</h2>
                  <span className="text-sm px-3 py-1.5 rounded-full bg-secondary text-secondary-foreground whitespace-nowrap">{counts.vent} online</span>
                </div>
                <p className="mt-3 text-base md:text-lg text-muted-foreground">say what you actually feel, no filter, no judgment</p>
              </button>
              <button
                onClick={() => onPick("feature-polls")}
                className="group rounded-2xl sm:rounded-3xl border border-border surface-card hover:surface-card-hover p-5 sm:p-10 text-left hover:border-primary/60"
              >
                <div className="text-4xl sm:text-5xl mb-4 sm:mb-5 transition-transform group-hover:scale-110">🗳️</div>
                <div className="flex items-center justify-between gap-4">
                  <h2 className="text-2xl sm:text-3xl md:text-4xl font-semibold text-foreground">Feature Polls</h2>
                  <span className="text-sm px-3 py-1.5 rounded-full bg-secondary text-secondary-foreground whitespace-nowrap">vote on ideas</span>
                </div>
                <p className="mt-3 text-base md:text-lg text-muted-foreground">help decide which features SideThoughts should add next</p>
              </button>
              {customRooms.map((r) => (
                <button
                  key={r.slug}
                  onClick={() => onPick(r.slug)}
                  className="group rounded-2xl sm:rounded-3xl border border-border surface-card hover:surface-card-hover p-5 sm:p-8 text-left hover:border-primary/60"
                >
                  <div className="text-3xl sm:text-4xl mb-3 sm:mb-4 transition-transform group-hover:scale-110">{r.emoji}</div>
                  <h2 className="text-xl sm:text-2xl font-semibold text-foreground">{r.name}</h2>
                  {r.description && <p className="mt-2 text-sm md:text-base text-muted-foreground">{r.description}</p>}
                </button>
              ))}
            </div>
          );

          const gamesSection = onGames && siteConfig.gamesVisible && (
            <button
              key="games"
              onClick={onGames}
              className="mb-3 sm:mb-6 w-full group rounded-2xl sm:rounded-3xl border border-border surface-card hover:surface-card-hover p-5 sm:p-10 text-left hover:border-primary/60"
            >
              <div className="text-4xl sm:text-5xl mb-4 sm:mb-5 transition-transform group-hover:scale-110">🎮</div>
              <div className="flex items-center justify-between gap-4">
                <h2 className="text-2xl sm:text-3xl md:text-4xl font-semibold text-foreground">{siteConfig.sectionLabels.games}</h2>
                {playingNow > 0 && (
                  <span className="text-sm px-3 py-1.5 rounded-full bg-secondary text-secondary-foreground whitespace-nowrap">{playingNow} playing</span>
                )}
              </div>
              <p className="mt-3 text-base md:text-lg text-muted-foreground">play built-in games without leaving the website</p>
            </button>
          );

          const bySection = { prompt: promptSection, rooms: roomsSection, games: gamesSection };
          return siteConfig.sectionOrder.map((id) => bySection[id] ?? null);
        })()}
        <div className="grid gap-3 sm:gap-6">
          {onQuiet && (
            <button
              onClick={onQuiet}
              className="group rounded-2xl sm:rounded-3xl border border-border surface-card hover:surface-card-hover p-5 sm:p-10 text-left hover:border-primary/60"
            >
              <div className="text-4xl sm:text-5xl mb-4 sm:mb-5 transition-transform group-hover:scale-110">🌿</div>
              <h2 className="text-2xl sm:text-3xl md:text-4xl font-semibold text-foreground">{siteConfig.sectionLabels.quiet}</h2>
              <p className="mt-3 text-base md:text-lg text-muted-foreground">calm things to do when you need a breather — grow a plant, gaze at stars, breathe, pop bubbles, play chess</p>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}