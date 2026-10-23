import { useState } from "react";
import { HUD, Hint, Overlay, P, Stage, useBest, useGameCanvas } from "../kit";

export default function Dash() {
  const [best, submitBest] = useBest("dash");
  const [score, setScore] = useState(0);
  const [dead, setDead] = useState(false);
  const [round, setRound] = useState(0);

  const restart = () => {
    setScore(0);
    setDead(false);
    setRound((r) => r + 1);
  };

  const canvasRef = useGameCanvas(({ canvas, ctx, size, onFrame, on }) => {
    let py = 0, vy = 0, grounded = true, over = false, dist = 0, speed = 0.42, t = 0;
    let obs: { x: number; w: number; h: number }[] = [];
    const { h: h0 } = size();
    const groundY = () => size().h * 0.82;
    py = h0 * 0.82;

    const jump = () => {
      if (over || !grounded) return;
      vy = -size().h * 1.15;
      grounded = false;
    };
    on(canvas, "pointerdown", (e: PointerEvent) => { e.preventDefault(); jump(); });
    on(window, "keydown", (e: KeyboardEvent) => {
      if (e.code === "Space" || e.code === "ArrowUp") { e.preventDefault(); jump(); }
    });

    onFrame((dt, w, h) => {
      ctx.fillStyle = P.bg; ctx.fillRect(0, 0, w, h);
      if (!over) {
        t += dt;
        speed = 0.42 + Math.min(0.5, t * 0.012);
        dist += speed * dt * 60;
        setScore(Math.floor(dist));
        vy += 3.2 * h * dt;
        py += vy * dt;
        if (py >= groundY()) { py = groundY(); vy = 0; grounded = true; }
        const lastX = obs.length ? obs[obs.length - 1]!.x : 0;
        if (lastX < w - (w * 0.42 + Math.random() * w * 0.4)) {
          obs.push({ x: w + 20, w: w * (0.035 + Math.random() * 0.03), h: h * (0.06 + Math.random() * 0.07) });
        }
        obs.forEach((o) => { o.x -= speed * w * dt; });
        obs = obs.filter((o) => o.x + o.w > -10);
      }

      // stars
      ctx.fillStyle = P.bgAlt;
      for (let i = 0; i < 20; i++) {
        const sx = ((i * 97 - dist * 0.4) % (w + 40) + w + 40) % (w + 40);
        ctx.fillRect(sx, (i * 53) % (h * 0.7), 2, 2);
      }

      const gy = groundY();
      ctx.fillStyle = P.line; ctx.fillRect(0, gy + 18, w, h - gy);

      const pw = Math.max(14, w * 0.045);
      ctx.fillStyle = P.gold;
      ctx.fillRect(w * 0.16, py - pw + 18, pw, pw);

      ctx.fillStyle = P.pink;
      obs.forEach((o) => {
        ctx.fillRect(o.x, gy + 18 - o.h, o.w, o.h);
        if (!over) {
          const px1 = w * 0.16, px2 = px1 + pw;
          const pyTop = py - pw + 18;
          if (px2 > o.x && px1 < o.x + o.w && pyTop + pw > gy + 18 - o.h) {
            over = true; setDead(true); submitBest(Math.floor(dist));
          }
        }
      });
    });
  }, [round]);

  return (
    <div>
      <HUD score={score} best={best} label="Distance" onRestart={restart} />
      <Stage canvasRef={canvasRef}>
        {dead && <Overlay title="Wiped out" sub={`Distance ${score}`} action="Run again" onAction={restart} />}
      </Stage>
      <Hint>Tap or press Space to jump. It gets faster the longer you last.</Hint>
    </div>
  );
}