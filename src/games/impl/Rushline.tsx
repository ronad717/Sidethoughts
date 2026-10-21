import { useState } from "react";
import { HUD, Hint, Overlay, P, Stage, useBest, useGameCanvas } from "../kit";

const LANES = 3;

type Obstacle = { lane: number; y: number; kind: "barrier" | "arch" };
type Coin = { lane: number; y: number; taken: boolean };
type Dust = { x: number; y: number; vx: number; vy: number; life: number };

export default function Rushline() {
  const [best, submitBest] = useBest("rushline");
  const [score, setScore] = useState(0);
  const [dead, setDead] = useState(false);
  const [round, setRound] = useState(0);

  const ref = useGameCanvas(({ canvas, ctx, onFrame, on }) => {
    let lane = 1;
    let laneX = 0;
    let jump = 0;
    let slide = 0;
    let distance = 0;
    let speed = 0.42;
    let spawn = 1.1; // a little breathing room before the first obstacle
    let coinSpawn = 0.25;
    let obstacles: Obstacle[] = [];
    let coins: Coin[] = [];
    let dust: Dust[] = [];
    let bump = 0; // brief squash/stretch feedback on landing
    let over = false;

    const JUMP_DURATION = 0.62;
    const SLIDE_DURATION = 0.6;

    const moveLane = (delta: number) => {
      if (!over) lane = Math.max(0, Math.min(LANES - 1, lane + delta));
    };

    const jumpNow = () => {
      if (!over && jump <= 0 && slide <= 0) jump = JUMP_DURATION;
    };

    const slideNow = () => {
      if (!over && jump <= 0 && slide <= 0) slide = SLIDE_DURATION;
    };

    on(window, "keydown", (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (key === "arrowleft" || key === "a") { e.preventDefault(); moveLane(-1); }
      if (key === "arrowright" || key === "d") { e.preventDefault(); moveLane(1); }
      if (key === "arrowup" || key === "w" || key === " ") { e.preventDefault(); jumpNow(); }
      if (key === "arrowdown" || key === "s") { e.preventDefault(); slideNow(); }
    });

    let startX = 0;
    let startY = 0;
    on(canvas, "pointerdown", (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      startX = e.clientX - r.left;
      startY = e.clientY - r.top;
    });
    on(canvas, "pointerup", (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      const dx = e.clientX - r.left - startX;
      const dy = e.clientY - r.top - startY;
      // A generous swipe threshold — small accidental drags shouldn't eat a lane-change input,
      // since a missed jump/slide input right before an obstacle is what makes a runner feel broken.
      if (Math.abs(dx) > 28 && Math.abs(dx) > Math.abs(dy)) moveLane(dx > 0 ? 1 : -1);
      else if (dy < -24) jumpNow();
      else if (dy > 24) slideNow();
      else moveLane(e.clientX - r.left < r.width / 2 ? -1 : 1);
    });

    onFrame((dt, w, h) => {
      const laneW = w / LANES;
      const targetX = laneW * (lane + 0.5);
      if (!laneX) laneX = targetX;
      laneX += (targetX - laneX) * Math.min(1, dt * 12);

      if (!over) {
        speed = 0.42 + Math.min(0.55, distance / 10000);
        distance += speed * dt * 300;
        setScore(Math.floor(distance / 10));

        if (jump > 0) { jump -= dt; if (jump <= 0) bump = 0.14; }
        if (slide > 0) { slide -= dt; if (slide <= 0) bump = 0.1; }
        if (bump > 0) bump -= dt;

        // More reaction time: obstacles now start further up-screen and spawn a bit less
        // frantically, so jump/slide inputs land inside their (now full-duration) safe window
        // instead of arriving a beat too late.
        spawn -= dt;
        if (spawn <= 0) {
          spawn = Math.max(0.62, 1.05 - speed * 0.25);
          obstacles.push({
            lane: Math.floor(Math.random() * LANES),
            y: -140,
            kind: Math.random() > 0.5 ? "barrier" : "arch",
          });
        }

        coinSpawn -= dt;
        if (coinSpawn <= 0) {
          coinSpawn = 0.32 + Math.random() * 0.25;
          coins.push({ lane: Math.floor(Math.random() * LANES), y: -30, taken: false });
        }

        obstacles.forEach((o) => { o.y += speed * h * 1.05 * dt; });
        coins.forEach((c) => { c.y += speed * h * 1.05 * dt; });
        obstacles = obstacles.filter((o) => o.y < h + 140);
        coins = coins.filter((c) => c.y < h + 80 && !c.taken);
        dust.forEach((d) => { d.x += d.vx * dt; d.y += d.vy * dt; d.life -= dt * 2.2; });
        dust = dust.filter((d) => d.life > 0);

        const playerY = h * 0.78;
        obstacles.forEach((o) => {
          const hitY = o.y + 55 > playerY && o.y < playerY + 75;
          const sameLane = o.lane === lane;
          // A barrier is dodged by jumping it, an arch by ducking under it — safe for the
          // entire jump/slide, not just a shrinking tail end of it, so a well-timed input
          // reliably works instead of sometimes still killing you.
          const safeJump = o.kind === "barrier" && jump > 0;
          const safeSlide = o.kind === "arch" && slide > 0;
          if (hitY && sameLane && !safeJump && !safeSlide) {
            over = true;
            setDead(true);
            submitBest(Math.floor(distance / 10));
          }
        });

        coins.forEach((coin) => {
          if (coin.taken) return;
          if (coin.lane === lane && Math.abs(coin.y - playerY) < 70) {
            coin.taken = true;
            setScore((value) => value + 25);
          }
        });
      }

      // World — a clean, readable road rather than an abstract floating scene: a horizon,
      // simple skyline, and a road with real depth so obstacles read as "on the ground"
      // instead of hovering in space.
      const sky = ctx.createLinearGradient(0, 0, 0, h * 0.46);
      sky.addColorStop(0, "#cfe6df");
      sky.addColorStop(1, "#eef6f1");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h * 0.46);

      const groundOffset = (distance * 0.5) % 40;
      ctx.fillStyle = "#e9f1ec";
      ctx.fillRect(0, h * 0.46, w, h * 0.54);

      for (let i = 0; i < 9; i++) {
        const x = ((i * 92) - groundOffset * 2.3) % (w + 100) - 50;
        const bh = 46 + ((i * 37) % 80);
        ctx.fillStyle = i % 2 ? "#a9c4bd" : "#bcd3cd";
        ctx.fillRect(x, h * 0.46 - bh, 54, bh);
        ctx.fillStyle = "rgba(255,255,255,0.55)";
        for (let r = 0; r < 3; r++) ctx.fillRect(x + 9, h * 0.46 - bh + 10 + r * 20, 9, 6);
      }

      // Road with a soft shadow gradient down the middle so it reads as a surface, not a shape.
      ctx.fillStyle = "#4c625f";
      ctx.beginPath();
      ctx.moveTo(w * 0.16, h);
      ctx.lineTo(w * 0.4, h * 0.42);
      ctx.lineTo(w * 0.6, h * 0.42);
      ctx.lineTo(w * 0.84, h);
      ctx.closePath();
      ctx.fill();
      const roadShade = ctx.createLinearGradient(0, h * 0.42, 0, h);
      roadShade.addColorStop(0, "rgba(0,0,0,0.12)");
      roadShade.addColorStop(0.5, "rgba(0,0,0,0)");
      roadShade.addColorStop(1, "rgba(0,0,0,0.18)");
      ctx.fillStyle = roadShade;
      ctx.fill();

      ctx.strokeStyle = "rgba(255,255,255,.5)";
      ctx.lineWidth = 3;
      ctx.setLineDash([26, 24]);
      const roadOffset = (distance * 0.8) % 50;
      for (let i = 1; i < LANES; i++) {
        const xTop = w * (0.4 + i * 0.1);
        const xBottom = w * (0.16 + i * 0.17);
        ctx.beginPath();
        ctx.moveTo(xTop, h * 0.42);
        ctx.lineTo(xBottom, h);
        ctx.stroke();
      }
      ctx.setLineDash([]);
      void roadOffset;

      const scaleAt = (y: number) => 0.32 + Math.max(0, Math.min(1, y / h)) * 0.9;

      // A soft ground shadow under every obstacle/coin — the single biggest fix for the
      // "things are flying" look, since without one, anything scaled by perspective alone
      // reads as floating rather than sitting on the road.
      const groundShadow = (x: number, y: number, s: number, w2: number) => {
        ctx.fillStyle = "rgba(20,30,28,0.22)";
        ctx.beginPath();
        ctx.ellipse(x, y + 44 * s, w2 * s, 7 * s, 0, 0, Math.PI * 2);
        ctx.fill();
      };

      obstacles.forEach((o) => {
        const s = scaleAt(o.y);
        const x = laneW * (o.lane + 0.5);
        groundShadow(x, o.y, s, 28);
        if (o.kind === "barrier") {
          ctx.fillStyle = "#d9852f";
          ctx.beginPath();
          ctx.moveTo(x, o.y - 30 * s);
          ctx.lineTo(x + 26 * s, o.y + 10 * s);
          ctx.lineTo(x - 26 * s, o.y + 10 * s);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = "#fbe3b0";
          ctx.fillRect(x - 16 * s, o.y - 4 * s, 32 * s, 5 * s);
        } else {
          ctx.strokeStyle = "#4f6663";
          ctx.lineWidth = Math.max(5, 11 * s);
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(x - 32 * s, o.y + 46 * s);
          ctx.lineTo(x - 32 * s, o.y - 4 * s);
          ctx.lineTo(x + 32 * s, o.y - 4 * s);
          ctx.lineTo(x + 32 * s, o.y + 46 * s);
          ctx.stroke();
          ctx.fillStyle = "rgba(255,220,120,0.9)";
          for (let i = -2; i <= 2; i++) {
            ctx.beginPath();
            ctx.arc(x + i * 11 * s, o.y - 4 * s, 2.4 * s, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      });

      coins.forEach((coin) => {
        if (coin.taken) return;
        const x = laneW * (coin.lane + 0.5);
        const s = scaleAt(coin.y);
        groundShadow(x, coin.y, s, 12);
        ctx.fillStyle = P.gold;
        ctx.beginPath();
        ctx.arc(x, coin.y, 10 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#fff1a8";
        ctx.font = `${Math.max(8, 13 * s)}px system-ui`;
        ctx.textAlign = "center";
        ctx.fillText("R", x, coin.y + 4 * s);
      });

      dust.forEach((d) => {
        ctx.globalAlpha = Math.max(0, d.life);
        ctx.fillStyle = "#c9d8d3";
        ctx.beginPath(); ctx.arc(d.x, d.y, 3, 0, Math.PI * 2); ctx.fill();
      });
      ctx.globalAlpha = 1;

      // Player, with a real shadow anchoring it to the road and a squash/stretch pop on
      // landing so jumps and slides give clear, readable feedback instead of feeling inert.
      const jumpT = jump > 0 ? jump / JUMP_DURATION : 0;
      const py = h * 0.78 - (jumpT > 0 ? Math.sin(jumpT * Math.PI) * h * 0.2 : 0);
      const squash = bump > 0 ? 1 - (bump / 0.14) * 0.16 : 1;
      const playerH = (slide > 0 ? 40 : 74) * squash;
      const playerW = 44 / squash;

      ctx.fillStyle = "rgba(20,30,28,0.25)";
      ctx.beginPath();
      ctx.ellipse(laneX, h * 0.78 + 40, 22, 7, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = P.purple;
      ctx.beginPath();
      ctx.roundRect(laneX - playerW / 2, py, playerW, playerH, 14);
      ctx.fill();
      ctx.fillStyle = "#f0d0b8";
      ctx.beginPath();
      ctx.arc(laneX, py - 8, 15, 0, Math.PI * 2);
      ctx.fill();

      if (jump > 0 && Math.random() < 0.4) dust.push({ x: laneX, y: h * 0.78 + 38, vx: (Math.random() - 0.5) * 30, vy: -10, life: 1 });
    });
  }, [round]);

  return (
    <div>
      <HUD
        score={score}
        best={best}
        onRestart={() => { setDead(false); setScore(0); setRound((value) => value + 1); }}
      />
      <Stage canvasRef={ref}>
        {dead && (
          <Overlay
            title="Run over"
            sub={`Score ${score}`}
            action="Run again"
            onAction={() => { setDead(false); setScore(0); setRound((value) => value + 1); }}
          />
        )}
      </Stage>
      <Hint>Switch lanes, jump barriers (↑ / W), duck under arches (↓ / S), and collect the R coins. Swipe on mobile or use A/D + W/S.</Hint>
    </div>
  );
}
