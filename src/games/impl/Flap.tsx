import { useRef, useState } from "react";
import { HUD, Hint, Overlay, P, Stage, useBest, useGameCanvas } from "../kit";

export default function Flap() {
  const [best, submitBest] = useBest("flap");
  const [score, setScore] = useState(0);
  const [dead, setDead] = useState(false);
  const [round, setRound] = useState(0);
  const flapRef = useRef<() => void>(() => {});

  const canvasRef = useGameCanvas(({ canvas, ctx, size, onFrame, on }) => {
    let y = 0, vy = 0, started = false, over = false, s = 0, t = 0;
    let pipes: { x: number; gapY: number; passed: boolean }[] = [];
    const GAP = 0.28, W = 0.16, SPEED = 0.42, GRAV = 2.2, JUMP = -0.62;

    const reset = () => {
      const { h } = size();
      y = h * 0.4; vy = 0; s = 0; t = 0; pipes = []; over = false; started = false;
      setScore(0); setDead(false);
    };
    reset();

    const flap = () => {
      if (over) return;
      started = true;
      const { h } = size();
      vy = JUMP * h;
    };
    flapRef.current = flap;

    on(canvas, "pointerdown", (e: PointerEvent) => { e.preventDefault(); flap(); });
    on(window, "keydown", (e: KeyboardEvent) => {
      if (e.code === "Space" || e.code === "ArrowUp") { e.preventDefault(); flap(); }
    });

    onFrame((dt, w, h) => {
      ctx.fillStyle = P.bg; ctx.fillRect(0, 0, w, h);
      // parallax hills
      ctx.fillStyle = P.bgAlt;
      for (let i = 0; i < 6; i++) {
        const hx = ((i * 140 - (t * 30) % 140) + 840) % 840 - 60;
        ctx.beginPath(); ctx.arc(hx, h, 90, Math.PI, 0); ctx.fill();
      }

      if (started && !over) {
        t += dt;
        vy += GRAV * h * dt;
        y += vy * dt;
        const spacing = w * 0.62;
        const lastX = pipes.length ? pipes[pipes.length - 1]!.x : w * 0.9;
        if (lastX < w - spacing) pipes.push({ x: w + 40, gapY: h * (0.22 + Math.random() * 0.5), passed: false });
        if (!pipes.length) pipes.push({ x: w * 1.1, gapY: h * 0.45, passed: false });
        pipes.forEach((p) => { p.x -= SPEED * w * dt; });
        pipes = pipes.filter((p) => p.x > -w * W - 10);
      }

      const bx = w * 0.28, br = Math.max(9, w * 0.028);
      // pipes
      const pw = w * W;
      pipes.forEach((p) => {
        const gh = h * GAP;
        ctx.fillStyle = P.green;
        ctx.fillRect(p.x, 0, pw, p.gapY - gh / 2);
        ctx.fillRect(p.x, p.gapY + gh / 2, pw, h);
        ctx.fillStyle = "rgba(0,0,0,0.25)";
        ctx.fillRect(p.x + pw - 6, 0, 6, p.gapY - gh / 2);
        ctx.fillRect(p.x + pw - 6, p.gapY + gh / 2, 6, h);
        if (!over && started) {
          if (!p.passed && p.x + pw < bx - br) { p.passed = true; s += 1; setScore(s); }
          const hitX = bx + br > p.x && bx - br < p.x + pw;
          const hitY = y - br < p.gapY - gh / 2 || y + br > p.gapY + gh / 2;
          if (hitX && hitY) { over = true; setDead(true); submitBest(s); }
        }
      });

      // ground
      ctx.fillStyle = P.line; ctx.fillRect(0, h - 8, w, 8);
      if (y + br > h - 8) { y = h - 8 - br; if (started && !over) { over = true; setDead(true); submitBest(s); } }
      if (y - br < 0) { y = br; vy = 0; }

      // bird
      ctx.save();
      ctx.translate(bx, y);
      ctx.rotate(Math.max(-0.5, Math.min(1.1, vy / (h * 1.4))));
      ctx.fillStyle = P.gold;
      ctx.beginPath(); ctx.arc(0, 0, br, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = P.bg;
      ctx.beginPath(); ctx.arc(br * 0.35, -br * 0.28, br * 0.18, 0, Math.PI * 2); ctx.fill();
      ctx.restore();

      if (!started && !over) {
        ctx.fillStyle = P.dim;
        ctx.font = `${Math.round(w * 0.045)}px system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.fillText("tap to flap", w / 2, h * 0.75);
      }
    });
  }, [round]);

  return (
    <div>
      <HUD score={score} best={best} onRestart={() => setRound((r) => r + 1)} />
      <Stage canvasRef={canvasRef}>
        {dead && (
          <Overlay title="Crashed" sub={`You scored ${score}`} action="Play again" onAction={() => setRound((r) => r + 1)} />
        )}
      </Stage>
      <Hint>Tap the game, click, or press Space to flap.</Hint>
    </div>
  );
}