import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

const LS_ACCT = "anon-account-number";

function code(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(LS_ACCT);
}

/**
 * Marks the signed-in account as actively playing `slug` in the real
 * game_presence table while this hook is mounted, with the same
 * heartbeat/cleanup pattern as chat room presence. No-ops for guests
 * (no account code yet) and clears itself on unmount or slug change.
 */
export function useGamePresenceHeartbeat(slug: string | null) {
  useEffect(() => {
    const c = code();
    if (!c || !slug) return;
    async function beat() {
      await supabase.rpc("upsert_game_presence", { _caller_code: c, _game_slug: slug });
    }
    void beat();
    const t = setInterval(beat, 20_000);
    return () => {
      clearInterval(t);
      void supabase.rpc("clear_game_presence", { _caller_code: c });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);
}

/**
 * Live counts of how many accounts are currently playing each game slug,
 * straight from the database — never fabricated. Polls on the same
 * cadence as the chat room-counts indicator elsewhere in the app.
 */
export function useGameActivity() {
  const [counts, setCounts] = useState<Record<string, number>>({});

  useEffect(() => {
    let alive = true;
    async function load() {
      const { data } = await supabase.rpc("get_game_activity");
      if (!alive) return;
      const next: Record<string, number> = {};
      (data ?? []).forEach((r: { game_slug: string | null; count: number }) => {
        if (r.game_slug) next[r.game_slug] = r.count;
      });
      setCounts(next);
    }
    load();
    const t = setInterval(load, 15_000);
    return () => { alive = false; clearInterval(t); };
  }, []);

  const total = Object.values(counts).reduce((s, n) => s + n, 0);
  return { counts, total };
}
