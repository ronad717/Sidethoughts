import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Hint } from "../kit";

type Mark = "X" | "O" | null;
const LINES = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];

function winner(b: Mark[]) {
  for (const [a, c, d] of LINES) if (b[a!] && b[a!] === b[c!] && b[a!] === b[d!]) return b[a!];
  return b.every(Boolean) ? "draw" : null;
}
function bestMove(b: Mark[]): number {
  const empty = b.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0);
  for (const m of empty) { const t = [...b]; t[m] = "O"; if (winner(t) === "O") return m; }
  for (const m of empty) { const t = [...b]; t[m] = "X"; if (winner(t) === "X") return m; }
  if (empty.includes(4)) return 4;
  const corners = empty.filter((i) => [0, 2, 6, 8].includes(i));
  const pick = corners.length ? corners : empty;
  return pick[Math.floor(Math.random() * pick.length)]!;
}

export default function TicTacToe() {
  const [vsAI, setVsAI] = useState(true);
  const [board, setBoard] = useState<Mark[]>(Array(9).fill(null));
  const [turn, setTurn] = useState<"X" | "O">("X");
  const [wins, setWins] = useState({ X: 0, O: 0 });
  const result = winner(board);

  const reset = useCallback(() => { setBoard(Array(9).fill(null)); setTurn("X"); }, []);

  useEffect(() => {
    if (!vsAI || turn !== "O" || result) return;
    const id = setTimeout(() => {
      setBoard((b) => {
        if (winner(b)) return b;
        const nb = [...b];
        nb[bestMove(b)] = "O";
        return nb;
      });
      setTurn("X");
    }, 350);
    return () => clearTimeout(id);
  }, [vsAI, turn, result]);

  useEffect(() => {
    if (result === "X" || result === "O") setWins((w) => ({ ...w, [result]: w[result] + 1 }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result]);

  const play = (i: number) => {
    if (board[i] || result) return;
    if (vsAI && turn === "O") return;
    const nb = [...board];
    nb[i] = turn;
    setBoard(nb);
    setTurn(turn === "X" ? "O" : "X");
  };

  return (
    <div>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-1 pb-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2 text-sm">
          <span className="rounded-full bg-secondary px-3 py-1 text-secondary-foreground">X <b className="text-foreground">{wins.X}</b></span>
          <span className="rounded-full bg-secondary px-3 py-1 text-secondary-foreground">O <b className="text-foreground">{wins.O}</b></span>
          <span className="text-muted-foreground">
            {result === "draw" ? "Draw" : result ? `${result} wins` : `${turn} to play`}
          </span>
        </div>
        <div className="flex shrink-0 gap-2">
          <Button variant="secondary" size="sm" onClick={() => { setVsAI((v) => !v); setWins({ X: 0, O: 0 }); reset(); }}>
            {vsAI ? "vs Computer" : "2 players"}
          </Button>
          <Button size="sm" onClick={reset}>New round</Button>
        </div>
      </div>
      <div className="mx-auto grid aspect-square w-full max-w-sm grid-cols-3 gap-2 rounded-2xl border border-border bg-card p-2">
        {board.map((m, i) => (
          <button
            key={i}
            onClick={() => play(i)}
            className="grid place-items-center rounded-xl bg-muted/30 text-4xl font-bold text-foreground transition-colors hover:bg-primary/20 sm:text-5xl"
            aria-label={`Square ${i + 1}`}
          >
            {m}
          </button>
        ))}
      </div>
      <Hint>Tap a square. Switch between “vs Computer” and “2 players” on one device.</Hint>
    </div>
  );
}