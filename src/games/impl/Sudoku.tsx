import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { HUD, Hint, Overlay } from "../kit";

type Cell = { v: number; fixed: boolean };

function makeSolved(): number[] {
  const base = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  const shuffle = <T,>(a: T[]) => a.map((x) => [Math.random(), x] as const).sort((p, q) => p[0] - q[0]).map(([, x]) => x);
  const nums = shuffle(base);
  const rowsOrder = shuffle([0, 1, 2]).flatMap((band) => shuffle([0, 1, 2]).map((r) => band * 3 + r));
  const colsOrder = shuffle([0, 1, 2]).flatMap((stack) => shuffle([0, 1, 2]).map((c) => stack * 3 + c));
  const pattern = (r: number, c: number) => (3 * (r % 3) + Math.floor(r / 3) + c) % 9;
  const grid: number[] = [];
  rowsOrder.forEach((r) => colsOrder.forEach((c) => grid.push(nums[pattern(r, c)]!)));
  return grid;
}

function makePuzzle(holes = 45) {
  const solution = makeSolved();
  const cells: Cell[] = solution.map((v) => ({ v, fixed: true }));
  const idx = [...Array(81).keys()].sort(() => Math.random() - 0.5).slice(0, holes);
  idx.forEach((i) => { cells[i] = { v: 0, fixed: false }; });
  return { cells, solution };
}

export default function Sudoku() {
  const [{ cells, solution }, setPuzzle] = useState(() => makePuzzle());
  const [board, setBoard] = useState<Cell[]>(cells);
  const [sel, setSel] = useState<number | null>(null);
  const [mistakes, setMistakes] = useState(0);
  const solved = board.every((c, i) => c.v === solution[i]);

  const restart = useCallback(() => {
    const p = makePuzzle();
    setPuzzle(p); setBoard(p.cells); setSel(null); setMistakes(0);
  }, []);

  const put = useCallback((n: number) => {
    if (sel === null) return;
    setBoard((b) => {
      if (b[sel]!.fixed) return b;
      const nb = [...b];
      nb[sel] = { v: n, fixed: false };
      if (n !== 0 && n !== solution[sel]) setMistakes((m) => m + 1);
      return nb;
    });
  }, [sel, solution]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^[1-9]$/.test(e.key)) put(Number(e.key));
      if (e.key === "Backspace" || e.key === "Delete" || e.key === "0") put(0);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [put]);

  return (
    <div>
      <HUD score={mistakes} label="Mistakes" onRestart={restart} />
      <div className="relative">
        <div className="grid aspect-square grid-cols-9 overflow-hidden rounded-2xl border-2 border-border bg-card">
          {board.map((c, i) => {
            const r = Math.floor(i / 9), col = i % 9;
            const wrong = c.v !== 0 && c.v !== solution[i];
            return (
              <button
                key={i}
                onClick={() => setSel(i)}
                className={[
                  "grid place-items-center text-sm font-medium sm:text-base",
                  "border-border/60 border-r border-b",
                  col % 3 === 2 && col !== 8 ? "border-r-2 border-r-border" : "",
                  r % 3 === 2 && r !== 8 ? "border-b-2 border-b-border" : "",
                  sel === i ? "bg-primary/30" : "",
                  c.fixed ? "text-foreground" : wrong ? "text-destructive" : "text-primary",
                ].join(" ")}
              >
                {c.v || ""}
              </button>
            );
          })}
        </div>
        {solved && <Overlay title="Solved!" sub={`${mistakes} mistakes`} action="New puzzle" onAction={restart} />}
      </div>
      <div className="mt-3 grid grid-cols-5 gap-2 sm:grid-cols-10">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
          <Button key={n} variant="secondary" onClick={() => put(n)}>{n}</Button>
        ))}
        <Button variant="ghost" onClick={() => put(0)}>Clear</Button>
      </div>
      <Hint>Tap a cell, then a number. Keyboard 1–9 works too.</Hint>
    </div>
  );
}