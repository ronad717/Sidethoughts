import { Suspense, useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
import { CALM_ACTIVITIES, getActivity } from "@/games/calm";
import { useGamePresenceHeartbeat } from "@/games/presence";
import { AmbientSound } from "@/components/AmbientSound";
import { defaultSiteConfig, loadSiteConfig } from "@/lib/site-config";
import { useSession } from "@/lib/session";
import { supabase } from "@/integrations/supabase/client";

// Quiet Space activities that also live in the main games hub (plant/stars/chess/trail-quest)
// share the same underlying component and save data — this just gives the hub's real,
// database-backed "X playing" activity count credit for sessions started from here too.
const PRESENCE_SLUG: Record<string, string> = { plant: "plant", stars: "stars", chess: "chess", "trail-quest": "trailquest" };

export function QuietSpace({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const [slug, setSlug] = useState<string | null>(null);
  const active = slug ? getActivity(slug) : null;
  useGamePresenceHeartbeat(open && slug ? (PRESENCE_SLUG[slug] ?? null) : null);
  const [config, setConfig] = useState(defaultSiteConfig);
  useEffect(() => { if (open) void loadSiteConfig().then(setConfig); }, [open]);
  const { account } = useSession();
  useEffect(() => {
    if (!slug || !account) return;
    void supabase.rpc("record_game_play", { _caller_code: account.account_number, _slug: slug });
  }, [slug, account?.account_number]);

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => { onOpenChange(o); if (!o) setSlug(null); }}
    >
      <DialogContent className="w-[calc(100vw-1rem)] max-w-3xl max-h-[90dvh] overflow-y-auto p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl">
            {active ? (
              <>
                <Button variant="ghost" size="icon" aria-label="Back" onClick={() => setSlug(null)}>
                  <ArrowLeft className="h-5 w-5" />
                </Button>
                <span>{active.emoji} {active.title}</span>
              </>
            ) : (
              <span>🌿 Quiet Space</span>
            )}
          </DialogTitle>
        </DialogHeader>

        {config.ambientSoundVisible && (
          <div className="flex justify-center pb-1">
            <AmbientSound/>
          </div>
        )}

        {active ? (
          <div>
            <p className="mb-4 text-sm text-muted-foreground">{active.howTo}</p>
            <Suspense fallback={<div className="grid h-64 place-items-center text-muted-foreground">loading...</div>}>
              <active.Component />
            </Suspense>
          </div>
        ) : (
          <div>
            <p className="mb-5 text-sm text-muted-foreground">
              Somewhere soft to land when the chat feels like a lot. Nothing here can be lost or failed.
            </p>
            <div className="grid gap-3 sm:gap-6 sm:grid-cols-2">
              {CALM_ACTIVITIES.map((a) => (
                <button
                  key={a.slug}
                  onClick={() => setSlug(a.slug)}
                  className="rounded-2xl sm:rounded-3xl border border-border surface-card hover:surface-card-hover p-5 sm:p-7 text-left hover:border-primary/60"
                >
                  <div className="mb-3 text-5xl leading-none">{a.emoji}</div>
                  <div className="text-xl font-semibold text-foreground">{a.title}</div>
                  <p className="mt-2 text-base text-muted-foreground">{a.blurb}</p>
                </button>
              ))}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}