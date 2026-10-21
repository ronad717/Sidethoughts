import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Droplets, Leaf, Sun, Wind, RotateCw } from "lucide-react";
import { Hint, Stage, useGameCanvas } from "../kit";
import { useCloudSave } from "../save";

interface Save {
  species: string | null;
  moisture: number;
  sunlight: number;
  health: number;
  water: number;
  mist: number;
  feed: number;
  angle: number;
  potX: number;
  lastTick: number;
}

const INITIAL: Save = {
  species: null,
  moisture: 55,
  sunlight: 55,
  health: 100,
  water: 0,
  mist: 0,
  feed: 0,
  angle: 0,
  potX: 0.5,
  lastTick: 0,
};

const species = ["fern", "sunflower", "lavender", "bonsai"];

/** Distinct silhouette + color per species so they're visibly different at a glance. */
function drawFoliage(ctx: CanvasRenderingContext2D, kind: string, growth: number) {
  if (kind === "sunflower") {
    ctx.strokeStyle = "#4a7a3f";
    ctx.lineWidth = 8;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-3, -80 * growth, 0, -160 * growth);
    ctx.stroke();
    // Two broad low leaves.
    ctx.fillStyle = "#4a7a3f";
    [-1, 1].forEach((side) => {
      ctx.beginPath();
      ctx.ellipse(side * 26, -50 * growth, 22, 12, side * 0.5, 0, Math.PI * 2);
      ctx.fill();
    });
    // Flower head.
    const fy = -160 * growth;
    ctx.fillStyle = "#f7d34d";
    for (let i = 0; i < 14; i++) {
      const ang = (i / 14) * Math.PI * 2;
      ctx.beginPath();
      ctx.ellipse(Math.cos(ang) * 26, fy + Math.sin(ang) * 26, 12, 6, ang, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "#6b4a2b";
    ctx.beginPath(); ctx.arc(0, fy, 15, 0, Math.PI * 2); ctx.fill();
    return;
  }

  if (kind === "lavender") {
    ctx.strokeStyle = "#7a8f6e";
    ctx.lineCap = "round";
    for (let s = -1; s <= 1; s++) {
      ctx.lineWidth = 4;
      const topX = s * 22, topY = -110 * growth - Math.abs(s) * 10;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(s * 8, topY * 0.6, topX, topY);
      ctx.stroke();
      ctx.fillStyle = "#8a6bbf";
      for (let i = 0; i < 6; i++) {
        const py = topY - i * 7;
        ctx.beginPath(); ctx.arc(topX + (i % 2 ? 3 : -3), py, 3.5, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.strokeStyle = "#6f8763";
    ctx.lineWidth = 3;
    [-1, 1].forEach((side) => {
      ctx.beginPath();
      ctx.moveTo(0, -4);
      ctx.quadraticCurveTo(side * 18, -14, side * 30, -6);
      ctx.stroke();
    });
    return;
  }

  if (kind === "bonsai") {
    const h = 70 * Math.max(0.75, growth * 0.65);
    ctx.strokeStyle = "#6b4a33";
    ctx.lineWidth = 10;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-18, -h * 0.6, -6, -h);
    ctx.stroke();
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(-6, -h);
    ctx.quadraticCurveTo(14, -h * 1.15, 22, -h * 1.35);
    ctx.stroke();
    ctx.fillStyle = "#345c3f";
    [[-6, -h - 6, 30], [24, -h * 1.35 - 4, 24], [-20, -h * 0.75, 16]].forEach(([cx, cy, r]) => {
      ctx.beginPath(); ctx.ellipse(cx, cy, r, r * 0.62, 0, 0, Math.PI * 2); ctx.fill();
    });
    return;
  }

  // fern (default) — many thin feathery fronds.
  ctx.strokeStyle = "#2f5a3d";
  ctx.lineWidth = 6;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(-5, -60 * growth, 0, -125 * growth);
  ctx.stroke();
  ctx.lineWidth = 2.5;
  for (let i = 0; i < 9; i++) {
    const yy = -20 - i * 12 * growth;
    const side = i % 2 ? -1 : 1;
    ctx.beginPath();
    ctx.moveTo(0, yy);
    ctx.quadraticCurveTo(side * 22, yy - 14, side * 42, yy - 2);
    ctx.stroke();
  }
}

export default function Plant() {
  const [s, setS] = useCloudSave<Save>("plant-real-v2", INITIAL);
  const [now, setNow] = useState(Date.now());
  const clockRef = useRef(now);
  const potXRef = useRef(s.potX ?? 0.5);

  useEffect(() => {
    clockRef.current = now;
  }, [now]);

  useEffect(() => {
    potXRef.current = s.potX ?? 0.5;
  }, [s.potX]);

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);

  const [message, setMessage] = useState("Choose a plant, then care for its soil, leaves and light.");
  const plant = s.species;

  // A living system, not a static diorama: moisture and sunlight quietly drift down over real
  // time (checked once per visit, not every frame, so it stays cheap and calm), and health
  // gently follows whether conditions have been good or neglected. This is what actually gives
  // watering/misting a purpose — without decay there was nothing to ever come back for.
  useEffect(() => {
    if (!plant) return;
    const last = s.lastTick || Date.now();
    const hours = Math.min(72, Math.max(0, (Date.now() - last) / 3_600_000));
    if (hours < 0.05) return; // just opened a moment ago, nothing to catch up
    setS((v) => {
      const moisture = Math.max(0, v.moisture - hours * 2.2);
      const sunlight = Math.max(0, v.sunlight - hours * 1.4);
      const inGoodRange = moisture > 30 && moisture < 90 && sunlight > 30;
      const health = Math.max(0, Math.min(100, v.health + (inGoodRange ? hours * 0.6 : -hours * 1.1)));
      return { ...v, moisture: Math.round(moisture), sunlight: Math.round(sunlight), health: Math.round(health), lastTick: Date.now() };
    });
    if (hours > 2) {
      setMessage(
        hours > 20 ? "It's been a while — the soil dried out a bit while you were away. Good to see you back."
          : "A little time passed since your last visit — the soil's drier than you left it.",
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plant]);

  const can = (key: keyof Save, ms: number) =>
    now - (Number(s[key]) || 0) >= ms;

  const act = (type: string) => {
    if (type === "water" && !can("water", 45000)) return;
    if (type === "mist" && !can("mist", 20000)) return;
    if (type === "feed" && !can("feed", 120000)) return;

    setS((v) => {
      if (type === "water") return { ...v, moisture: Math.min(100, v.moisture + 30), health: Math.min(100, v.health + 2), water: now };
      if (type === "mist") return { ...v, moisture: Math.min(100, v.moisture + 10), health: Math.min(100, v.health + 1), mist: now };
      if (type === "sun") return { ...v, sunlight: Math.min(100, v.sunlight + 15), health: Math.min(100, v.health + 2) };
      if (type === "rotate") return { ...v, angle: (v.angle + 45) % 360 };
      return { ...v, health: Math.min(100, v.health + 3), feed: now };
    });

    setMessage(
      type === "water" ? "Water is soaking into the soil."
        : type === "mist" ? "Fine droplets settle on the leaves."
          : type === "sun" ? "The leaves are facing the brighter window now."
            : type === "rotate" ? "You turn the pot a little so the plant gets even light."
              : "A little feed goes into the soil.",
    );
  };

  const ref = useGameCanvas(({ canvas, ctx, onFrame, on }) => {
    let t = 0;
    let drops: { x: number; y: number; vy: number }[] = [];
    let mist: { x: number; y: number; v: number; life: number }[] = [];
    let waterAnimationSeen = -1;
    let mistAnimationSeen = -1;
    let dragging = false;

    const potBounds = (w: number) => {
      const cx = w * potXRef.current;
      return { cx, left: cx - w * 0.14, right: cx + w * 0.14 };
    };

    on(canvas, "pointerdown", (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      const { left, right } = potBounds(r.width);
      if (y > r.height * 0.54 && x > left && x < right) {
        dragging = true;
        setMessage("Moving the plant — drop it wherever you'd like.");
        return;
      }
      if (y > r.height * 0.56 && x > left && x < right) {
        setMessage(
          s.moisture > 70 ? "The soil feels cool and damp."
            : s.moisture < 35 ? "The soil feels dry and crumbly."
              : "The soil feels slightly moist.",
        );
      }
    });

    on(window, "pointermove", (e: PointerEvent) => {
      if (!dragging) return;
      const r = canvas.getBoundingClientRect();
      const x = e.clientX - r.left;
      const clamped = Math.min(0.78, Math.max(0.22, x / Math.max(1, r.width)));
      potXRef.current = clamped;
    });

    const endDrag = () => {
      if (!dragging) return;
      dragging = false;
      setS((v) => ({ ...v, potX: potXRef.current }));
      setMessage("You found a new spot for it by the window.");
    };
    on(window, "pointerup", endDrag);
    on(window, "pointercancel", endDrag);

    onFrame((dt, w, h) => {
      t += dt;
      const currentTime = clockRef.current;
      ctx.clearRect(0, 0, w, h);

      // Keep the canvas mounted between clock ticks. This removes the white/black
      // flash caused by rebuilding the canvas effect every second.
      const room = ctx.createLinearGradient(0, 0, 0, h);
      room.addColorStop(0, "#dbe7df");
      room.addColorStop(1, "#aebdb5");
      ctx.fillStyle = room;
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = "#f5f0e4";
      ctx.fillRect(w * 0.06, h * 0.1, w * 0.88, h * 0.8);
      ctx.fillStyle = "#b8d1cf";
      ctx.fillRect(w * 0.09, h * 0.13, w * 0.45, h * 0.42);
      ctx.strokeStyle = "#77958e";
      ctx.lineWidth = 5;
      ctx.strokeRect(w * 0.09, h * 0.13, w * 0.45, h * 0.42);

      ctx.fillStyle = "#f7d66d";
      ctx.beginPath();
      ctx.arc(w * 0.72, h * 0.22, 35, 0, Math.PI * 2);
      ctx.fill();

      const potCenterX = w * potXRef.current;

      ctx.fillStyle = "#8f6d50";
      ctx.beginPath();
      ctx.ellipse(potCenterX, h * 0.73, w * 0.18, h * 0.07, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#c58d5e";
      ctx.beginPath();
      ctx.roundRect(potCenterX - w * 0.11, h * 0.57, w * 0.22, h * 0.19, 16);
      ctx.fill();
      ctx.fillStyle = "#5b412f";
      ctx.beginPath();
      ctx.ellipse(potCenterX, h * 0.58, w * 0.095, h * 0.035, 0, 0, Math.PI * 2);
      ctx.fill();

      const growth = 0.7 + s.health / 330;
      ctx.save();
      ctx.translate(potCenterX, h * 0.58);
      ctx.rotate(s.angle * Math.PI / 1800);
      // Gentle, non-alarming visual feedback tied to health: a slightly wilted droop and a
      // touch less vibrancy when neglected, fuller and brighter when thriving.
      const droop = s.health < 45 ? (45 - s.health) / 45 : 0;
      ctx.rotate(droop * 0.12);
      ctx.globalAlpha = 0.55 + Math.min(1, s.health / 100) * 0.45;
      drawFoliage(ctx, s.species ?? "fern", growth);
      ctx.restore();

      if (s.moisture > 65) {
        for (let i = 0; i < 20; i++) {
          const x = w * 0.16 + (i * 43 % Math.max(1, w * 0.68));
          const y = h * 0.18 + ((i * 29 + t * 12) % (h * 0.28));
          ctx.fillStyle = "rgba(255,255,255,.08)";
          ctx.beginPath();
          ctx.arc(x, y, 2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (currentTime - s.water < 1400 && waterAnimationSeen !== s.water) {
        waterAnimationSeen = s.water;
        drops = Array.from({ length: 18 }, (_, i) => ({
          x: potCenterX - w * 0.15 + i * 4,
          y: h * 0.25 + (i * 7),
          vy: 120 + i * 4,
        }));
      }
      drops = drops.filter((drop) => drop.y < h * 0.6);
      drops.forEach((drop) => {
        drop.y += drop.vy * dt;
        ctx.strokeStyle = "rgba(120,180,230,.75)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(drop.x, drop.y);
        ctx.lineTo(drop.x, drop.y + 8);
        ctx.stroke();
      });

      if (currentTime - s.mist < 1600 && mistAnimationSeen !== s.mist) {
        mistAnimationSeen = s.mist;
        mist = Array.from({ length: 10 }, () => ({
          x: potCenterX - w * 0.18 + Math.random() * w * 0.36,
          y: h * 0.42 + Math.random() * h * 0.16,
          v: -8 - Math.random() * 12,
          life: 1,
        }));
      }
      mist = mist.filter((particle) => particle.life > 0);
      mist.forEach((particle) => {
        particle.y += particle.v * dt;
        particle.life -= dt * 0.3;
        ctx.fillStyle = `rgba(235,245,245,${particle.life * 0.16})`;
        ctx.beginPath();
        ctx.arc(particle.x, particle.y, 18, 0, Math.PI * 2);
        ctx.fill();
      });
    });
  }, [s.health, s.sunlight, s.angle, s.water, s.mist, s.species]);

  if (!plant) {
    return (
      <div className="grid grid-cols-2 gap-3">
        {species.map((x) => (
          <button
            key={x}
            className="rounded-2xl border border-border bg-card p-6 text-left hover:border-primary/60"
            onClick={() => setS({ ...INITIAL, species: x, lastTick: Date.now() })}
          >
            <div className="font-semibold capitalize">{x}</div>
            <p className="text-xs text-muted-foreground mt-1">Care for it and watch the room react.</p>
          </button>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2 text-xs">
        <span className="rounded-full bg-secondary px-3 py-1 capitalize">{plant}</span>
        <span className="rounded-full bg-secondary px-3 py-1">Health <b>{s.health}%</b></span>
        <span className="rounded-full bg-secondary px-3 py-1">Moisture <b>{s.moisture}%</b></span>
        <span className="rounded-full bg-secondary px-3 py-1">Light <b>{s.sunlight}%</b></span>
      </div>
      <Stage canvasRef={ref} ratio="aspect-[4/3]" />
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        <Button onClick={() => act("water")} disabled={!can("water", 45000)}><Droplets className="w-4 h-4 mr-1" />Water</Button>
        <Button onClick={() => act("mist")} disabled={!can("mist", 20000)}><Wind className="w-4 h-4 mr-1" />Mist</Button>
        <Button onClick={() => act("sun")}><Sun className="w-4 h-4 mr-1" />Light</Button>
        <Button onClick={() => act("rotate")}><RotateCw className="w-4 h-4 mr-1" />Turn pot</Button>
        <Button onClick={() => act("feed")} disabled={!can("feed", 120000)}><Leaf className="w-4 h-4 mr-1" />Feed</Button>
      </div>
      <div className="rounded-xl border border-border p-3 text-sm">{message}</div>
      <Hint>The room is calm and steady: care for your plant without flashing or sudden scene changes. Drag the pot to move it anywhere on the shelf.</Hint>
    </div>
  );
}
