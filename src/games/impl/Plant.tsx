import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Droplets, Leaf, Sun, Wind, MapPin, Moon } from "lucide-react";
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
  spot?: "sunny" | "bookshelf" | "stand" | "cozy";
  lastTick: number;
  growth: number;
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
  spot: "bookshelf",
  lastTick: 0,
  growth: 0.12,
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
  const [soilMode, setSoilMode] = useState(false);
  const [spotMode, setSpotMode] = useState(false);
  const [mixing, setMixing] = useState(false);
  const lastMixPoint = useRef<{ x: number; y: number } | null>(null);
  const stateRef = useRef(s);
  stateRef.current = s;
  const [fertilizerAdded, setFertilizerAdded] = useState(0);
  const [mixProgress, setMixProgress] = useState(0);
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

  useEffect(() => {
    if (!plant || soilMode) return;
    const id = setInterval(() => setS((v) => v.moisture < 25 || v.health < 20 || (v.growth ?? 0.12) >= 1 ? v : { ...v, growth: Math.min(1, (v.growth ?? 0.12) + 0.004) }), 20000);
    return () => clearInterval(id);
  }, [plant, soilMode, setS]);

  const can = (key: keyof Save, ms: number) =>
    now - (Number(s[key]) || 0) >= ms;

  const act = (type: string) => {
    if (type === "water" && !can("water", 45000)) return;
    if (type === "mist" && !can("mist", 20000)) return;
    if (type === "feed" && !can("feed", 120000)) return;

    setS((v) => {
      if (type === "water") return { ...v, moisture: Math.min(100, v.moisture + 30), health: Math.min(100, v.health + 2), growth: Math.min(1, (v.growth ?? 0.12) + 0.09), water: now };
      if (type === "mist") return { ...v, moisture: Math.min(100, v.moisture + 10), health: Math.min(100, v.health + 1), mist: now };
      if (type === "sun") return { ...v, sunlight: Math.min(100, v.sunlight + 20), health: Math.min(100, v.health + 2) };
      if (type === "dim") return { ...v, sunlight: Math.max(0, v.sunlight - 20) };
      return { ...v, health: Math.min(100, v.health + 3), feed: now };
    });

    setMessage(
      type === "water" ? "Water is soaking into the soil."
        : type === "mist" ? "Fine droplets settle on the leaves."
          : type === "sun" ? "Sunlight pours in and the whole room brightens."
            : type === "dim" ? "The room settles into a softer, dimmer light."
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
          stateRef.current.moisture > 70 ? "The soil feels cool and damp."
            : stateRef.current.moisture < 35 ? "The soil feels dry and crumbly."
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
      const currentS = stateRef.current;
      ctx.clearRect(0, 0, w, h);

      // Keep the canvas mounted between clock ticks. This removes the white/black
      // flash caused by rebuilding the canvas effect every second.
      const brightness = Math.max(0, Math.min(1, currentS.sunlight / 100));
      // Each saved spot changes the actual room scene, not just the pot position.
      // Use an explicit saved location, not the plant's free-drag position.
      // Older saves without `spot` are mapped from their existing potX value.
      const spot = currentS.spot ?? ((currentS.potX ?? 0.5) < 0.36 ? "sunny" : (currentS.potX ?? 0.5) < 0.55 ? "bookshelf" : (currentS.potX ?? 0.5) < 0.70 ? "stand" : "cozy");
      const sunny = spot === "sunny";
      const bookshelf = spot === "bookshelf";
      const stand = spot === "stand";
      const cozy = spot === "cozy";
      const wallTop = sunny ? [205, 222, 220] : bookshelf ? [221, 207, 184] : stand ? [205, 219, 197] : [184, 178, 171];
      const wallBottom = sunny ? [160, 194, 190] : bookshelf ? [178, 145, 115] : stand ? [154, 181, 146] : [123, 115, 111];
      const room = ctx.createLinearGradient(0, 0, 0, h);
      room.addColorStop(0, `rgb(${Math.round(wallTop[0] + brightness * 25)},${Math.round(wallTop[1] + brightness * 20)},${Math.round(wallTop[2] + brightness * 20)})`);
      room.addColorStop(1, `rgb(${Math.round(wallBottom[0] + brightness * 25)},${Math.round(wallBottom[1] + brightness * 20)},${Math.round(wallBottom[2] + brightness * 20)})`);
      ctx.fillStyle = room;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = bookshelf ? "#ead8b8" : cozy ? "#c7b8aa" : "#e9e0ce";
      ctx.fillRect(w * 0.06, h * 0.1, w * 0.88, h * 0.8);

      if (sunny) {
        ctx.fillStyle = "#6c9fa5";
        ctx.fillRect(w * 0.08, h * 0.12, w * 0.56, h * 0.44);
        ctx.fillStyle = "#9ed9e9";
        ctx.fillRect(w * 0.10, h * 0.14, w * 0.52, h * 0.40);
        ctx.strokeStyle = "#f7f1df"; ctx.lineWidth = 5;
        ctx.strokeRect(w * 0.08, h * 0.12, w * 0.56, h * 0.44);
        ctx.beginPath(); ctx.moveTo(w * 0.36, h * 0.14); ctx.lineTo(w * 0.36, h * 0.54); ctx.moveTo(w * 0.10, h * 0.34); ctx.lineTo(w * 0.62, h * 0.34); ctx.stroke();
        ctx.fillStyle = "rgba(255,235,160,.22)";
        ctx.beginPath(); ctx.moveTo(w * 0.1,h * 0.55); ctx.lineTo(w * 0.62,h * 0.55); ctx.lineTo(w * 0.82,h * 0.82); ctx.lineTo(w * 0.24,h * 0.82); ctx.closePath(); ctx.fill();
      } else if (bookshelf) {
        ctx.fillStyle = "#78523b"; ctx.fillRect(w * 0.09, h * 0.14, w * 0.82, h * 0.12);
        ctx.fillRect(w * 0.09, h * 0.31, w * 0.82, h * 0.025);
        ctx.fillRect(w * 0.09, h * 0.49, w * 0.82, h * 0.025);
        const bookColors = ["#a85e4b","#d7b85c","#65836b","#718eae","#9a7ca8","#c77c58"];
        for (let i = 0; i < 13; i++) { ctx.fillStyle = bookColors[i % bookColors.length]; const bx = w * 0.12 + i * w * 0.057; ctx.fillRect(bx, h * (i % 2 ? 0.18 : 0.16), w * 0.043, h * (i % 3 ? 0.075 : 0.095)); }
        for (let i = 0; i < 12; i++) { ctx.fillStyle = bookColors[(i + 2) % bookColors.length]; ctx.fillRect(w * 0.12 + i * w * 0.061, h * 0.36, w * 0.045, h * 0.105); }
      } else if (stand) {
        ctx.fillStyle = "#6d513b"; ctx.fillRect(w * 0.14, h * 0.34, w * 0.72, h * 0.035);
        ctx.fillRect(w * 0.19, h * 0.37, w * 0.035, h * 0.29); ctx.fillRect(w * 0.78, h * 0.37, w * 0.035, h * 0.29);
        ctx.fillStyle = "#b5c9a7"; ctx.beginPath(); ctx.ellipse(w * 0.72, h * 0.22, w * 0.11, h * 0.075, 0, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = "#7c6258"; ctx.fillRect(w * 0.08, h * 0.16, w * 0.84, h * 0.025);
        ctx.fillStyle = "#8b776a"; ctx.fillRect(w * 0.08, h * 0.16, w * 0.025, h * 0.52); ctx.fillRect(w * 0.895, h * 0.16, w * 0.025, h * 0.52);
        ctx.fillStyle = "#e8d6c3"; ctx.beginPath(); ctx.arc(w * 0.76, h * 0.28, w * 0.09, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#f3dfb2"; ctx.beginPath(); ctx.arc(w * 0.76, h * 0.28, w * 0.065, 0, Math.PI * 2); ctx.fill();
      }

      ctx.fillStyle = "rgba(255,255,255,.12)";
      ctx.fillRect(w * 0.06, h * 0.82, w * 0.88, h * 0.08);
      ctx.fillStyle = "rgba(60,42,30,.22)";
      ctx.fillRect(w * 0.06, h * 0.80, w * 0.88, h * 0.025);
      if (sunny) { ctx.fillStyle = `rgba(255, 218, 92, ${0.25 + brightness * 0.75})`; ctx.beginPath(); ctx.arc(w * 0.72, h * 0.22, 35, 0, Math.PI * 2); ctx.fill(); }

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

      const growth = Math.max(0.08, (currentS.growth ?? 0.12) * (0.65 + currentS.health / 285));
      ctx.save();
      ctx.translate(potCenterX, h * 0.58);

      // Gentle, non-alarming visual feedback tied to health: a slightly wilted droop and a
      // touch less vibrancy when neglected, fuller and brighter when thriving.
      const droop = currentS.health < 45 ? (45 - currentS.health) / 45 : 0;
      ctx.rotate(droop * 0.04);
      ctx.globalAlpha = 0.55 + Math.min(1, currentS.health / 100) * 0.45;
      drawFoliage(ctx, currentS.species ?? "fern", growth);
      ctx.restore();

      if (currentS.moisture > 65) {
        for (let i = 0; i < 20; i++) {
          const x = w * 0.16 + (i * 43 % Math.max(1, w * 0.68));
          const y = h * 0.18 + ((i * 29 + t * 12) % (h * 0.28));
          ctx.fillStyle = "rgba(255,255,255,.08)";
          ctx.beginPath();
          ctx.arc(x, y, 2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (currentTime - currentS.water < 1400 && waterAnimationSeen !== currentS.water) {
        waterAnimationSeen = currentS.water;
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

      if (currentTime - currentS.mist < 1600 && mistAnimationSeen !== currentS.mist) {
        mistAnimationSeen = currentS.mist;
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
  }, []);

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
      {!soilMode && <Stage canvasRef={ref} ratio="aspect-[4/3]">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-0 overflow-hidden">
          <svg viewBox="0 0 800 600" preserveAspectRatio="xMidYMid slice" className="h-full w-full" role="presentation">
            <defs>
              <linearGradient id="plant-room-wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#e9e5d5"/><stop offset="100%" stopColor="#c7d7bd"/></linearGradient>
              <linearGradient id="plant-window" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#b9e5f1"/><stop offset="100%" stopColor="#79b8c9"/></linearGradient>
            </defs>
            <rect width="800" height="600" fill="url(#plant-room-wall)"/>
            <rect x="42" y="42" width="716" height="480" rx="8" fill="#f1e6d1"/>
            <rect x="72" y="65" width="330" height="250" rx="5" fill="#6e8c7f"/>
            <rect x="83" y="76" width="308" height="228" fill="url(#plant-window)"/>
            <path d="M237 76V304 M83 190H391" stroke="#f7f2df" strokeWidth="10"/>
            <circle cx="650" cy="105" r="39" fill="#f4cc6b"/>
            <path d="M0 505 Q200 480 400 505 T800 505V600H0Z" fill="#b89573"/>
            <path d="M0 520H800" stroke="#8f7056" strokeWidth="9" opacity=".45"/>
            <ellipse cx="400" cy="485" rx="116" ry="23" fill="#78543b"/>
            <path d="M316 392H484L464 510Q400 535 336 510Z" fill="#c58d5e" stroke="#986747" strokeWidth="7"/>
            <ellipse cx="400" cy="393" rx="84" ry="19" fill="#654832"/>
            <path d="M400 395V280" stroke="#4b7b49" strokeWidth="13" strokeLinecap="round"/>
            <path d="M397 350Q320 312 325 276Q370 278 397 328Z" fill="#5f9657"/>
            <path d="M403 330Q472 293 476 256Q430 257 403 308Z" fill="#79a967"/>
            <path d="M397 300Q350 262 364 232Q399 248 402 281Z" fill="#4e874b"/>
            <path d="M405 282Q452 244 438 215Q408 235 400 264Z" fill="#79a967"/>
            <path d="M400 284Q378 248 400 220Q423 248 400 284Z" fill="#609653"/>
          </svg>
        </div>
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
          {now - s.water < 2200 && <div className="absolute inset-x-0 top-[28%] bottom-[28%]">
            {Array.from({ length: 14 }, (_, i) => <span key={i} className="absolute h-5 w-1 rounded-full bg-sky-300/90 shadow-sm" style={{ left: `${25 + ((i * 17) % 50)}%`, top: `${(i * 23) % 65}%`, animation: "plant-fall .65s linear infinite", animationDelay: `${(i % 7) * -0.09}s` }} />)}
          </div>}
          {now - s.mist < 6500 && <div className="absolute inset-0">
            <div className="absolute left-[20%] top-[34%] h-24 w-24 rounded-full bg-white/50 blur-xl animate-pulse" />
            <div className="absolute left-[38%] top-[27%] h-28 w-32 rounded-full bg-white/65 blur-xl animate-pulse" />
            <div className="absolute left-[52%] top-[38%] h-24 w-28 rounded-full bg-white/55 blur-xl animate-pulse" />
            {Array.from({ length: 30 }, (_, i) => <span key={i} className="absolute rounded-full bg-white/80 blur-[3px] shadow-[0_0_24px_rgba(255,255,255,.9)]" style={{ width: `${30 + (i % 4) * 12}px`, height: `${24 + (i % 3) * 10}px`, left: `${12 + (i * 29) % 78}%`, top: `${18 + (i * 19) % 62}%`, animation: "plant-mist 2.4s ease-out infinite", animationDelay: `${(i % 8) * -0.25}s` }} />)}
          </div>}
          <div className="absolute inset-0 transition-colors duration-700" style={{ backgroundColor: s.sunlight >= 75 ? "rgba(255,235,150,.14)" : s.sunlight <= 25 ? "rgba(12,20,42,.38)" : "transparent" }} />
        </div>
        <style>{`@keyframes plant-fall{from{transform:translateY(-12px);opacity:.15}to{transform:translateY(90px);opacity:1}}@keyframes plant-mist{0%{transform:translateY(12px) scale(.65);opacity:0}40%{opacity:.7}100%{transform:translateY(-22px) scale(1.35);opacity:0}}`}</style>
      </Stage>}
      {soilMode && <div className="rounded-2xl border border-amber-700/30 bg-gradient-to-b from-amber-50 to-amber-200 p-4 text-amber-950 space-y-3">
        <h3 className="font-semibold">🔎 Soil workshop — get your hands dirty!</h3>
        <p className="text-sm">Add fertilizer, then drag your finger or mouse back and forth across the soil to mix it in. Tapping won't count as mixing.</p>
        <div
          className="relative h-48 select-none touch-none overflow-hidden rounded-2xl border-2 border-amber-900/40 bg-gradient-to-b from-[#5a3827] via-[#795039] to-[#9b6b45] shadow-inner"
          onPointerDown={(e) => { if (!fertilizerAdded) return; e.currentTarget.setPointerCapture(e.pointerId); setMixing(true); lastMixPoint.current = { x: e.clientX, y: e.clientY }; }}
          onPointerMove={(e) => { if (!mixing || !lastMixPoint.current) return; const dx = e.clientX - lastMixPoint.current.x; const dy = e.clientY - lastMixPoint.current.y; const distance = Math.hypot(dx, dy); if (distance > 12) { setMixProgress(v => Math.min(100, v + Math.min(7, distance / 9))); lastMixPoint.current = { x: e.clientX, y: e.clientY }; } }}
          onPointerUp={() => { setMixing(false); lastMixPoint.current = null; }}
          onPointerCancel={() => { setMixing(false); lastMixPoint.current = null; }}
        >
          <div className="absolute inset-x-0 bottom-0 h-2/3 rounded-t-[45%] bg-gradient-to-b from-[#9a6a43]/70 to-[#4d3024]/80 pointer-events-none" />
          {Array.from({length: fertilizerAdded}, (_, i) => <span key={i} className="absolute h-3 w-3 rounded-full border border-lime-100 bg-lime-300 shadow-[0_0_8px_rgba(190,242,100,.6)] pointer-events-none" style={{left:`${8 + ((i * 31) % 84)}%`,top:`${30 + ((i * 17) % 55)}%`}} />)}
          <div className="absolute inset-x-0 top-3 text-center text-xs font-bold text-amber-50 drop-shadow">{!fertilizerAdded ? "Sprinkle fertilizer first" : mixing ? "Keep stirring… ↔" : mixProgress >= 100 ? "Beautifully mixed!" : "DRAG HERE ↔ TO MIX"}</div>
          <div className="absolute bottom-3 left-3 right-3 h-2 overflow-hidden rounded-full bg-black/30"><div className="h-full rounded-full bg-lime-300 transition-[width] duration-150" style={{width:`${mixProgress}%`}} /></div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => setFertilizerAdded(v => Math.min(12, v + 3))} disabled={fertilizerAdded >= 12}>＋ Sprinkle fertilizer</Button>
          <Button disabled={!fertilizerAdded || mixProgress < 100 || !can("feed",120000)} onClick={() => { setS(v => ({...v, health: Math.min(100, v.health + 8), growth: Math.min(1, (v.growth ?? 0.12) + 0.18), feed: now})); setSoilMode(false); setFertilizerAdded(0); setMixProgress(0); setMessage("You mixed the fertilizer into the soil. Your plant has food to grow stronger!"); }}>Finish feeding</Button>
          <Button variant="ghost" onClick={() => { setSoilMode(false); setFertilizerAdded(0); setMixProgress(0); }}>Back to room</Button>
        </div>
        <p className="text-xs">Mixing progress: {Math.round(mixProgress)}% · Use a continuous back-and-forth motion to blend the fertilizer into the soil.</p>
      </div>}
      {!soilMode && <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        <Button onClick={() => act("water")} disabled={!can("water", 45000)}><Droplets className="w-4 h-4 mr-1" />Water</Button>
        <Button onClick={() => act("mist")} disabled={!can("mist", 20000)}><Wind className="w-4 h-4 mr-1" />Mist</Button>
        <Button onClick={() => act("sun")}><Sun className="w-4 h-4 mr-1" />More light</Button>
        <Button onClick={() => act("dim")}><Moon className="w-4 h-4 mr-1" />Less light</Button>
        <Button onClick={() => { setSpotMode(v => !v); setMessage(spotMode ? "Back to caring for your plant." : "Choose a spot below to move your plant."); }}><MapPin className="w-4 h-4 mr-1" />Change spot</Button>
        <Button onClick={() => { setSoilMode(true); setMessage("Zoomed into the soil! Sprinkle fertilizer, mix it in, then finish feeding."); }} disabled={!can("feed", 120000)}><Leaf className="w-4 h-4 mr-1" />Feed</Button>
      </div>}
      {spotMode && !soilMode && <div className="relative z-30 rounded-2xl border-2 border-emerald-600 bg-gradient-to-br from-emerald-50 to-sky-100 p-3 text-slate-800 shadow-lg space-y-2"><h3 className="font-semibold">Where should your plant live?</h3><div className="grid grid-cols-2 sm:grid-cols-4 gap-2">{[{x:0.28,key:"sunny",label:"Sunny window",emoji:"☀️"},{x:0.45,key:"bookshelf",label:"Bookshelf",emoji:"📚"},{x:0.64,key:"stand",label:"Plant stand",emoji:"🪴"},{x:0.76,key:"cozy",label:"Cozy corner",emoji:"🪟"}].map(spot => <Button key={spot.label} variant="secondary" onClick={() => { const next = { ...stateRef.current, potX: spot.x, spot: spot.key as Save["spot"], angle: 0 }; potXRef.current = spot.x; stateRef.current = next; setS(next); setSpotMode(false); setMessage(`Moved to: ${spot.label}. The room should change now.`); }}>{spot.emoji} {spot.label}</Button>)}</div></div>}
      <div className="rounded-xl border border-border p-3 text-sm"><span className="font-semibold">Current spot: </span>{({sunny:"Sunny window",bookshelf:"Bookshelf",stand:"Plant stand",cozy:"Cozy corner"} as Record<string,string>)[s.spot ?? ((s.potX ?? 0.5) < 0.36 ? "sunny" : (s.potX ?? 0.5) < 0.55 ? "bookshelf" : (s.potX ?? 0.5) < 0.70 ? "stand" : "cozy")]}<div className="mt-1">{message}</div></div>
      <Hint>Your plant begins as a tiny sprout and grows with watering and time. More light brightens the room; Less light dims it. Change spot lets you choose a new home for your plant. Feed opens a soil workshop where you must drag back and forth to mix the fertilizer yourself.</Hint>
    </div>
  );
}
