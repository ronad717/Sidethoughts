import { useState } from "react";
import { HUD, Hint, Overlay, P, Stage, useBest, useGameCanvas } from "../kit";

const LANES = 4;
const HORIZON = 0.4;

export default function Highway() {
  const [best, submitBest] = useBest("highway");
  const [score, setScore] = useState(0);
  const [dead, setDead] = useState(false);
  const [round, setRound] = useState(0);

  const canvasRef = useGameCanvas(({ canvas, ctx, onFrame, on }) => {
    let lane = 1, laneT = 0;
    let cars: { lane: number; y: number; color: string }[] = [];
    const poles: { y: number; side: -1 | 1 }[] = [{ y: 0.05, side: -1 }, { y: 0.4, side: 1 }, { y: 0.75, side: -1 }];
    let speed = 0.55, dist = 0, over = false, spawnT = 0, dashY = 0;
    const colors = [P.pink, P.cyan, P.purple, P.green, P.gold];

    const shift = (d: number) => { if (!over) lane = Math.max(0, Math.min(LANES - 1, lane + d)); };
    on(window, "keydown", (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === "arrowleft" || k === "a") { e.preventDefault(); shift(-1); }
      if (k === "arrowright" || k === "d") { e.preventDefault(); shift(1); }
    });
    on(canvas, "pointerdown", (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      shift(e.clientX - r.left < r.width / 2 ? -1 : 1);
    });

    // t: 0 at the horizon, 1 at the bottom of the screen — everything converges toward
    // the horizon so the road, lane lines, poles and traffic all share one vanishing point.
    const tAt = (y: number, h: number) => Math.max(0, Math.min(1, (y - h * HORIZON) / (h * (1 - HORIZON))));
    const scaleAt = (t: number) => 0.22 + t * t * 0.85;
    const laneXAt = (laneIdx: number, t: number, w: number) => {
      const centerOffset = laneIdx - (LANES - 1) / 2;
      const topSpread = w * 0.05;
      const bottomSpread = w / LANES;
      return w / 2 + centerOffset * (topSpread + (bottomSpread - topSpread) * t);
    };

    onFrame((dt, w, h) => {
      const horizonY = h * HORIZON;
      const targetT = lane / Math.max(1, LANES - 1);
      laneT += (targetT - laneT) * Math.min(1, dt * 12);

      if (!over) {
        speed = 0.55 + Math.min(0.6, dist / 6000);
        dist += speed * dt * 300;
        setScore(Math.floor(dist / 10));
        dashY = (dashY + speed * h * dt * 1.4) % (h * 0.14);
        spawnT -= dt;
        if (spawnT <= 0) {
          spawnT = 0.6 + Math.random() * 0.55;
          cars.push({ lane: Math.floor(Math.random() * LANES), y: horizonY - 4, color: colors[Math.floor(Math.random() * colors.length)]! });
        }
        cars.forEach((c) => { c.y += speed * h * (0.3 + tAt(c.y, h) * 1.6) * dt; });
        cars = cars.filter((c) => c.y < h + 140);
        poles.forEach((p) => { p.y += speed * dt * 0.6; if (p.y > 1.1) p.y -= 1.25; });
      }

      // Sky + ground.
      const sky = ctx.createLinearGradient(0, 0, 0, horizonY);
      sky.addColorStop(0, "#1c2333"); sky.addColorStop(1, "#3a4356");
      ctx.fillStyle = sky; ctx.fillRect(0, 0, w, horizonY);
      const ground = ctx.createLinearGradient(0, horizonY, 0, h);
      ground.addColorStop(0, "#2b2f33"); ground.addColorStop(1, "#17191c");
      ctx.fillStyle = ground; ctx.fillRect(0, horizonY, w, h - horizonY);

      // Roadside poles for a sense of speed and depth.
      poles.forEach((p) => {
        const t = p.y; const s = scaleAt(t); const y = horizonY + t * (h - horizonY);
        const x = p.side === -1 ? laneXAt(-0.6, t, w) : laneXAt(LANES - 0.4, t, w);
        ctx.fillStyle = "#4b5566";
        ctx.fillRect(x - 2 * s, y - 40 * s, 4 * s, 40 * s);
        ctx.fillStyle = P.gold;
        ctx.beginPath(); ctx.arc(x, y - 40 * s, 4 * s, 0, Math.PI * 2); ctx.fill();
      });

      // Road as a converging trapezoid to the horizon.
      ctx.fillStyle = "#26292d";
      ctx.beginPath();
      ctx.moveTo(laneXAt(-0.05, 0, w), horizonY);
      ctx.lineTo(laneXAt(LANES + 0.05, 0, w), horizonY);
      ctx.lineTo(laneXAt(LANES + 0.05, 1, w), h);
      ctx.lineTo(laneXAt(-0.05, 1, w), h);
      ctx.closePath(); ctx.fill();

      // Converging lane dividers with moving dashes.
      ctx.strokeStyle = "rgba(255,255,255,.5)";
      for (let i = 1; i < LANES; i++) {
        const laneEdge = i - 0.5;
        for (let seg = 0; seg < 8; seg++) {
          const t0 = Math.max(0, Math.min(1, (seg + (dashY / (h * 0.14))) / 8));
          const t1 = Math.max(0, Math.min(1, (seg + 0.5 + (dashY / (h * 0.14))) / 8));
          if (t1 <= t0) continue;
          const y0 = horizonY + t0 * (h - horizonY);
          const y1 = horizonY + t1 * (h - horizonY);
          const x0 = w / 2 + (laneEdge - (LANES - 1) / 2) * (w * 0.05 + (w / LANES - w * 0.05) * t0);
          const x1 = w / 2 + (laneEdge - (LANES - 1) / 2) * (w * 0.05 + (w / LANES - w * 0.05) * t1);
          ctx.lineWidth = Math.max(1, 3 * scaleAt(t1));
          ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
        }
      }

      const py = h * 0.82;
      cars.forEach((c) => {
        const t = tAt(c.y, h); const s = scaleAt(t);
        const x = laneXAt(c.lane, t, w);
        const cw = (w / LANES) * 0.55 * s, ch = cw * 1.7;
        ctx.fillStyle = c.color;
        ctx.beginPath();
        ctx.roundRect(x - cw / 2, c.y - ch, cw, ch, 4 * s);
        ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,.35)";
        ctx.fillRect(x - cw * 0.32, c.y - ch * 0.82, cw * 0.64, ch * 0.28);

        const playerX = laneXAt(lane, tAt(py, h), w);
        const pw = (w / LANES) * 0.55 * scaleAt(tAt(py, h));
        if (!over && c.y > py - ch * 0.6 && c.y < py + 20 && Math.abs(x - playerX) < (cw + pw) * 0.42) {
          over = true; setDead(true); submitBest(Math.floor(dist / 10));
        }
      });

      // Player car, always at the same near-camera position.
      const pt = tAt(py, h); const ps = scaleAt(pt);
      const playerX = laneXAt(lane, pt, w);
      const pw = (w / LANES) * 0.55 * ps, ph = pw * 1.7;
      ctx.fillStyle = P.gold;
      ctx.beginPath();
      ctx.roundRect(playerX - pw / 2, py - ph, pw, ph, 4 * ps);
      ctx.fill();
      ctx.fillStyle = "rgba(20,20,24,.55)";
      ctx.fillRect(playerX - pw * 0.32, py - ph * 0.8, pw * 0.64, ph * 0.3);
    });
  }, [round]);

  return (
    <div>
      <HUD score={score} best={best} onRestart={() => { setDead(false); setScore(0); setRound((r) => r + 1); }} />
      <Stage canvasRef={canvasRef}>
        {dead && <Overlay title="Crash" sub={`Score ${score}`} action="Drive again" onAction={() => { setDead(false); setScore(0); setRound((r) => r + 1); }} />}
      </Stage>
      <Hint>← → or A / D to switch lanes. On mobile, tap the left or right half.</Hint>
    </div>
  );
}