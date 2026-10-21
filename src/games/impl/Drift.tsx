import { useState } from "react";
import { HUD, Hint, Overlay, P, Stage, useBest, useGameCanvas } from "../kit";

export default function Drift() {
  const [best, submitBest] = useBest("drift");
  const [score, setScore] = useState(0);
  const [dead, setDead] = useState(false);
  const [round, setRound] = useState(0);

  const canvasRef = useGameCanvas(({ canvas, ctx, size, onFrame, on }) => {
    // Road defined as a list of centre offsets scrolling down the screen.
    const seg: number[] = [];
    let carX = 0.5, dir = 1, holding = false, over = false, dist = 0, t = 0;
    let width = 0.42;
    const { h: h0 } = size();
    const SEG_H = 12;
    for (let i = 0; i < Math.ceil(h0 / SEG_H) + 4; i++) seg.push(0.5);

    on(window, "keydown", (e: KeyboardEvent) => { if (e.code === "Space") { e.preventDefault(); holding = true; } });
    on(window, "keyup", (e: KeyboardEvent) => { if (e.code === "Space") holding = false; });
    on(canvas, "pointerdown", (e: PointerEvent) => { e.preventDefault(); holding = true; });
    on(window, "pointerup", () => { holding = false; });

    let phase = 0, target = 0.5;

    onFrame((dt, w, h) => {
      if (!over) {
        t += dt;
        const speed = 1 + Math.min(1.4, t / 30);
        dist += speed * dt * 40;
        setScore(Math.floor(dist));
        width = Math.max(0.24, 0.42 - t * 0.004);

        phase -= dt;
        if (phase <= 0) { phase = 0.6 + Math.random() * 1.2; target = 0.22 + Math.random() * 0.56; }
        const head = seg[0]! + (target - seg[0]!) * Math.min(1, dt * 1.6);
        const steps = Math.max(1, Math.round((speed * 240 * dt) / SEG_H));
        for (let i = 0; i < steps; i++) { seg.unshift(head); seg.pop(); }

        dir = holding ? -1 : 1;
        carX += dir * 0.55 * dt;
        carX = Math.max(0, Math.min(1, carX));

        const idx = Math.round((h * 0.78) / SEG_H);
        const c = seg[Math.min(idx, seg.length - 1)]!;
        if (Math.abs(carX - c) > width / 2) { over = true; setDead(true); submitBest(Math.floor(dist)); }
      }

      ctx.fillStyle = P.bg; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = P.bgAlt;
      for (let i = 0; i < seg.length; i++) {
        const c = seg[i]!;
        ctx.fillRect((c - width / 2) * w, i * SEG_H, width * w, SEG_H + 1);
      }
      ctx.fillStyle = P.line;
      for (let i = 0; i < seg.length; i += 3) {
        const c = seg[i]!;
        ctx.fillRect(c * w - 1.5, i * SEG_H, 3, SEG_H * 1.4);
      }
      ctx.fillStyle = P.gold;
      const cw = Math.max(12, w * 0.05);
      ctx.fillRect(carX * w - cw / 2, h * 0.78 - cw, cw, cw * 1.6);
    });
  }, [round]);

  const restart = () => { setDead(false); setScore(0); setRound((r) => r + 1); };

  return (
    <div>
      <HUD score={score} best={best} onRestart={restart} />
      <Stage canvasRef={canvasRef}>
        {dead && <Overlay title="Off the road" sub={`Score ${score}`} action="Try again" onAction={restart} />}
      </Stage>
      <Hint>Hold anywhere (or Space) to steer left, release to drift right.</Hint>
    </div>
  );
}