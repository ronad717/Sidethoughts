import { useState } from "react";
import { HUD, Hint, Overlay, P, Stage, useBest, useGameCanvas } from "../kit";

type EnemyType = "grunt" | "raider" | "commander";

interface Enemy {
  col: number; row: number; type: EnemyType; hp: number; alive: boolean;
  baseX: number; baseY: number; x: number; y: number;
  diving: boolean; vx: number; vy: number; shootT: number;
}
interface Bullet { x: number; y: number; vy: number; }
interface Particle { x: number; y: number; vx: number; vy: number; life: number; color: string; }
interface Gift { x: number; y: number; vy: number; spin: number; }

const MAX_LASER_LEVEL = 6;

const ENEMY_COLOR: Record<EnemyType, string> = { grunt: P.cyan, raider: P.purple, commander: P.pink };
const ENEMY_POINTS: Record<EnemyType, number> = { grunt: 10, raider: 15, commander: 30 };
const ENEMY_HP: Record<EnemyType, number> = { grunt: 1, raider: 1, commander: 2 };

function drawCreature(ctx: CanvasRenderingContext2D, type: EnemyType, size: number, t: number) {
  const flap = Math.sin(t * 9) * 0.28;
  ctx.save();
  ctx.fillStyle = ENEMY_COLOR[type];
  // wings
  ctx.beginPath();
  ctx.moveTo(0, -size * 0.1);
  ctx.quadraticCurveTo(-size * 0.95, -size * (0.55 + flap), -size * 0.7, size * 0.15);
  ctx.quadraticCurveTo(-size * 0.35, size * 0.05, 0, size * 0.15);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0, -size * 0.1);
  ctx.quadraticCurveTo(size * 0.95, -size * (0.55 + flap), size * 0.7, size * 0.15);
  ctx.quadraticCurveTo(size * 0.35, size * 0.05, 0, size * 0.15);
  ctx.closePath(); ctx.fill();
  // body
  ctx.beginPath();
  ctx.ellipse(0, 0, size * 0.42, size * 0.5, 0, 0, Math.PI * 2);
  ctx.fill();
  // head
  ctx.beginPath();
  ctx.ellipse(0, -size * 0.42, size * 0.28, size * 0.24, 0, 0, Math.PI * 2);
  ctx.fill();
  if (type === "commander") {
    ctx.beginPath();
    ctx.moveTo(-size * 0.16, -size * 0.6);
    ctx.lineTo(0, -size * 0.86);
    ctx.lineTo(size * 0.16, -size * 0.6);
    ctx.closePath(); ctx.fill();
  }
  // beak
  ctx.fillStyle = P.gold;
  ctx.beginPath();
  ctx.moveTo(-size * 0.1, -size * 0.38);
  ctx.lineTo(size * 0.1, -size * 0.38);
  ctx.lineTo(0, -size * 0.24);
  ctx.closePath(); ctx.fill();
  // eyes
  ctx.fillStyle = P.ink;
  ctx.beginPath(); ctx.arc(-size * 0.12, -size * 0.46, size * 0.06, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(size * 0.12, -size * 0.46, size * 0.06, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawShip(ctx: CanvasRenderingContext2D, size: number, t: number, hit: boolean) {
  ctx.save();
  if (hit) ctx.globalAlpha = 0.4 + Math.sin(t * 30) * 0.3;
  const flame = 0.5 + Math.abs(Math.sin(t * 24)) * 0.5;
  ctx.fillStyle = P.gold;
  ctx.globalAlpha *= 0.85;
  ctx.beginPath();
  ctx.moveTo(-size * 0.16, size * 0.5);
  ctx.lineTo(size * 0.16, size * 0.5);
  ctx.lineTo(0, size * (0.5 + 0.55 * flame));
  ctx.closePath(); ctx.fill();
  ctx.globalAlpha = hit ? 0.4 + Math.sin(t * 30) * 0.3 : 1;
  ctx.fillStyle = P.green;
  ctx.beginPath();
  ctx.moveTo(0, -size * 0.62);
  ctx.lineTo(size * 0.55, size * 0.35);
  ctx.lineTo(size * 0.18, size * 0.5);
  ctx.lineTo(-size * 0.18, size * 0.5);
  ctx.lineTo(-size * 0.55, size * 0.35);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = P.cyan;
  ctx.beginPath();
  ctx.ellipse(0, -size * 0.1, size * 0.16, size * 0.22, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawGift(ctx: CanvasRenderingContext2D, size: number, spin: number) {
  ctx.save();
  ctx.rotate(Math.sin(spin) * 0.25);
  ctx.fillStyle = P.pink;
  ctx.beginPath();
  ctx.roundRect(-size * 0.5, -size * 0.4, size, size * 0.8, size * 0.12);
  ctx.fill();
  ctx.fillStyle = P.gold;
  ctx.fillRect(-size * 0.08, -size * 0.4, size * 0.16, size * 0.8);
  ctx.fillRect(-size * 0.5, -size * 0.08, size, size * 0.16);
  ctx.beginPath();
  ctx.ellipse(-size * 0.18, -size * 0.42, size * 0.16, size * 0.12, 0.4, 0, Math.PI * 2);
  ctx.ellipse(size * 0.18, -size * 0.42, size * 0.16, size * 0.12, -0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function buildWave(wave: number, w: number, h: number): Enemy[] {
  const cols = Math.min(8, 5 + Math.floor(wave / 2));
  const rows = Math.min(4, 2 + Math.floor(wave / 3));
  const list: Enemy[] = [];
  const spacingX = w * 0.72 / Math.max(1, cols - 1 || 1);
  const startX = w * 0.14;
  const spacingY = h * 0.09;
  const startY = h * 0.1;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const type: EnemyType = row === 0 ? "commander" : row === 1 ? "raider" : "grunt";
      const baseX = cols > 1 ? startX + col * spacingX : w * 0.5;
      const baseY = startY + row * spacingY;
      list.push({
        col, row, type, hp: ENEMY_HP[type], alive: true,
        baseX, baseY, x: baseX, y: baseY,
        diving: false, vx: 0, vy: 0, shootT: 1 + Math.random() * 2,
      });
    }
  }
  return list;
}

export default function Chicken() {
  const [best, submitBest] = useBest("chicken");
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(3);
  const [wave, setWave] = useState(1);
  const [dead, setDead] = useState(false);
  const [round, setRound] = useState(0);
  const [laserLevel, setLaserLevel] = useState(1);

  const canvasRef = useGameCanvas(({ canvas, ctx, size, onFrame, on }) => {
    let t = 0;
    let over = false;
    let waveN = 1;
    let sc = 0;
    let liv = 3;
    let playerX = 0.5;
    let leftDown = false, rightDown = false, touching = false, touchX = 0.5;
    let fireCooldown = 0;
    let invuln = 0;
    let waveClearT = 0;
    const stars = Array.from({ length: 60 }, () => ({ x: Math.random(), y: Math.random(), r: 0.6 + Math.random() * 1.4 }));
    let enemies: Enemy[] = [];
    let bullets: Bullet[] = [];
    let enemyBullets: Bullet[] = [];
    let particles: Particle[] = [];
    let gifts: Gift[] = [];
    let giftSpawnT = 6 + Math.random() * 5;
    let laser = 1;
    let sway = 0;
    let seeded = false;

    const explode = (x: number, y: number, color: string) => {
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        particles.push({ x, y, vx: Math.cos(a) * (80 + Math.random() * 60), vy: Math.sin(a) * (80 + Math.random() * 60), life: 1, color });
      }
    };

    const fire = () => {
      if (over || fireCooldown > 0) return;
      fireCooldown = 0.24;
      const { w, h } = size();
      // Laser level 1 = single centred beam; each gift collected adds one more
      // beam, fanned out a little wider so the extra firepower actually reads
      // as "more lasers" rather than one thicker bolt.
      const spread = w * 0.028;
      const count = laser;
      const offsetStart = -((count - 1) / 2) * spread;
      for (let i = 0; i < count; i++) {
        bullets.push({ x: w * playerX + offsetStart + i * spread, y: h * 0.86, vy: -620 });
      }
    };

    on(window, "keydown", (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (["arrowleft", "arrowright", "a", "d", " "].includes(k)) e.preventDefault();
      if (k === "arrowleft" || k === "a") leftDown = true;
      if (k === "arrowright" || k === "d") rightDown = true;
      if (k === " " && !e.repeat) fire();
    });
    on(window, "keyup", (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === "arrowleft" || k === "a") leftDown = false;
      if (k === "arrowright" || k === "d") rightDown = false;
    });
    on(canvas, "pointerdown", (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      touching = true;
      touchX = Math.min(1, Math.max(0, (e.clientX - r.left) / Math.max(1, r.width)));
      fire();
    });
    on(window, "pointermove", (e: PointerEvent) => {
      if (!touching) return;
      const r = canvas.getBoundingClientRect();
      touchX = Math.min(1, Math.max(0, (e.clientX - r.left) / Math.max(1, r.width)));
    });
    const endTouch = () => { touching = false; };
    on(window, "pointerup", endTouch);
    on(window, "pointercancel", endTouch);

    onFrame((dt, w, h) => {
      t += dt;
      if (!seeded) { enemies = buildWave(waveN, w, h); seeded = true; }

      if (!over) {
        if (touching) playerX += (touchX - playerX) * Math.min(1, dt * 14);
        if (leftDown) playerX -= 0.9 * dt;
        if (rightDown) playerX += 0.9 * dt;
        playerX = Math.min(0.94, Math.max(0.06, playerX));
        if (touching) fire();
        fireCooldown -= dt;
        if (invuln > 0) invuln -= dt;

        sway += dt;
        const swaySpeed = 1.1 + waveN * 0.08;
        const swayAmp = w * (0.1 + Math.min(0.05, waveN * 0.006));
        const diveChance = Math.min(0.55, 0.12 + waveN * 0.03);

        enemies.forEach((en) => {
          if (!en.alive) return;
          if (!en.diving) {
            en.x = en.baseX + Math.sin(sway * swaySpeed + en.col * 0.4) * swayAmp;
            en.y = en.baseY + Math.min(h * 0.18, sway * 2.2);
            if (en.type === "commander") {
              en.shootT -= dt;
              if (en.shootT <= 0) {
                en.shootT = Math.max(0.9, 2.6 - waveN * 0.12);
                enemyBullets.push({ x: en.x, y: en.y, vy: 260 + waveN * 8 });
              }
            }
            if (Math.random() < diveChance * dt * 0.4 && (en.type === "raider" || en.type === "grunt")) {
              en.diving = true;
              en.vx = (playerX * w - en.x) * 0.6;
              en.vy = 130 + waveN * 10;
            }
          } else {
            en.vx += ((playerX * w - en.x) * 0.4) * dt;
            en.x += en.vx * dt;
            en.y += en.vy * dt;
            if (en.y > h + 40) {
              en.diving = false; en.x = en.baseX; en.y = en.baseY - h * 0.3; en.vx = 0; en.vy = 0;
            }
            const dx = Math.abs(en.x - playerX * w), dy = Math.abs(en.y - h * 0.86);
            if (invuln <= 0 && dx < w * 0.045 && dy < h * 0.05) {
              en.alive = false;
              explode(en.x, en.y, ENEMY_COLOR[en.type]);
              liv -= 1; setLives(liv); invuln = 1.4;
              if (liv <= 0) { over = true; setDead(true); submitBest(sc); }
            }
          }
        });

        bullets.forEach((b) => { b.y += b.vy * dt; });
        bullets = bullets.filter((b) => b.y > -20);
        enemyBullets.forEach((b) => { b.y += b.vy * dt; });
        enemyBullets = enemyBullets.filter((b) => b.y < h + 20);

        bullets.forEach((b) => {
          enemies.forEach((en) => {
            if (!en.alive) return;
            if (Math.abs(b.x - en.x) < w * 0.035 && Math.abs(b.y - en.y) < h * 0.035) {
              en.hp -= 1;
              b.y = -999;
              if (en.hp <= 0) {
                en.alive = false;
                explode(en.x, en.y, ENEMY_COLOR[en.type]);
                sc += ENEMY_POINTS[en.type]; setScore(sc);
              }
            }
          });
        });
        bullets = bullets.filter((b) => b.y > -900);

        if (invuln <= 0) {
          enemyBullets = enemyBullets.filter((b) => {
            const hit = Math.abs(b.x - playerX * w) < w * 0.04 && Math.abs(b.y - h * 0.86) < h * 0.04;
            if (hit) {
              liv -= 1; setLives(liv); invuln = 1.4;
              if (liv <= 0) { over = true; setDead(true); submitBest(sc); }
            }
            return !hit;
          });
        }

        if (enemies.length && enemies.every((en) => !en.alive)) {
          waveClearT += dt;
          if (waveClearT > 1.1) {
            waveClearT = 0;
            waveN += 1; setWave(waveN);
            sc += 25; setScore(sc);
            enemies = buildWave(waveN, w, h);
            sway = 0;
          }
        }

        particles.forEach((p) => { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt * 1.6; });
        particles = particles.filter((p) => p.life > 0);

        // Gift drops: every once in a while a laser-upgrade gift falls from the top of the
        // screen. Catching it with the ship adds another simultaneous laser beam, up to a cap.
        giftSpawnT -= dt;
        if (giftSpawnT <= 0) {
          giftSpawnT = 9 + Math.random() * 8;
          if (laser < MAX_LASER_LEVEL) {
            gifts.push({ x: w * (0.15 + Math.random() * 0.7), y: -30, vy: 95 + waveN * 4, spin: 0 });
          }
        }
        gifts.forEach((g) => { g.y += g.vy * dt; g.spin += dt * 2; });
        gifts = gifts.filter((g) => {
          if (g.y > h + 30) return false;
          const dx = Math.abs(g.x - playerX * w), dy = Math.abs(g.y - h * 0.86);
          if (dx < w * 0.06 && dy < h * 0.06) {
            laser = Math.min(MAX_LASER_LEVEL, laser + 1);
            setLaserLevel(laser);
            explode(g.x, g.y, P.gold);
            return false;
          }
          return true;
        });
      }

      // render
      ctx.fillStyle = P.bg; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = P.dim;
      stars.forEach((s) => { ctx.globalAlpha = 0.35 + 0.35 * Math.sin(t * 2 + s.x * 10); ctx.beginPath(); ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2); ctx.fill(); });
      ctx.globalAlpha = 1;

      enemies.forEach((en) => {
        if (!en.alive) return;
        ctx.save(); ctx.translate(en.x, en.y);
        drawCreature(ctx, en.type, w * 0.075, t);
        ctx.restore();
      });

      ctx.fillStyle = P.gold;
      bullets.forEach((b) => { ctx.beginPath(); ctx.roundRect(b.x - 2.5, b.y - 9, 5, 18, 3); ctx.fill(); });
      ctx.fillStyle = P.red;
      enemyBullets.forEach((b) => { ctx.beginPath(); ctx.ellipse(b.x, b.y, 4, 7, 0, 0, Math.PI * 2); ctx.fill(); });

      particles.forEach((p) => {
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(p.x, p.y, 3, 0, Math.PI * 2); ctx.fill();
      });
      ctx.globalAlpha = 1;

      gifts.forEach((g) => {
        ctx.save(); ctx.translate(g.x, g.y);
        drawGift(ctx, w * 0.065, g.spin);
        ctx.restore();
      });

      if (!over) {
        ctx.save();
        ctx.translate(playerX * w, h * 0.86);
        drawShip(ctx, w * 0.11, t, invuln > 0);
        ctx.restore();
      }
    });
  }, [round]);

  return (
    <div>
      <HUD
        score={score}
        best={best}
        extra={
          <>
            <span className="rounded-full bg-secondary px-3 py-1 text-secondary-foreground">Wave <b className="text-foreground">{wave}</b></span>
            <span className="rounded-full bg-secondary px-3 py-1 text-secondary-foreground">Lives <b className="text-foreground">{"♥".repeat(Math.max(0, lives))}</b></span>
            <span className="rounded-full bg-secondary px-3 py-1 text-secondary-foreground">🎁 Lasers <b className="text-foreground">{laserLevel}</b></span>
          </>
        }
        onRestart={() => { setDead(false); setScore(0); setLives(3); setWave(1); setLaserLevel(1); setRound((r) => r + 1); }}
      />
      <Stage canvasRef={canvasRef}>
        {dead && (
          <Overlay
            title="Defeated"
            sub={`Score ${score} · reached wave ${wave}`}
            action="Fly again"
            onAction={() => { setDead(false); setScore(0); setLives(3); setWave(1); setLaserLevel(1); setRound((r) => r + 1); }}
          />
        )}
      </Stage>
      <Hint>← → or A / D to move, Space to shoot. Catch the falling gifts to add more laser beams! On mobile, drag to move and tap to fire — holding down keeps firing.</Hint>
    </div>
  );
}
