import { useEffect, useState } from "react";
import { HUD, Hint, Overlay, P, Stage, useBest, useGameCanvas } from "../kit";

const N = 17;

export default function Snake() {
  const [best, submitBest] = useBest("snake");
  const [score, setScore] = useState(0);
  const [dead, setDead] = useState(false);
  const [round, setRound] = useState(0);

  useEffect(() => { setScore(0); setDead(false); }, [round]);

  const canvasRef = useGameCanvas(({ canvas, ctx, onFrame, on }) => {
    let snake = [{ x: 8, y: 8 }, { x: 7, y: 8 }, { x: 6, y: 8 }];
    let dir = { x: 1, y: 0 };
    let next = { x: 1, y: 0 };
    let food = { x: 12, y: 8 };
    let acc = 0, step = 0.105, over = false, s = 0;

    const place = () => {
      let p;
      do { p = { x: Math.floor(Math.random() * N), y: Math.floor(Math.random() * N) }; }
      while (snake.some((c) => c.x === p!.x && c.y === p!.y));
      food = p;
    };

    const turn = (x: number, y: number) => {
      if (dir.x === -x && dir.y === -y) return;
      next = { x, y };
    };

    on(window, "snake-turn", (e: CustomEvent<{ x: number; y: number }>) => { turn(e.detail.x, e.detail.y); });

    on(window, "keydown", (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === "arrowup" || k === "w") { e.preventDefault(); turn(0, -1); }
      if (k === "arrowdown" || k === "s") { e.preventDefault(); turn(0, 1); }
      if (k === "arrowleft" || k === "a") { e.preventDefault(); turn(-1, 0); }
      if (k === "arrowright" || k === "d") { e.preventDefault(); turn(1, 0); }
    });

    let sx = 0, sy = 0;
    on(canvas, "pointerdown", (e: PointerEvent) => { sx = e.clientX; sy = e.clientY; });
    on(canvas, "pointerup", (e: PointerEvent) => {
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (Math.abs(dx) < 16 && Math.abs(dy) < 16) return;
      if (Math.abs(dx) > Math.abs(dy)) turn(dx > 0 ? 1 : -1, 0); else turn(0, dy > 0 ? 1 : -1);
    });

    onFrame((dt, w, h) => {
      const size = Math.min(w, h);
      const cell = size / N;
      const ox = (w - size) / 2, oy = (h - size) / 2;

      if (!over) {
        acc += dt;
        if (acc >= step) {
          acc = 0;
          dir = next;
          const head = { x: snake[0]!.x + dir.x, y: snake[0]!.y + dir.y };
          if (head.x < 0 || head.y < 0 || head.x >= N || head.y >= N || snake.some((c) => c.x === head.x && c.y === head.y)) {
            over = true; setDead(true); submitBest(s);
          } else {
            snake.unshift(head);
            if (head.x === food.x && head.y === food.y) {
              s += 1; setScore(s); step = Math.max(0.052, step - 0.003); place();
            } else snake.pop();
          }
        }
      }

      ctx.fillStyle = P.bg; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = P.bgAlt; ctx.fillRect(ox, oy, size, size);
      ctx.strokeStyle = P.line; ctx.lineWidth = 1;
      ctx.strokeRect(ox + 0.5, oy + 0.5, size - 1, size - 1);

      ctx.fillStyle = P.pink;
      ctx.beginPath();
      ctx.arc(ox + (food.x + 0.5) * cell, oy + (food.y + 0.5) * cell, cell * 0.32, 0, Math.PI * 2);
      ctx.fill();

      snake.forEach((c, i) => {
        ctx.fillStyle = i === 0 ? P.gold : P.green;
        const pad = cell * 0.1;
        ctx.fillRect(ox + c.x * cell + pad, oy + c.y * cell + pad, cell - pad * 2, cell - pad * 2);
      });
    });
  }, [round]);

  return (
    <div>
      <HUD score={score} best={best} onRestart={() => setRound((r) => r + 1)} />
      <Stage canvasRef={canvasRef} ratio="aspect-square">
        {dead && <Overlay title="Game over" sub={`You ate ${score}`} action="Play again" onAction={() => setRound((r) => r + 1)} />}
      </Stage>
      <div className="mx-auto mt-3 grid w-44 grid-cols-3 gap-2 sm:hidden" aria-label="Snake direction controls">
        <span />
        <button type="button" className="rounded-xl border border-border bg-secondary px-4 py-3 text-lg font-semibold active:scale-95" onClick={() => window.dispatchEvent(new CustomEvent("snake-turn", { detail: { x: 0, y: -1 } }))} aria-label="Move up">↑</button>
        <span />
        <button type="button" className="rounded-xl border border-border bg-secondary px-4 py-3 text-lg font-semibold active:scale-95" onClick={() => window.dispatchEvent(new CustomEvent("snake-turn", { detail: { x: -1, y: 0 } }))} aria-label="Move left">←</button>
        <button type="button" className="rounded-xl border border-border bg-secondary px-4 py-3 text-lg font-semibold active:scale-95" onClick={() => window.dispatchEvent(new CustomEvent("snake-turn", { detail: { x: 0, y: 1 } }))} aria-label="Move down">↓</button>
        <button type="button" className="rounded-xl border border-border bg-secondary px-4 py-3 text-lg font-semibold active:scale-95" onClick={() => window.dispatchEvent(new CustomEvent("snake-turn", { detail: { x: 1, y: 0 } }))} aria-label="Move right">→</button>
      </div>
      <Hint>Arrow keys / WASD, swipe on the board, or use the direction buttons.</Hint>
    </div>
  );
}