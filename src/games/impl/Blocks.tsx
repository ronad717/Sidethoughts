import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { HUD, Hint, Overlay, P, Stage, useBest, useGameCanvas } from "../kit";

const COLS = 10, ROWS = 18;
const SHAPES: number[][][] = [
  [[1, 1, 1, 1]],
  [[1, 1], [1, 1]],
  [[0, 1, 0], [1, 1, 1]],
  [[1, 0, 0], [1, 1, 1]],
  [[0, 0, 1], [1, 1, 1]],
  [[1, 1, 0], [0, 1, 1]],
  [[0, 1, 1], [1, 1, 0]],
];
const COLORS = [P.cyan, P.gold, P.purple, P.blue, P.pink, P.green, P.red];

export default function Blocks() {
  const [best, submitBest] = useBest("blocks");
  const [score, setScore] = useState(0);
  const [dead, setDead] = useState(false);
  const [round, setRound] = useState(0);
  const cmd = useRef<(a: string) => void>(() => {});

  const canvasRef = useGameCanvas(({ ctx, onFrame, on }) => {
    const grid: number[][] = Array.from({ length: ROWS }, () => Array<number>(COLS).fill(-1));
    let piece = spawn();
    let acc = 0, fall = 0.6, over = false, s = 0;

    function spawn() {
      const i = Math.floor(Math.random() * SHAPES.length);
      const shape = SHAPES[i]!;
      return { shape, color: i, x: Math.floor((COLS - shape[0]!.length) / 2), y: 0 };
    }
    function collides(shape: number[][], x: number, y: number) {
      for (let r = 0; r < shape.length; r++)
        for (let c = 0; c < shape[r]!.length; c++) {
          if (!shape[r]![c]) continue;
          const gx = x + c, gy = y + r;
          if (gx < 0 || gx >= COLS || gy >= ROWS) return true;
          if (gy >= 0 && grid[gy]![gx]! >= 0) return true;
        }
      return false;
    }
    function lock() {
      piece.shape.forEach((row, r) => row.forEach((v, c) => {
        if (v && piece.y + r >= 0) grid[piece.y + r]![piece.x + c] = piece.color;
      }));
      let cleared = 0;
      for (let r = ROWS - 1; r >= 0; r--) {
        if (grid[r]!.every((v) => v >= 0)) {
          grid.splice(r, 1);
          grid.unshift(Array<number>(COLS).fill(-1));
          cleared++; r++;
        }
      }
      if (cleared) { s += [0, 40, 100, 300, 1200][cleared] ?? 0; setScore(s); fall = Math.max(0.15, fall - 0.01 * cleared); }
      piece = spawn();
      if (collides(piece.shape, piece.x, piece.y)) { over = true; setDead(true); submitBest(s); }
    }
    function rotate() {
      const sh = piece.shape;
      const rot = sh[0]!.map((_, i) => sh.map((r) => r[i]!).reverse());
      if (!collides(rot, piece.x, piece.y)) piece.shape = rot;
    }
    function move(dx: number) { if (!collides(piece.shape, piece.x + dx, piece.y)) piece.x += dx; }
    function drop() { while (!collides(piece.shape, piece.x, piece.y + 1)) piece.y++; lock(); }

    const act = (a: string) => {
      if (over) return;
      if (a === "left") move(-1);
      if (a === "right") move(1);
      if (a === "rotate") rotate();
      if (a === "down") { if (!collides(piece.shape, piece.x, piece.y + 1)) piece.y++; else lock(); }
      if (a === "drop") drop();
    };
    cmd.current = act;

    on(window, "keydown", (e: KeyboardEvent) => {
      const map: Record<string, string> = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "rotate", ArrowDown: "down", Space: "drop" };
      const a = map[e.code];
      if (a) { e.preventDefault(); act(a); }
    });

    onFrame((dt, w, h) => {
      if (!over) {
        acc += dt;
        if (acc >= fall) { acc = 0; act("down"); }
      }
      const cell = Math.min(w / COLS, h / ROWS);
      const bw = cell * COLS, bh = cell * ROWS;
      const ox = (w - bw) / 2, oy = (h - bh) / 2;
      ctx.fillStyle = P.bg; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = P.bgAlt; ctx.fillRect(ox, oy, bw, bh);
      ctx.strokeStyle = P.line;
      for (let r = 0; r <= ROWS; r++) { ctx.beginPath(); ctx.moveTo(ox, oy + r * cell); ctx.lineTo(ox + bw, oy + r * cell); ctx.stroke(); }
      for (let c = 0; c <= COLS; c++) { ctx.beginPath(); ctx.moveTo(ox + c * cell, oy); ctx.lineTo(ox + c * cell, oy + bh); ctx.stroke(); }
      const draw = (r: number, c: number, color: number) => {
        ctx.fillStyle = COLORS[color] ?? P.ink;
        ctx.fillRect(ox + c * cell + 1, oy + r * cell + 1, cell - 2, cell - 2);
      };
      grid.forEach((row, r) => row.forEach((v, c) => { if (v >= 0) draw(r, c, v); }));
      piece.shape.forEach((row, r) => row.forEach((v, c) => { if (v && piece.y + r >= 0) draw(piece.y + r, piece.x + c, piece.color); }));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round]);

  const Btn = ({ a, children }: { a: string; children: React.ReactNode }) => (
    <Button variant="secondary" size="sm" className="flex-1" onClick={() => cmd.current(a)}>{children}</Button>
  );

  return (
    <div>
      <HUD score={score} best={best} onRestart={() => setRound((r) => r + 1)} />
      <Stage canvasRef={canvasRef} ratio="aspect-[10/16]">
        {dead && <Overlay title="Stacked out" sub={`Score ${score}`} action="Play again" onAction={() => setRound((r) => r + 1)} />}
      </Stage>
      <div className="mt-3 flex gap-2">
        <Btn a="left">←</Btn>
        <Btn a="rotate">⟳</Btn>
        <Btn a="right">→</Btn>
        <Btn a="down">↓</Btn>
        <Btn a="drop">Drop</Btn>
      </div>
      <Hint>← → move, ↑ rotate, ↓ soft drop, Space hard drop.</Hint>
    </div>
  );
}