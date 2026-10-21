import { useCallback, useEffect, useRef, useState } from "react";
import { HUD, Hint, Overlay, useBest } from "../kit";

type Grid = number[];
const SIZE = 4;

function emptyGrid(): Grid { return Array<number>(SIZE * SIZE).fill(0); }
function addTile(g: Grid) {
  const free = g.map((v, i) => (v === 0 ? i : -1)).filter((i) => i >= 0);
  if (!free.length) return;
  const i = free[Math.floor(Math.random() * free.length)]!;
  g[i] = Math.random() < 0.9 ? 2 : 4;
}
function slideLine(line: number[]) {
  const vals = line.filter((v) => v !== 0);
  const out: number[] = [];
  let gained = 0;
  for (let i = 0; i < vals.length; i++) {
    if (vals[i] === vals[i + 1]) { out.push(vals[i]! * 2); gained += vals[i]! * 2; i++; }
    else out.push(vals[i]!);
  }
  while (out.length < SIZE) out.push(0);
  return { out, gained };
}
function move(g: Grid, dir: "l" | "r" | "u" | "d") {
  const next = emptyGrid();
  let gained = 0, moved = false;
  for (let i = 0; i < SIZE; i++) {
    const line: number[] = [];
    for (let j = 0; j < SIZE; j++) {
      const idx = dir === "l" || dir === "r" ? i * SIZE + j : j * SIZE + i;
      line.push(g[idx]!);
    }
    const src = dir === "r" || dir === "d" ? [...line].reverse() : line;
    const res = slideLine(src);
    gained += res.gained;
    const final = dir === "r" || dir === "d" ? [...res.out].reverse() : res.out;
    for (let j = 0; j < SIZE; j++) {
      const idx = dir === "l" || dir === "r" ? i * SIZE + j : j * SIZE + i;
      next[idx] = final[j]!;
      if (next[idx] !== g[idx]) moved = true;
    }
  }
  return { next, gained, moved };
}
function canMove(g: Grid) {
  return (["l", "r", "u", "d"] as const).some((d) => move(g, d).moved);
}

const TILE: Record<number, string> = {
  2: "bg-secondary text-foreground", 4: "bg-secondary text-foreground",
  8: "bg-primary/30 text-foreground", 16: "bg-primary/45 text-foreground",
  32: "bg-primary/60 text-primary-foreground", 64: "bg-primary/75 text-primary-foreground",
  128: "bg-primary/85 text-primary-foreground", 256: "bg-primary text-primary-foreground",
  512: "bg-primary text-primary-foreground", 1024: "bg-primary text-primary-foreground",
  2048: "bg-primary text-primary-foreground",
};

export default function G2048() {
  const [best, submitBest] = useBest("2048");
  const [grid, setGrid] = useState<Grid>(() => { const g = emptyGrid(); addTile(g); addTile(g); return g; });
  const [score, setScore] = useState(0);
  const [over, setOver] = useState(false);
  const boardRef = useRef<HTMLDivElement>(null);

  const restart = useCallback(() => {
    const g = emptyGrid(); addTile(g); addTile(g);
    setGrid(g); setScore(0); setOver(false);
  }, []);

  const doMove = useCallback((dir: "l" | "r" | "u" | "d") => {
    setGrid((g) => {
      if (over) return g;
      const { next, gained, moved } = move(g, dir);
      if (!moved) return g;
      addTile(next);
      setScore((s) => { const ns = s + gained; submitBest(ns); return ns; });
      if (!canMove(next)) setOver(true);
      return next;
    });
  }, [over, submitBest]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const map: Record<string, "l" | "r" | "u" | "d"> = {
        ArrowLeft: "l", ArrowRight: "r", ArrowUp: "u", ArrowDown: "d",
        a: "l", d: "r", w: "u", s: "d",
      };
      const dir = map[e.key] ?? map[e.key.toLowerCase()];
      if (dir) { e.preventDefault(); doMove(dir); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [doMove]);

  useEffect(() => {
    const el = boardRef.current;
    if (!el) return;
    let sx = 0, sy = 0;
    const down = (e: PointerEvent) => { sx = e.clientX; sy = e.clientY; };
    const up = (e: PointerEvent) => {
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (Math.abs(dx) < 20 && Math.abs(dy) < 20) return;
      doMove(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "r" : "l") : (dy > 0 ? "d" : "u"));
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointerup", up);
    return () => { el.removeEventListener("pointerdown", down); el.removeEventListener("pointerup", up); };
  }, [doMove]);

  return (
    <div>
      <HUD score={score} best={best} onRestart={restart} />
      <div className="relative">
        <div ref={boardRef} className="grid aspect-square w-full touch-none grid-cols-4 gap-2 rounded-2xl border border-border bg-card p-2">
          {grid.map((v, i) => (
            <div
              key={i}
              className={`grid place-items-center rounded-xl text-xl font-bold transition-colors sm:text-2xl ${v ? TILE[v] ?? "bg-primary text-primary-foreground" : "bg-muted/40 text-transparent"}`}
            >
              {v || ""}
            </div>
          ))}
        </div>
        {over && <Overlay title="No moves left" sub={`Score ${score}`} action="Play again" onAction={restart} />}
      </div>
      <Hint>Arrow keys / WASD on desktop, swipe on mobile.</Hint>
    </div>
  );
}