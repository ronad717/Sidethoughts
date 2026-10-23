import { Suspense, useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Gamepad2 } from "lucide-react";
import { CATEGORIES, GAMES, type GameCategory, getGame } from "@/games/registry";
import { useGameActivity, useGamePresenceHeartbeat } from "@/games/presence";
import { ChallengeButton } from "@/components/ChallengeButton";
import { useSession } from "@/lib/session";
import { supabase } from "@/integrations/supabase/client";

export function GamesPanel({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [slug, setSlug] = useState<string | null>(null);
  const [category, setCategory] = useState<GameCategory | "all">("all");
  const active = slug ? getGame(slug) : null;
  const games = category === "all" ? GAMES : GAMES.filter((g) => g.category === category);
  const { counts, total } = useGameActivity();
  useGamePresenceHeartbeat(open ? slug : null);
  const { account } = useSession();
  // Feeds the game_explorer/game_enthusiast achievements — a single, central place any game
  // counts as "played" from, rather than needing every game file to remember to report in.
  useEffect(() => {
    if (!slug || !account) return;
    void supabase.rpc("record_game_play", { _caller_code: account.account_number, _slug: slug });
  }, [slug, account?.account_number]);

  return (
    <Dialog open={open} onOpenChange={(value) => { onOpenChange(value); if (!value) setSlug(null); }}>
      <DialogContent className="games-dialog-content w-[calc(100vw-1rem)] sm:w-full max-w-6xl max-h-[96dvh] overflow-y-auto overscroll-contain p-3 sm:p-6">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl">
            {active ? (
              <>
                <Button variant="ghost" size="icon" aria-label="Back to games" onClick={() => setSlug(null)}>
                  <ArrowLeft className="h-5 w-5" />
                </Button>
                <span>{active.emoji} {active.title}</span>
                {(counts[active.slug] ?? 0) > 0 && (
                  <span className="text-xs font-normal text-muted-foreground">
                    · {counts[active.slug]} playing now
                  </span>
                )}
              </>
            ) : (
              <>
                <Gamepad2 className="h-5 w-5" /> games
                {total > 0 && (
                  <span className="text-xs font-normal text-muted-foreground">· {total} people playing</span>
                )}
              </>
            )}
          </DialogTitle>
        </DialogHeader>

        {active ? (
          <div className="space-y-4">
            <style>{`.games-dialog-content{scrollbar-gutter:stable;overscroll-behavior:contain}.games-play-area{min-width:0;width:100%}.games-play-area canvas{max-width:100%;touch-action:pan-y}.games-play-area button{touch-action:manipulation}@media (orientation:landscape) and (max-height:560px){.games-dialog-content{padding:.65rem!important;max-height:98dvh}.games-dialog-content [data-radix-dialog-title]{font-size:1rem}.games-play-area{min-width:0}.games-play-area .relative.w-full{max-width:100%}.games-play-area .grid{min-width:0}.games-play-area .space-y-4{gap:.5rem}}`}</style>
            <div className="flex items-center justify-between flex-wrap gap-2">
              <p className="text-sm text-muted-foreground flex-1 min-w-[140px]">{active.blurb}</p>
              <ChallengeButton slug={active.slug} title={active.title} emoji={active.emoji}/>
            </div>
            <Suspense fallback={<div className="grid h-72 place-items-center text-muted-foreground">loading game…</div>}>
              <div className="games-play-area min-w-0"><active.Component /></div>
            </Suspense>
            <div className="rounded-xl border border-border bg-muted/30 p-4 text-sm space-y-2">
              <div><b>Objective:</b> {active.objective}</div>
              <div><b>Controls:</b> {active.controls}</div>
              {active.tips && <div><b>Tip:</b> {active.tips}</div>}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">Built into Sidethoughts — no external game sites, downloads, or chat required.</p>
            <div className="flex gap-2 overflow-x-auto pb-1">
              <Button size="sm" variant={category === "all" ? "default" : "secondary"} onClick={() => setCategory("all")}>All</Button>
              {CATEGORIES.map((c) => (
                <Button key={c.id} size="sm" variant={category === c.id ? "default" : "secondary"} onClick={() => setCategory(c.id)}>
                  {c.emoji} {c.label}
                </Button>
              ))}
            </div>
            <div className="grid gap-3 grid-cols-1 sm:grid-cols-2">
              {games.map((game) => (
                <button key={game.slug} onClick={() => setSlug(game.slug)} className="rounded-2xl border border-border bg-card p-5 text-left hover:border-primary/60 hover:bg-muted/30 transition-colors">
                  <div className="text-4xl">{game.emoji}</div>
                  <div className="mt-3 font-semibold flex items-center gap-2 flex-wrap">
                    <span>{game.title}</span>
                    {(counts[game.slug] ?? 0) > 0 && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-normal text-muted-foreground">
                        <span className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse" />
                        {counts[game.slug]} playing
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground line-clamp-3">{game.blurb}</p>
                  {game.slug === "rushline" && <span className="mt-3 inline-block rounded-full bg-primary/10 px-2 py-1 text-[11px] text-primary">3-lane runner</span>}
                </button>
              ))}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

