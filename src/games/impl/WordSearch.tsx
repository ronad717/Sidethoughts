import { useCallback, useMemo, useRef, useState } from "react";
import { HUD, Hint, Overlay } from "../kit";

const N = 10;
const POOL = [
  ["CALM", "BREATHE", "SAFE", "KIND", "HOPE", "REST"],
  ["FRIEND", "TALK", "LISTEN", "TRUST", "SHARE", "CARE"],
  ["NIGHT", "OCEAN", "CLOUD", "RIVER", "LIGHT", "QUIET"],
];
const DIRS = [[1, 0], [0, 1], [1, 1], [-1, 1], [-1, 0], [0, -1]];

function build() {
  const words = POOL[Math.floor(Math.random() * POOL.length)]!;
  const grid: string[] = Array(N * N).fill("");
  const placed: { word: string; cells: number[] }[] = [];
  words.forEach((word) => {
    for (let tries = 0; tries < 300; tries++) {
      const [dx, dy] = DIRS[Math.floor(Math.random() * DIRS.length)]!;
      const sx = Math.floor(Math.random() * N), sy = Math.floor(Math.random() * N);
      const cells: number[] = [];
      let ok = true;
      for (let i = 0; i < word.length; i++) {
        const x = sx + dx! * i, y = sy + dy! * i;
        if (x < 0 || y < 0 || x >= N || y >= N) { ok = false; break; }
        const idx = y * N + x;
        if (grid[idx] && grid[idx] !== word[i]) { ok = false; break; }
        cells.push(idx);
      }
      if (!ok) continue;
      cells.forEach((idx, i) => { grid[idx] = word[i]!; });
      placed.push({ word, cells });
      break;
    }
  });
  const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  for (let i = 0; i < grid.length; i++) if (!grid[i]) grid[i] = A[Math.floor(Math.random() * 26)]!;
  return { grid, placed };
}

export default function WordSearch() {
  const [seed, setSeed] = useState(0);
  const { grid, placed } = useMemo(() => build(), [seed]);
  const [found, setFound] = useState<string[]>([]);
  const [sel, setSel] = useState<number[]>([]);
  const dragging = useRef(false);

  const foundCells = useMemo(
    () => new Set(placed.filter((p) => found.includes(p.word)).flatMap((p) => p.cells)),
    [placed, found],
  );
  const done = found.length === placed.length && placed.length > 0;

  const finish = useCallback((cells: number[]) => {
    const hit = placed.find(
      (p) => p.cells.length === cells.length &&
        (p.cells.every((c, i) => c === cells[i]) || p.cells.every((c, i) => c === cells[cells.length - 1 - i])),
    );
    if (hit && !found.includes(hit.word)) setFound((f) => [...f, hit.word]);
    setSel([]);
  }, [placed, found]);

  const enter = (i: number) => {
    if (!dragging.current) return;
    setSel((s) => (s.includes(i) ? s : [...s, i]));
  };

  return (
    <div>
      <HUD score={`${found.length}/${placed.length}`} label="Found" onRestart={() => { setSeed((s) => s + 1); setFound([]); setSel([]); }} />
      <div className="relative">
        <div
          className="grid touch-none grid-cols-10 overflow-hidden rounded-2xl border border-border bg-card"
          onPointerDown={() => { dragging.current = true; }}
          onPointerUp={() => { dragging.current = false; finish(sel); }}
          onPointerLeave={() => { dragging.current = false; setSel([]); }}
        >
          {grid.map((ch, i) => (
            <button
              key={i}
              onPointerDown={() => { dragging.current = true; setSel([i]); }}
              onPointerEnter={() => enter(i)}
              className={`grid aspect-square place-items-center text-[11px] font-semibold sm:text-sm ${
                foundCells.has(i) ? "bg-primary/30 text-foreground" : sel.includes(i) ? "bg-secondary text-foreground" : "text-muted-foreground"
              }`}
            >
              {ch}
            </button>
          ))}
        </div>
        {done && <Overlay title="All found!" action="New grid" onAction={() => { setSeed((s) => s + 1); setFound([]); }} />}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {placed.map((p) => (
          <span
            key={p.word}
            className={`rounded-full px-3 py-1 text-xs ${found.includes(p.word) ? "bg-primary/25 text-foreground line-through" : "bg-secondary text-secondary-foreground"}`}
          >
            {p.word}
          </span>
        ))}
      </div>
      <Hint>Press and drag from the first letter to the last letter of a word.</Hint>
    </div>
  );
}