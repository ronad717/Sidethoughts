import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { RotateCcw } from "lucide-react";

/** Canvas palette. Canvas can't use Tailwind tokens, so games share one palette. */
export const P = {
  bg: "#0b0b0d",
  bgAlt: "#141418",
  line: "#26262e",
  ink: "#f4f4f5",
  dim: "#8b8b96",
  gold: "#FFC42E",
  pink: "#ff5fa2",
  cyan: "#22d3ee",
  green: "#22c55e",
  red: "#ef4444",
  blue: "#60a5fa",
  purple: "#c084fc",
};

export function bestKey(slug: string) {
  return `sv-game-best-${slug}`;
}

/** Persisted personal best for a game. */
export function useBest(slug: string) {
  const [best, setBest] = useState(0);
  useEffect(() => {
    if (typeof window === "undefined") return;
    setBest(Number(localStorage.getItem(bestKey(slug)) || 0));
  }, [slug]);
  const submit = useCallback(
    (score: number) => {
      setBest((b) => {
        if (score > b) {
          try { localStorage.setItem(bestKey(slug), String(score)); } catch { /* ignore */ }
          return score;
        }
        return b;
      });
    },
    [slug],
  );
  return [best, submit] as const;
}

export function HUD({
  score, best, label = "Score", onRestart, extra,
}: {
  score?: number | string;
  best?: number | string;
  label?: string;
  onRestart?: () => void;
  extra?: React.ReactNode;
}) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-1 pb-3">
      <div className="flex min-w-0 flex-wrap items-center gap-2 text-sm">
        {score !== undefined && (
          <span className="rounded-full bg-secondary px-3 py-1 text-secondary-foreground">
            {label} <b className="text-foreground">{score}</b>
          </span>
        )}
        {best !== undefined && (
          <span className="rounded-full bg-secondary px-3 py-1 text-secondary-foreground">
            Best <b className="text-foreground">{best}</b>
          </span>
        )}
        {extra}
      </div>
      {onRestart && (
        <Button variant="secondary" size="sm" className="shrink-0" onClick={onRestart}>
          <RotateCcw className="mr-1.5 h-3.5 w-3.5" /> Restart
        </Button>
      )}
    </div>
  );
}

export function Hint({ children }: { children: React.ReactNode }) {
  return <p className="px-1 pt-3 text-center text-xs text-muted-foreground">{children}</p>;
}

export interface CanvasCtx {
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
}

/**
 * Mounts a responsive canvas and runs a game loop that automatically pauses
 * when the tab is hidden or the component unmounts.
 */
export function useGameCanvas(
  setup: (api: {
    canvas: HTMLCanvasElement;
    ctx: CanvasRenderingContext2D;
    size: () => { w: number; h: number };
    onFrame: (fn: (dt: number, w: number, h: number) => void) => void;
    on: <K extends keyof WindowEventMap>(
      target: Window | HTMLElement | Document,
      type: K | string,
      handler: (e: never) => void,
      opts?: AddEventListenerOptions,
    ) => void;
  }) => void | (() => void),
  deps: unknown[] = [],
) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let w = 0;
    let h = 0;
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = Math.max(1, Math.round(rect.width));
      h = Math.max(1, Math.round(rect.height));
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    canvas.style.display = "block";
    canvas.style.background = "linear-gradient(180deg, #e8eddf 0%, #c9d7bd 100%)";
    resize();
    let ro: ResizeObserver | null = null;
    try {
      if (typeof ResizeObserver !== "undefined") {
        ro = new ResizeObserver(resize);
        ro.observe(canvas);
      } else {
        window.addEventListener("resize", resize);
      }
    } catch {
      window.addEventListener("resize", resize);
    }

    let frame: ((dt: number, w: number, h: number) => void) | null = null;
    const listeners: Array<() => void> = [];

    const cleanupFn = setup({
      canvas,
      ctx,
      size: () => ({ w, h }),
      onFrame: (fn) => { frame = fn; },
      on: (target, type, handler, opts) => {
        const t = target as EventTarget;
        t.addEventListener(type as string, handler as EventListener, opts);
        listeners.push(() => t.removeEventListener(type as string, handler as EventListener, opts));
      },
    });

    let raf = 0;
    let last = performance.now();
    let running = true;
    const tick = (now: number) => {
      if (!running) return;
      raf = requestAnimationFrame(tick);
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      try {
        if (frame && w > 0 && h > 0) frame(dt, w, h);
      } catch (error) {
        // Keep the animation loop alive if one drawing operation is unsupported.
        console.error("Game canvas frame failed:", error);
      }
    };
    raf = requestAnimationFrame(tick);

    const onVis = () => {
      if (document.hidden) {
        running = false;
        cancelAnimationFrame(raf);
      } else if (!running) {
        running = true;
        last = performance.now();
        raf = requestAnimationFrame(tick);
      }
    };
    document.addEventListener("visibilitychange", onVis);

    return () => {
      running = false;
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", onVis);
      ro?.disconnect();
      window.removeEventListener("resize", resize);
      listeners.forEach((off) => off());
      if (typeof cleanupFn === "function") cleanupFn();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return ref;
}

export function Stage({
  children, canvasRef, ratio = "aspect-[3/4] sm:aspect-[4/3]",
}: {
  children?: React.ReactNode;
  canvasRef?: React.RefObject<HTMLCanvasElement | null>;
  ratio?: string;
}) {
  return (
    <div className={`relative w-full ${ratio} overflow-hidden rounded-2xl border border-border bg-card`}>
      {canvasRef && <canvas ref={canvasRef} className="h-full w-full touch-none select-none" />}
      {children}
    </div>
  );
}

export function Overlay({ title, sub, action, onAction }: { title: string; sub?: string; action?: string; onAction?: () => void }) {
  return (
    <div className="absolute inset-0 grid place-items-center bg-background/70 backdrop-blur-sm">
      <div className="px-6 text-center">
        <p className="text-2xl font-semibold text-foreground">{title}</p>
        {sub && <p className="mt-2 text-sm text-muted-foreground">{sub}</p>}
        {action && (
          <Button className="mt-5" onClick={onAction}>
            {action}
          </Button>
        )}
      </div>
    </div>
  );
}