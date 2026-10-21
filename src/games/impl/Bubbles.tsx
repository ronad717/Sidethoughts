import { useState } from "react";
import { HUD, Hint, P, Stage, useGameCanvas } from "../kit";

interface B { x: number; y: number; r: number; v: number; hue: number; pop: number }

export default function Bubbles() {
  const [popped, setPopped] = useState(0);

  const canvasRef = useGameCanvas(({ canvas, ctx, size, onFrame, on }) => {
    let bubbles: B[] = [];
    let spawn = 0;
    let elapsed = 0;

    const add = () => {
      const { w, h } = size();
      // Everything speeds up gently over time — missing them costs nothing.
      const pace = 1 + Math.min(2.2, elapsed / 45);
      bubbles.push({
        x: Math.random() * w,
        y: h + 40,
        r: 16 + Math.random() * 34,
        v: (18 + Math.random() * 32) * pace,
        hue: 170 + Math.random() * 110,
        pop: 0,
      });
    };

    const hit = (px: number, py: number) => {
      for (const b of bubbles) {
        if (b.pop) continue;
        if (Math.hypot(px - b.x, py - b.y) <= b.r) {
          b.pop = 1;
          setPopped((n) => n + 1);
          return;
        }
      }
    };

    on(canvas, "pointerdown", (e: PointerEvent) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      hit(e.clientX - rect.left, e.clientY - rect.top);
    });

    onFrame((dt, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "#0d1016");
      g.addColorStop(1, "#101a1e");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      spawn -= dt;
      elapsed += dt;
      if (spawn <= 0) {
        add();
        const rate = Math.max(0.16, (0.45 + Math.random() * 0.5) / (1 + Math.min(1.8, elapsed / 60)));
        spawn = rate;
      }

      for (const b of bubbles) {
        if (b.pop) { b.pop += dt * 5; b.r += dt * 60; continue; }
        b.y -= b.v * dt;
        b.x += Math.sin((b.y + b.hue) / 60) * 12 * dt;
      }
      bubbles = bubbles.filter((b) => b.y + b.r > -20 && b.pop < 2);

      for (const b of bubbles) {
        const alpha = b.pop ? Math.max(0, 1 - b.pop / 2) * 0.5 : 0.5;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fillStyle = `hsla(${b.hue}, 65%, 62%, ${alpha * 0.35})`;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = `hsla(${b.hue}, 75%, 75%, ${alpha})`;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(b.x - b.r * 0.32, b.y - b.r * 0.32, Math.max(2, b.r * 0.16), 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255,255,255,${alpha * 0.5})`;
        ctx.fill();
      }

      ctx.fillStyle = P.dim;
      ctx.font = "13px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("tap the bubbles — missing them is fine", w / 2, h - 16);
    });
  }, []);

  return (
    <div>
      <HUD label="Popped" score={popped} onRestart={() => setPopped(0)} />
      <Stage canvasRef={canvasRef} />
      <Hint>There's no score to chase and nothing to lose. Pop as long as it feels good.</Hint>
    </div>
  );
}