import { useCallback, useEffect, useState } from "react";
import { HUD, Hint, Overlay, useBest } from "../kit";

const N = 4;

function solvedBoard() { return [...Array(N * N - 1).keys()].map((i) => i + 1).concat(0); }
function shuffled() {
  const b = solvedBoard();
  let empty = N * N - 1;
  for (let i = 0; i < 300; i++) {
    const moves = neighbors(empty);
    const pick = moves[Math.floor(Math.random() * moves.length)]!;
    [b[empty], b[pick]] = [b[pick]!, b[empty]!];
    empty = pick;
  }
  return b;
}
function neighbors(i: number) {
  const r = Math.floor(i / N), c = i % N;
  const out: number[] = [];
  if (r > 0) out.push(i - N);
  if (r < N - 1) out.push(i + N);
  if (c > 0) out.push(i - 1);
  if (c < N - 1) out.push(i + 1);
  return out;
}

const TILE_COLORS = [
  "bg-primary/20 hover:bg-primary/35",
  "bg-[#22d3ee]/15 hover:bg-[#22d3ee]/30",
  "bg-[#c084fc]/15 hover:bg-[#c084fc]/30",
  "bg-[#22c55e]/15 hover:bg-[#22c55e]/30",
  "bg-[#ff5fa2]/15 hover:bg-[#ff5fa2]/30",
];

export default function Slide() {
  const [best, submitBest] = useBest("slide");
  const [board, setBoard] = useState<number[]>(shuffled);
  const [moves, setMoves] = useState(0);
  const solved = board.every((v, i) => v === solvedBoard()[i]);

  useEffect(() => { if (solved && moves > 0) submitBest(Math.max(1, 1000 - moves)); }, [solved, moves, submitBest]);

  const restart = useCallback(() => { setBoard(shuffled()); setMoves(0); }, []);

  const tap = useCallback((i: number) => {
    setBoard((b) => {
      if (b.every((v, idx) => v === solvedBoard()[idx])) return b;
      const empty = b.indexOf(0);
      if (!neighbors(empty).includes(i)) return b;
      const nb = [...b];
      [nb[empty], nb[i]] = [nb[i]!, nb[empty]!];
      setMoves((m) => m + 1);
      return nb;
    });
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const empty = board.indexOf(0);
      const r = Math.floor(empty / N), c = empty % N;
      let target = -1;
      if (e.key === "ArrowUp" && r < N - 1) target = empty + N;
      if (e.key === "ArrowDown" && r > 0) target = empty - N;
      if (e.key === "ArrowLeft" && c < N - 1) target = empty + 1;
      if (e.key === "ArrowRight" && c > 0) target = empty - 1;
      if (target >= 0) { e.preventDefault(); tap(target); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [board, tap]);

  return (
    <div>
      <HUD score={moves} label="Moves" onRestart={restart} best={best ? 1000 - best : undefined} />
      <div className="relative">
        <div className="grid aspect-square grid-cols-4 gap-2 rounded-2xl border border-border bg-card p-2">
          {board.map((v, i) => (
            <button
              key={i}
              onClick={() => tap(i)}
              disabled={v === 0 || solved}
              className={`grid place-items-center rounded-xl text-xl font-semibold text-foreground transition-colors sm:text-2xl ${
                v === 0 ? "bg-muted/20" : TILE_COLORS[(v - 1) % TILE_COLORS.length]
              }`}
            >
              {v || ""}
            </button>
          ))}
        </div>
        {solved && moves > 0 && <Overlay title="Solved!" sub={`${moves} moves`} action="Shuffle again" onAction={restart} />}
      </div>
      <Hint>Tap a tile next to the gap, or use the arrow keys.</Hint>
    </div>
  );
}