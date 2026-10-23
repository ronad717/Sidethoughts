import { Suspense, useEffect, useMemo, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Gamepad2, Compass, Map, Sparkles } from "lucide-react";
import { CATEGORIES, GAMES, type GameCategory, getGame } from "@/games/registry";
import { useGameActivity, useGamePresenceHeartbeat } from "@/games/presence";
import { ChallengeButton } from "@/components/ChallengeButton";
import { useSession } from "@/lib/session";
import { supabase } from "@/integrations/supabase/client";

const STORY_GAMES = ["shop-of-almosts", "trailquest"];

function StorybookWorld({ onChoose, counts }: { onChoose: (slug: string) => void; counts: Record<string, number> }) {
  const worlds = useMemo(() => STORY_GAMES.map((slug) => GAMES.find((game) => game.slug === slug)).filter((game): game is (typeof GAMES)[number] => Boolean(game)), []);
  return (
    <div className="storybook-world space-y-4">
      <style>{`
        .storybook-world{color:#f7edda}
        .storybook-world .world-scene{position:relative;isolation:isolate;overflow:hidden;border:1px solid #756044;border-radius:22px;background:#182b31;box-shadow:inset 0 0 0 5px #182b31,inset 0 0 0 6px #8c7857}
        .storybook-world .world-scene svg{display:block;width:100%;height:auto}
        .storybook-world .ink-line{stroke-linecap:round;stroke-linejoin:round}
        .storybook-world .drift-cloud{animation:storybook-cloud 24s ease-in-out infinite alternate}
        .storybook-world .drift-cloud.two{animation-duration:31s;animation-delay:-9s}
        .storybook-world .sway{transform-box:fill-box;transform-origin:bottom center;animation:storybook-sway 4.2s ease-in-out infinite}
        .storybook-world .sway.slow{animation-duration:5.7s;animation-delay:-1.4s}
        .storybook-world .firefly{animation:storybook-glow 2.8s ease-in-out infinite alternate}
        .storybook-world .firefly.two{animation-delay:-1.2s}
        .storybook-world .tiny-walk{animation:storybook-bob 2s ease-in-out infinite}
        .storybook-world .map-pin{position:absolute;z-index:2;display:flex;align-items:center;gap:8px;max-width:calc(50% - 12px);padding:9px 12px;border:2px solid #554532;border-radius:13px;background:#fff2d7;color:#46392b;box-shadow:3px 4px 0 #554532;text-align:left;transition:transform .18s ease,box-shadow .18s ease;font-size:12px;font-weight:700}
        .storybook-world .map-pin:hover,.storybook-world .map-pin:focus-visible{transform:translateY(-3px) rotate(-1deg);box-shadow:3px 7px 0 #554532;outline:2px solid #f2bf6b;outline-offset:2px}
        .storybook-world .map-pin .pin-icon{font-size:22px;line-height:1}
        .storybook-world .map-pin small{display:block;font-size:10px;font-weight:500;color:#78654c;margin-top:2px}
        .storybook-world .pin-shop{left:5%;top:48%}.storybook-world .pin-trail{right:4%;top:22%}
        .storybook-world .world-note{font-family:Georgia,serif;font-style:italic;color:#c7b995}
        .storybook-world .world-game{border:1px solid #6c5a43;background:#23383a;border-radius:16px;padding:13px;text-align:left;transition:transform .18s ease,border-color .18s ease}
        .storybook-world .world-game:hover{transform:translateY(-2px);border-color:#e6bd7a}
        @keyframes storybook-cloud{from{transform:translateX(-7px)}to{transform:translateX(16px)}}
        @keyframes storybook-sway{0%,100%{transform:rotate(-2deg)}50%{transform:rotate(2.5deg)}}
        @keyframes storybook-glow{from{opacity:.35}to{opacity:1}}
        @keyframes storybook-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-3px)}}
        @media(prefers-reduced-motion:reduce){.storybook-world *, .storybook-world *::before,.storybook-world *::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}}
        @media(max-width:480px){.storybook-world .map-pin{padding:7px 8px;gap:5px;font-size:11px}.storybook-world .map-pin .pin-icon{font-size:18px}.storybook-world .pin-shop{left:3%;top:52%}.storybook-world .pin-trail{right:3%;top:20%}}
      `}</style>
      <div className="flex items-start justify-between gap-3">
        <div><p className="text-[11px] uppercase tracking-[.22em] text-amber-200/80">A little world of its own</p><h2 className="mt-1 text-2xl font-semibold tracking-tight">Somewhere Else</h2><p className="mt-1 max-w-xl text-sm text-[#c7b995]">Follow the winding paths. There are small stories tucked between the trees.</p></div>
        <div className="rounded-full border border-[#756044] p-2 text-amber-200"><Compass className="h-5 w-5"/></div>
      </div>
      <div className="world-scene" aria-label="An animated, hand-drawn storybook map with a little village, forest path, shop, and glowing fireflies">
        <svg viewBox="0 0 760 420" role="img" aria-labelledby="storybook-map-title">
          <title id="storybook-map-title">Somewhere Else — a hand-drawn storybook world</title>
          <defs>
            <pattern id="paper-grain" width="28" height="28" patternUnits="userSpaceOnUse"><path d="M2 7l2 1M17 20l3-1M23 4l1 2" stroke="#e8d6aa" strokeWidth="1" opacity=".15"/></pattern>
            <linearGradient id="night-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#233c43"/><stop offset="1" stopColor="#5c6652"/></linearGradient>
          </defs>
          <rect width="760" height="420" fill="url(#night-sky)"/><rect width="760" height="420" fill="url(#paper-grain)"/>
          <g fill="#f4dfab" opacity=".9"><path d="M94 47l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/><path d="M330 37l2 4 4 2-4 1-2 5-2-5-4-1 4-2z"/><circle cx="510" cy="56" r="1.8"/><circle cx="692" cy="88" r="1.5"/><circle cx="405" cy="79" r="1.3"/><circle cx="172" cy="95" r="1.4"/></g>
          <g className="drift-cloud" fill="#8e9b8a" stroke="#273e3c" strokeWidth="3" opacity=".8"><path className="ink-line" d="M62 91q-2-13 12-15 4-21 25-13 12-18 27-2 18-2 19 15 16 3 13 16z"/></g>
          <g className="drift-cloud two" fill="#9aa18a" stroke="#273e3c" strokeWidth="3" opacity=".65"><path className="ink-line" d="M487 105q-2-11 11-13 6-19 23-12 12-15 24-1 17-1 18 14 13 3 10 12z"/></g>
          <path d="M0 253Q100 205 188 248T365 235T540 245T760 222V420H0Z" fill="#6b7655" stroke="#273e3c" strokeWidth="5" className="ink-line"/>
          <path d="M0 304Q115 267 207 300T399 288T570 299T760 277V420H0Z" fill="#465d48" stroke="#273e3c" strokeWidth="4" className="ink-line"/>
          <path d="M91 420Q140 359 219 348T331 301Q383 274 450 299T552 332Q611 348 670 420" fill="none" stroke="#d3b985" strokeWidth="37" className="ink-line"/>
          <path d="M91 420Q140 359 219 348T331 301Q383 274 450 299T552 332Q611 348 670 420" fill="none" stroke="#f1d9a5" strokeWidth="2.5" strokeDasharray="3 11" className="ink-line"/>
          <g stroke="#273e3c" strokeWidth="4" className="ink-line">
            <g transform="translate(125 198)"><path d="M0 64V22" stroke="#624a34" strokeWidth="9"/><path d="M-30 27Q-35 3-14 0Q-4-22 14-8Q38-7 31 17Q46 34 23 42H-17Q-38 42-30 27Z" fill="#344d3b"/><path d="M-19 21q12-11 23 0t19-1" fill="none" stroke="#789064" strokeWidth="2"/></g>
            <g className="sway" transform="translate(690 199)"><path d="M0 64V22" stroke="#624a34" strokeWidth="9"/><path d="M-30 27Q-35 3-14 0Q-4-22 14-8Q38-7 31 17Q46 34 23 42H-17Q-38 42-30 27Z" fill="#344d3b"/><path d="M-19 21q12-11 23 0t19-1" fill="none" stroke="#789064" strokeWidth="2"/></g>
            <g className="sway slow" transform="translate(55 287) scale(.72)"><path d="M0 64V22" stroke="#624a34" strokeWidth="9"/><path d="M-30 27Q-35 3-14 0Q-4-22 14-8Q38-7 31 17Q46 34 23 42H-17Q-38 42-30 27Z" fill="#344d3b"/></g>
          </g>
          <g transform="translate(224 223)" stroke="#493c30" strokeWidth="4" className="ink-line"><path d="M0 36V92" stroke="#6c4934" strokeWidth="6"/><path d="M-37 38L0 0 37 38Z" fill="#a76e4b"/><path d="M-29 37V84H29V37Z" fill="#e4c58c"/><path d="M-9 84V58Q0 45 9 58V84Z" fill="#72503a"/><rect x="-23" y="48" width="10" height="13" rx="2" fill="#f5d58a"/><rect x="13" y="48" width="10" height="13" rx="2" fill="#f5d58a"/><path d="M-42 39L0-7 42 39" fill="none" stroke="#f0d4a0" strokeWidth="2"/></g>
          <g transform="translate(495 169)" stroke="#493c30" strokeWidth="4" className="ink-line"><path d="M0 36V92" stroke="#6c4934" strokeWidth="6"/><path d="M-43 38L0 0 43 38Z" fill="#6d826b"/><path d="M-33 37V84H33V37Z" fill="#d8c49a"/><path d="M-10 84V58Q0 45 10 58V84Z" fill="#72503a"/><rect x="-25" y="48" width="10" height="13" rx="2" fill="#f4d88d"/><rect x="15" y="48" width="10" height="13" rx="2" fill="#f4d88d"/><path d="M-48 39L0-7 48 39" fill="none" stroke="#f0d4a0" strokeWidth="2"/></g>
          <g className="tiny-walk" transform="translate(375 275)" stroke="#263c38" strokeWidth="3" className="ink-line"><path d="M-7 9q-5-13 5-16 11-1 10 11l-1 9" fill="#d9b78b"/><path d="M-9 10q8-7 19 1l5 26-26 0z" fill="#b56c53"/><path d="M-5 37l-5 13M9 37l8 13M-8 17l-10 12M9 17l10 9" fill="none"/><circle cx="0" cy="0" r="1.5" fill="#263c38"/></g>
          <g className="sway" transform="translate(165 350)" stroke="#293e35" strokeWidth="2.5" className="ink-line"><path d="M0 14V-9M0 3L-8-3M0 0L8-7" fill="none"/><circle cx="-8" cy="-5" r="5" fill="#e5a78c"/><circle cx="8" cy="-9" r="5" fill="#e5a78c"/><circle cx="0" cy="-12" r="5" fill="#f0d58b"/></g>
          <g className="firefly" fill="#ffe5a1"><circle cx="314" cy="178" r="3"/><circle cx="316" cy="178" r="7" opacity=".18"/><circle cx="584" cy="258" r="3"/><circle cx="586" cy="258" r="8" opacity=".16"/></g>
          <g className="firefly two" fill="#ffe5a1"><circle cx="420" cy="224" r="2.5"/><circle cx="420" cy="224" r="7" opacity=".18"/><circle cx="96" cy="328" r="2.5"/></g>
          <g fill="#d9c18d" stroke="#293e35" strokeWidth="2"><path d="M36 385q9-14 18 0q-9 8-18 0z"/><path d="M605 384q9-14 18 0q-9 8-18 0z"/><path d="M632 397q7-11 14 0q-7 7-14 0z"/></g>
          <path d="M17 17h726v386H17z" fill="none" stroke="#d8c69d" strokeWidth="2" strokeDasharray="2 8" opacity=".7"/>
        </svg>
        {worlds.map((game) => (
          <button key={game.slug} type="button" className={`map-pin ${game.slug === "shop-of-almosts" ? "pin-shop" : "pin-trail"}`} onClick={() => onChoose(game.slug)} aria-label={`Explore ${game.title}`}>
            <span className="pin-icon">{game.slug === "shop-of-almosts" ? "🏠" : "🌲"}</span><span>{game.title}<small>{(counts[game.slug] ?? 0) > 0 ? `✦ ${counts[game.slug]} playing` : game.slug === "shop-of-almosts" ? "A shop full of almosts" : "A path that remembers"}</small></span>
          </button>
        ))}
      </div>
      <p className="world-note text-xs">Drawn in ink, colored by hand, and a little bit alive. Tap a place on the map to step inside.</p>
      <div className="grid gap-2 sm:grid-cols-2">
        {worlds.map((game) => (
          <button type="button" key={game.slug} className="world-game flex items-start gap-3" onClick={() => onChoose(game.slug)}>
            <span className="text-3xl" aria-hidden="true">{game.slug === "shop-of-almosts" ? "🏠" : "🌲"}</span>
            <span className="min-w-0 flex-1"><span className="flex items-center gap-2 font-semibold">{game.title}{(counts[game.slug] ?? 0) > 0 && <span className="text-[10px] text-amber-200">{counts[game.slug]} playing</span>}</span><span className="mt-1 block text-xs leading-relaxed text-[#c7b995]">{game.blurb}</span></span>
            <span className="pt-1 text-amber-200"><Sparkles className="h-4 w-4"/></span>
          </button>
        ))}
      </div>
      {worlds.length === 0 && <p className="text-sm text-amber-100">The map is quiet for now. More story places will appear here as they are added.</p>}
    </div>
  );
}

export function GamesPanel({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [slug, setSlug] = useState<string | null>(null);
  const [category, setCategory] = useState<GameCategory | "all">("all");
  const [tab, setTab] = useState<"world" | "all">("world");
  const active = slug ? getGame(slug) : null;
  const games = category === "all" ? GAMES : GAMES.filter((g) => g.category === category);
  const { counts, total } = useGameActivity();
  useGamePresenceHeartbeat(open ? slug : null);
  const { account } = useSession();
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
                <Button variant="ghost" size="icon" aria-label="Back to games" onClick={() => setSlug(null)}><ArrowLeft className="h-5 w-5" /></Button>
                <span>{active.emoji} {active.title}</span>
                {(counts[active.slug] ?? 0) > 0 && <span className="text-xs font-normal text-muted-foreground">· {counts[active.slug]} playing now</span>}
              </>
            ) : (
              <><Gamepad2 className="h-5 w-5" /> games{total > 0 && <span className="text-xs font-normal text-muted-foreground">· {total} people playing</span>}</>
            )}
          </DialogTitle>
        </DialogHeader>

        {active ? (
          <div className="space-y-4">
            <style>{`.games-dialog-content{scrollbar-gutter:stable;overscroll-behavior:contain}.games-play-area{min-width:0;width:100%}.games-play-area canvas{max-width:100%;touch-action:none}.games-play-area button{touch-action:manipulation}@media (orientation:landscape) and (max-height:560px){.games-dialog-content{padding:.65rem!important;max-height:98dvh}.games-dialog-content [data-radix-dialog-title]{font-size:1rem}.games-play-area{min-width:0}.games-play-area .relative.w-full{max-width:100%}.games-play-area .grid{min-width:0}.games-play-area .space-y-4{gap:.5rem}}`}</style>
            <div className="flex items-center justify-between flex-wrap gap-2"><p className="text-sm text-muted-foreground flex-1 min-w-[140px]">{active.blurb}</p><ChallengeButton slug={active.slug} title={active.title} emoji={active.emoji}/></div>
            <Suspense fallback={<div className="grid h-72 place-items-center text-muted-foreground">loading game…</div>}><div className="games-play-area min-w-0"><active.Component /></div></Suspense>
            <div className="rounded-xl border border-border bg-muted/30 p-4 text-sm space-y-2"><div><b>Objective:</b> {active.objective}</div><div><b>Controls:</b> {active.controls}</div>{active.tips && <div><b>Tip:</b> {active.tips}</div>}</div>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">Built into SideThoughts — no external game sites, downloads, or chat required.</p>
            <div className="flex flex-wrap gap-2" role="tablist" aria-label="Game collection">
              <Button role="tab" aria-selected={tab === "world"} size="sm" variant={tab === "world" ? "default" : "secondary"} onClick={() => setTab("world")}><Map className="mr-1 h-4 w-4"/> New worlds</Button>
              <Button role="tab" aria-selected={tab === "all"} size="sm" variant={tab === "all" ? "default" : "secondary"} onClick={() => setTab("all")}><Gamepad2 className="mr-1 h-4 w-4"/> All games</Button>
            </div>
            {tab === "world" ? (
              <StorybookWorld onChoose={setSlug} counts={counts}/>
            ) : (
              <div className="space-y-4">
                <div className="flex gap-2 overflow-x-auto pb-1">
                  <Button size="sm" variant={category === "all" ? "default" : "secondary"} onClick={() => setCategory("all")}>All</Button>
                  {CATEGORIES.map((c) => <Button key={c.id} size="sm" variant={category === c.id ? "default" : "secondary"} onClick={() => setCategory(c.id)}>{c.emoji} {c.label}</Button>)}
                </div>
                <div className="grid gap-3 grid-cols-1 sm:grid-cols-2">
                  {games.map((game) => <button key={game.slug} onClick={() => setSlug(game.slug)} className="rounded-2xl border border-border bg-card p-5 text-left hover:border-primary/60 hover:bg-muted/30 transition-colors">
                    <div className="text-4xl">{game.emoji}</div>
                    <div className="mt-3 font-semibold flex items-center gap-2 flex-wrap"><span>{game.title}</span>{(counts[game.slug] ?? 0) > 0 && <span className="inline-flex items-center gap-1 text-[11px] font-normal text-muted-foreground"><span className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse" />{counts[game.slug]} playing</span>}</div>
                    <p className="mt-1 text-xs text-muted-foreground line-clamp-3">{game.blurb}</p>
                    {game.slug === "rushline" && <span className="mt-3 inline-block rounded-full bg-primary/10 px-2 py-1 text-[11px] text-primary">3-lane runner</span>}
                  </button>)}
                </div>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
