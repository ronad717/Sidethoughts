import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

const LS_ACCT = "anon-account-number";

function code(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(LS_ACCT);
}

function localKey(slug: string) {
  return `sv-calm-${slug}`;
}

/**
 * Progress that survives reloads, works offline, and follows the account
 * across devices whenever the person is signed in with their code.
 */
export function useCloudSave<T>(slug: string, initial: T) {
  const [state, setState] = useState<T>(initial);
  const [ready, setReady] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Load: local first (instant + offline), then cloud if it is newer.
  useEffect(() => {
    let alive = true;
    try {
      const raw = localStorage.getItem(localKey(slug));
      if (raw) setState({ ...initial, ...(JSON.parse(raw) as object) } as T);
    } catch { /* ignore */ }
    setReady(true);

    const c = code();
    if (!c) return;
    void (async () => {
      try {
        const { data } = await supabase.rpc("load_game_states", { _caller_code: c });
        const row = (data as { slug: string; data: unknown }[] | null)?.find((r) => r.slug === slug);
        if (alive && row?.data && typeof row.data === "object") {
          setState((prev) => ({ ...(prev as object), ...(row.data as object) }) as T);
        }
      } catch { /* offline is fine */ }
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  // Save: local immediately, cloud debounced.
  useEffect(() => {
    if (!ready) return;
    try { localStorage.setItem(localKey(slug), JSON.stringify(state)); } catch { /* ignore */ }
    const c = code();
    if (!c) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      void supabase
        .rpc("save_game_state", { _caller_code: c, _slug: slug, _data: state as never })
        .then(undefined, () => undefined);
    }, 1200);
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, [state, slug, ready]);

  const reset = useCallback(() => setState(initial), [initial]);

  return [state, setState, { ready, reset }] as const;
}
