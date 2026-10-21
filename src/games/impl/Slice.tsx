import { useState } from "react";
import { HUD, Hint, Overlay, P, Stage, useBest, useGameCanvas } from "../kit";

interface Obj { x: number; y: number; vx: number; vy: number; r: number; bomb: boolean; color: string; sliced: boolean; }

export default function Slice() {
  const [best, submitBest] = useBest("slice");
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(3);
  const [dead, setDead] = useState(false);
  const [round, setRound] = useState(0);

  const canvasRef = useGameCanvas(({ canvas, ctx, onFrame, on }) => {
    let objs: Obj[] = [];
    let trail: { x: number; y: number; t: number }[] = [];
    let spawnT = 0, s = 0, l = 3, over = false, down = false;
    const colors = [P.pink, P.green, P.gold, P.cyan, P.purple];

    const pos = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    on(canvas, "pointerdown", (e: PointerEvent) => { e.preventDefault(); down = true; const p = pos(e); trail.push({ ...p, t: 0 }); });
    on(window, "pointerup", () => { down = false; });
    on(canvas, "pointermove", (e: PointerEvent) => {
      if (!down || over) return;
      const p = pos(e);
      trail.push({ ...p, t: 0 });
      objs.forEach((o) => {
        if (o.sliced) return;
        if (Math.hypot(o.x - p.x, o.y - p.y) < o.r + 6) {
          o.sliced = true;
          if (o.bomb) { over = true; setDead(true); submitBest(s); }
          else { s += 1; setScore(s); }
        }
      });
    });

    onFrame((dt, w, h) => {
      if (!over) {
        spawnT -= dt;
        if (spawnT <= 0) {
          spawnT = 0.7 + Math.random() * 0.6;
          const bomb = Math.random() < 0.16;
          objs.push({
            x: w * (0.15 + Math.random() * 0.7),
            y: h + 30,
            vx: (Math.random() - 0.5) * w * 0.25,
            vy: -h * (0.85 + Math.random() * 0.2),
            r: Math.max(16, w * 0.055),
            bomb,
            color: bomb ? P.red : colors[Math.floor(Math.random() * colors.length)]!,
            sliced: false,
          });
        }
        objs.forEach((o) => { o.vy += h * 0.95 * dt; o.x += o.vx * dt; o.y += o.vy * dt; });
        objs = objs.filter((o) => {
          if (o.y - o.r > h + 40) {
            if (!o.sliced && !o.bomb) {
              l -= 1; setLives(l);
              if (l <= 0) { over = true; setDead(true); submitBest(s); }
            }
            return false;
          }
          return !o.sliced || o.y < h + 40;
        });
      }

      ctx.fillStyle = P.bg; ctx.fillRect(0, 0, w, h);
      objs.forEach((o) => {
        ctx.globalAlpha = o.sliced ? 0.3 : 1;
        ctx.fillStyle = o.color;
        ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2); ctx.fill();
        if (o.bomb) {
          ctx.fillStyle = P.bg;
          ctx.font = `${Math.round(o.r)}px system-ui`;
          ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.fillText("!", o.x, o.y);
        }
        ctx.globalAlpha = 1;
      });
      trail.forEach((p) => { p.t += dt; });
      trail = trail.filter((p) => p.t < 0.25);
      ctx.strokeStyle = P.ink; ctx.lineWidth = 3; ctx.lineCap = "round";
      ctx.beginPath();
      trail.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.stroke();
    });
  }, [round]);

  const restart = () => { setScore(0); setLives(3); setDead(false); setRound((r) => r + 1); };

  return (
    <div>
      <HUD score={score} best={best} onRestart={restart} extra={<span className="rounded-full bg-secondary px-3 py-1 text-secondary-foreground">Lives <b className="text-foreground">{lives}</b></span>} />
      <Stage canvasRef={canvasRef}>
        {dead && <Overlay title="Game over" sub={`You sliced ${score}`} action="Play again" onAction={restart} />}
      </Stage>
      <Hint>Drag across the fruit to slice. Red ones with an ! are bombs.</Hint>
    </div>
  );
}