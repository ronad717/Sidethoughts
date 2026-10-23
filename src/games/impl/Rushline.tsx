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
    let bonusScore = 0;
    let lastScore = -1;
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

    on(window, "rushline-control", (e: Event) => {
      const action = (e as CustomEvent<string>).detail;
      if (action === "left") moveLane(-1);
      if (action === "right") moveLane(1);
      if (action === "jump") jumpNow();
      if (action === "slide") slideNow();
    });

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
      // Snap lane changes to the target immediately; smoothing made touch controls feel delayed.\n      laneX += (targetX - laneX) * Math.min(1, dt * 28);

      if (!over) {
        speed = 0.42 + Math.min(0.55, distance / 10000);
        distance += speed * dt * 300;
        const nextScore = Math.floor(distance / 10) + bonusScore;
        if (nextScore !== lastScore) { lastScore = nextScore; setScore(nextScore); }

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
            submitBest(Math.floor(distance / 10) + bonusScore);
          }
        });

        coins.forEach((coin) => {
          if (coin.taken) return;
          if (coin.lane === lane && Math.abs(coin.y - playerY) < 70) {
            coin.taken = true;
            bonusScore += 25;
            for (let i = 0; i < 7; i++) dust.push({ x: laneW * (coin.lane + 0.5), y: coin.y, vx: (Math.random() - 0.5) * 100, vy: (Math.random() - 0.5) * 90, life: 1 });
            const nextScore = Math.floor(distance / 10) + bonusScore;
            lastScore = nextScore;
            setScore(nextScore);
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
      ctx.lineDashOffset = -roadOffset;
      for (let i = 1; i < LANES; i++) {
        // Keep the perspective road symmetrical around the screen centre.
        // The previous divider formula pushed both lines left, making the street look crooked.
        const laneFraction = i / LANES;
        const xTop = w * (0.4 + 0.2 * laneFraction);
        const xBottom = w * (0.16 + 0.68 * laneFraction);
        ctx.beginPath();
        ctx.moveTo(xTop, h * 0.42);
        ctx.lineTo(xBottom, h);
        ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.lineDashOffset = 0;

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

      // A readable little runner with an animated stride, scarf, face and grounded shadow.
      const jumpT = jump > 0 ? jump / JUMP_DURATION : 0;
      const jumpLift = jumpT > 0 ? Math.sin(jumpT * Math.PI) * h * 0.2 : 0;
      const py = h * 0.78 - jumpLift;
      const running = Math.sin(distance * 0.075);
      const armSwing = Math.sin(distance * 0.075) * (slide > 0 ? 2 : 8);
      const legSwing = Math.sin(distance * 0.075) * (slide > 0 ? 2 : 10);
      const squash = bump > 0 ? 1 - (bump / 0.14) * 0.16 : 1;
      const sliding = slide > 0;
      const bodyTop = py + (sliding ? 13 : 14);
      const bodyH = (sliding ? 24 : 34) * squash;
      const bodyW = sliding ? 43 : 31;
      const footY = bodyTop + bodyH + (sliding ? 1 : 5);

      ctx.fillStyle = "rgba(20,30,28,0.28)";
      ctx.beginPath();
      ctx.ellipse(laneX, h * 0.78 + 40, 23 + jumpLift * 0.04, 7, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(laneX, py);
      if (sliding) ctx.rotate(-0.08);
      // Legs and bright trainers.
      ctx.strokeStyle = "#273a4c"; ctx.lineWidth = sliding ? 7 : 8; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(-7, footY - py); ctx.lineTo(-10 - legSwing * 0.45, footY - py + (sliding ? 4 : 15)); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(7, footY - py); ctx.lineTo(10 + legSwing * 0.45, footY - py + (sliding ? 4 : 15)); ctx.stroke();
      ctx.fillStyle = "#f5c66d";
      ctx.beginPath(); ctx.roundRect(-20 - legSwing * 0.45, footY - py + (sliding ? 2 : 12), 17, 7, 3); ctx.fill();
      ctx.beginPath(); ctx.roundRect(3 + legSwing * 0.45, footY - py + (sliding ? 2 : 12), 17, 7, 3); ctx.fill();
      // Arms swing in opposition to the stride.
      ctx.strokeStyle = "#f0c4a3"; ctx.lineWidth = 7;
      ctx.beginPath(); ctx.moveTo(-bodyW * .34, bodyTop - py + 8); ctx.lineTo(-bodyW * .65 - armSwing * .25, bodyTop - py + 20 + armSwing); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(bodyW * .34, bodyTop - py + 8); ctx.lineTo(bodyW * .65 + armSwing * .25, bodyTop - py + 20 - armSwing); ctx.stroke();
      // Jacket with a contrasting center zip and shoulder panels.
      ctx.fillStyle = "#7251a5";
      ctx.beginPath(); ctx.roundRect(-bodyW / 2, bodyTop - py, bodyW, bodyH, 10); ctx.fill();
      ctx.fillStyle = "#a78bfa"; ctx.fillRect(-bodyW / 2 + 4, bodyTop - py + 4, 6, bodyH * .48);
      ctx.strokeStyle = "#eadffb"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(0, bodyTop - py + 5); ctx.lineTo(0, bodyTop - py + bodyH - 5); ctx.stroke();
      // Scarf flutters with the running speed.
      ctx.fillStyle = "#ef6f91";
      ctx.beginPath(); ctx.moveTo(4, bodyTop - py + 3); ctx.lineTo(18 + running * 5, bodyTop - py + 7); ctx.lineTo(13 + running * 7, bodyTop - py + 18); ctx.lineTo(2, bodyTop - py + 12); ctx.closePath(); ctx.fill();
      // Head, hair, eyes and smile.
      const headY = sliding ? bodyTop - py + 1 : bodyTop - py - 8;
      ctx.fillStyle = "#f0c4a3"; ctx.beginPath(); ctx.arc(0, headY, sliding ? 12 : 13, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#382a35"; ctx.beginPath(); ctx.arc(0, headY - 3, 13, Math.PI, Math.PI * 2); ctx.lineTo(12, headY + 1); ctx.quadraticCurveTo(4, headY - 3, -10, headY + 2); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#33252b";
      ctx.beginPath(); ctx.arc(-4, headY + 1, 1.3, 0, Math.PI * 2); ctx.arc(4, headY + 1, 1.3, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#9d554d"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, headY + 4, 3.5, .2, Math.PI - .2); ctx.stroke();
      ctx.restore();

      // Little speed streaks make acceleration and jumps feel more alive.
      if (!sliding && (jump > 0 || speed > 0.65)) {
        ctx.strokeStyle = "rgba(255,255,255,0.48)"; ctx.lineWidth = 2;
        for (let i = 0; i < 3; i++) {
          const streakY = py + 20 + i * 13;
          ctx.beginPath(); ctx.moveTo(laneX - 34 - i * 4, streakY); ctx.lineTo(laneX - 25 - i * 4, streakY - 5); ctx.stroke();
        }
      }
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
      <Stage canvasRef={ref} ratio="aspect-[3/4] sm:aspect-[4/3] landscape:aspect-[16/9]">
        {dead && (
          <Overlay
            title="Run over"
            sub={`Score ${score}`}
            action="Run again"
            onAction={() => { setDead(false); setScore(0); setRound((value) => value + 1); }}
          />
        )}
      </Stage>
      <div className="mt-3 grid grid-cols-4 gap-2 sm:max-w-xl sm:mx-auto" aria-label="Runner touch controls">
        {[
          ["left", "←", "Move left"],
          ["jump", "↑", "Jump"],
          ["slide", "↓", "Slide"],
          ["right", "→", "Move right"],
        ].map(([action, icon, label]) => (
          <button key={action} type="button" aria-label={label} onClick={() => window.dispatchEvent(new CustomEvent("rushline-control", { detail: action }))} className="min-h-12 rounded-xl border border-border bg-secondary px-2 py-2 text-sm font-semibold text-secondary-foreground active:scale-95 active:bg-primary/15 touch-manipulation">
            <span className="block text-lg leading-5">{icon}</span><span className="text-[11px]">{label}</span>
          </button>
        ))}
      </div>
      <Hint>Swipe to change lanes, swipe up to jump barriers, and swipe down to duck under arches. You can also use the buttons above or arrow keys / WASD. Collect R coins for bonus points.</Hint>
    </div>
  );
}
