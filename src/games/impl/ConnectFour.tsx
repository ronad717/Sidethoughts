import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Hint } from "../kit";

const COLS = 7, ROWS = 6;
type Disc = 0 | 1 | 2;

function winnerOf(b: Disc[]): Disc | 3 | null {
  const at = (r: number, c: number) => (r >= 0 && r < ROWS && c >= 0 && c < COLS ? b[r * COLS + c]! : 0);
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++) {
      const v = at(r, c);
      if (!v) continue;
      for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
        let n = 1;
        while (n < 4 && at(r + dr! * n, c + dc! * n) === v) n++;
        if (n === 4) return v;
      }
    }
  return b.every((v) => v) ? 3 : null;
}
function drop(b: Disc[], col: number, who: Disc): Disc[] | null {
  for (let r = ROWS - 1; r >= 0; r--) {
    if (!b[r * COLS + col]) {
      const nb = [...b];
      nb[r * COLS + col] = who;
      return nb;
    }
  }
  return null;
}
function aiMove(b: Disc[]): number {
  const cols = [...Array(COLS).keys()].filter((c) => !b[c]);
  for (const c of cols) { const t = drop(b, c, 2); if (t && winnerOf(t) === 2) return c; }
  for (const c of cols) { const t = drop(b, c, 1); if (t && winnerOf(t) === 1) return c; }
  const mid = cols.sort((a, z) => Math.abs(3 - a) - Math.abs(3 - z));
  return mid[0] ?? 0;
}

export default function ConnectFour() {
  const [vsAI, setVsAI] = useState(true);
  const [board, setBoard] = useState<Disc[]>(Array(ROWS * COLS).fill(0) as Disc[]);
  const [turn, setTurn] = useState<Disc>(1);
  const result = winnerOf(board);

  const reset = useCallback(() => { setBoard(Array(ROWS * COLS).fill(0) as Disc[]); setTurn(1); }, []);

  useEffect(() => {
    if (!vsAI || turn !== 2 || result) return;
    const id = setTimeout(() => {
      setBoard((b) => drop(b, aiMove(b), 2) ?? b);
      setTurn(1);
    }, 380);
    return () => clearTimeout(id);
  }, [vsAI, turn, result]);

  const play = (col: number) => {
    if (result) return;
    if (vsAI && turn === 2) return;
    const nb = drop(board, col, turn);
    if (!nb) return;
    setBoard(nb);
    setTurn(turn === 1 ? 2 : 1);
  };

  const label = result === 3 ? "Draw" : result === 1 ? "Red wins" : result === 2 ? (vsAI ? "Computer wins" : "Yellow wins") : turn === 1 ? "Red to play" : vsAI ? "Computer thinking…" : "Yellow to play";

  return (
    <div>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-1 pb-3">
        <span className="min-w-0 truncate text-sm text-muted-foreground">{label}</span>
        <div className="flex shrink-0 gap-2">
          <Button variant="secondary" size="sm" onClick={() => { setVsAI((v) => !v); reset(); }}>
            {vsAI ? "vs Computer" : "2 players"}
          </Button>
          <Button size="sm" onClick={reset}>New game</Button>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-1.5 rounded-2xl border border-border bg-card p-2 sm:gap-2">
        {board.map((v, i) => (
          <button
            key={i}
            onClick={() => play(i % COLS)}
            className="grid aspect-square place-items-center rounded-full bg-blue-800 transition-colors hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
            aria-label={`Column ${(i % COLS) + 1}`}
          >
            <span
              className={`block h-[78%] w-[78%] rounded-full border-2 border-black/20 shadow-inner ${v === 1 ? "bg-red-600 ring-2 ring-red-900/30" : v === 2 ? "bg-yellow-300 ring-2 ring-yellow-700/30" : "bg-slate-100"}`}
            />
          </button>
        ))}
      </div>
      <Hint>Tap a column to drop your disc. Line up four in any direction.</Hint>
    </div>
  );
}