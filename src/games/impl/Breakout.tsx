import { useState } from "react";
import { HUD, Hint, Overlay, P, Stage, useBest, useGameCanvas } from "../kit";

export default function Breakout() {
  const [best, submitBest] = useBest("breakout");
  const [score, setScore] = useState(0);
  const [status, setStatus] = useState<"play" | "lost" | "won">("play");
  const [round, setRound] = useState(0);

  const canvasRef = useGameCanvas(({ canvas, ctx, size, onFrame, on }) => {
    const { w: w0, h: h0 } = size();
    let px = w0 / 2;
    let bx = w0 / 2, by = h0 * 0.6, bvx = w0 * 0.35, bvy = -h0 * 0.5;
    let s = 0, done = false, keyDir = 0;
    const rows = 5, cols = 8;
    const bricks: boolean[] = Array(rows * cols).fill(true);

    on(canvas, "pointermove", (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      px = e.clientX - r.left;
    });
    on(canvas, "pointerdown", (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      px = e.clientX - r.left;
    });
    on(window, "keydown", (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") keyDir = -1;
      if (e.key === "ArrowRight") keyDir = 1;
    });
    on(window, "keyup", () => { keyDir = 0; });

    onFrame((dt, w, h) => {
      const pw = w * 0.22, ph = 10;
      px += keyDir * w * 0.9 * dt;
      px = Math.max(pw / 2, Math.min(w - pw / 2, px));
      const py = h - 26;
      const br = Math.max(5, w * 0.016);
      const bw = w / cols, bh = h * 0.045, top = h * 0.08;

      if (!done) {
        bx += bvx * dt; by += bvy * dt;
        if (bx < br) { bx = br; bvx = Math.abs(bvx); }
        if (bx > w - br) { bx = w - br; bvx = -Math.abs(bvx); }
        if (by < br) { by = br; bvy = Math.abs(bvy); }
        if (by + br >= py && by - br < py + ph && bx > px - pw / 2 && bx < px + pw / 2 && bvy > 0) {
          bvy = -Math.abs(bvy);
          bvx += ((bx - px) / (pw / 2)) * w * 0.22;
          bvx = Math.max(-w * 0.7, Math.min(w * 0.7, bvx));
        }
        if (by - br > h) { done = true; setStatus("lost"); submitBest(s); }
        for (let i = 0; i < bricks.length; i++) {
          if (!bricks[i]) continue;
          const r = Math.floor(i / cols), c = i % cols;
          const x = c * bw, y = top + r * bh;
          if (bx + br > x + 2 && bx - br < x + bw - 2 && by + br > y && by - br < y + bh - 3) {
            bricks[i] = false; bvy = -bvy; s += 10; setScore(s);
            if (bricks.every((b) => !b)) { done = true; setStatus("won"); submitBest(s); }
            break;
          }
        }
      }

      ctx.fillStyle = P.bg; ctx.fillRect(0, 0, w, h);
      // Classic arcade row-gradient instead of a random-feeling palette — top row hottest,
      // bottom row coolest, so clearing the field visually reads top-to-bottom.
      const colors = ["#ef4444", "#fb923c", P.gold, P.green, "#38bdf8"];
      bricks.forEach((alive, i) => {
        if (!alive) return;
        const r = Math.floor(i / cols), c = i % cols;
        ctx.fillStyle = colors[r % colors.length]!;
        ctx.fillRect(c * bw + 2, top + r * bh, bw - 4, bh - 4);
      });
      ctx.fillStyle = P.ink;
      ctx.fillRect(px - pw / 2, py, pw, ph);
      ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill();
    });
  }, [round]);

  return (
    <div>
      <HUD score={score} best={best} onRestart={() => { setStatus("play"); setScore(0); setRound((r) => r + 1); }} />
      <Stage canvasRef={canvasRef}>
        {status !== "play" && (
          <Overlay
            title={status === "won" ? "Cleared!" : "Ball lost"}
            sub={`Score ${score}`}
            action="Play again"
            onAction={() => { setStatus("play"); setScore(0); setRound((r) => r + 1); }}
          />
        )}
      </Stage>
      <Hint>Drag or move the mouse to steer the paddle. ← → also work.</Hint>
    </div>
  );
}