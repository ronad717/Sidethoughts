import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Hint, Stage, useGameCanvas } from "../kit";

type Star = { x: number; y: number; r: number; name: string };

type Link = [number, number];

export default function Stars() {
  const [linkCount, setLinkCount] = useState(0);
  const [selected, setSelected] = useState(-1);
  const starsRef = useRef<Star[]>([]);
  const linksRef = useRef<Link[]>([]);
  const selectedRef = useRef(-1);

  const ref = useGameCanvas(({ canvas, ctx, onFrame, on }) => {
    const names = ["Wren", "Lantern", "Fox", "River", "Sail", "Cedar", "Hearth", "Dawn", "Meadow", "North"];

    on(canvas, "pointerdown", (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      let best = -1;
      let distance = 34;
      starsRef.current.forEach((star, i) => {
        const d = Math.hypot(x - star.x, y - star.y);
        if (d < distance) { distance = d; best = i; }
      });
      if (best < 0) return;

      const previous = selectedRef.current;
      if (previous >= 0 && previous !== best) {
        linksRef.current.push([previous, best]);
        setLinkCount(linksRef.current.length);
      }
      selectedRef.current = best;
      setSelected(best);
    });

    onFrame((_dt, w, h) => {
      // Generate the star field once for this canvas size. Clicking a star never
      // remounts the canvas and never regenerates, scrolls, or changes the sky.
      if (!starsRef.current.length) {
        starsRef.current = Array.from({ length: 55 }, (_, i) => ({
          x: 20 + Math.random() * Math.max(1, w - 40),
          y: 35 + Math.random() * h * 0.52,
          r: 1 + Math.random() * 2.2,
          name: names[i % names.length],
        }));
      }

      ctx.clearRect(0, 0, w, h);
      const gradient = ctx.createLinearGradient(0, 0, 0, h);
      gradient.addColorStop(0, "#050814");
      gradient.addColorStop(0.7, "#101e35");
      gradient.addColorStop(1, "#172b32");
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, w, h);

      // Completely static moon and horizon.
      ctx.fillStyle = "#d9e4e7";
      ctx.beginPath(); ctx.arc(w * 0.78, h * 0.18, 38, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#0b1422";
      ctx.beginPath(); ctx.arc(w * 0.765, h * 0.165, 33, 0, Math.PI * 2); ctx.fill();

      ctx.fillStyle = "#172d35";
      ctx.beginPath();
      ctx.moveTo(0, h * 0.76); ctx.lineTo(w * 0.18, h * 0.57); ctx.lineTo(w * 0.36, h * 0.72);
      ctx.lineTo(w * 0.56, h * 0.55); ctx.lineTo(w * 0.78, h * 0.69); ctx.lineTo(w, h * 0.58);
      ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.fill();

      linksRef.current.forEach(([a, b]) => {
        const A = starsRef.current[a], B = starsRef.current[b];
        if (!A || !B) return;
        ctx.strokeStyle = "rgba(178,220,255,.55)";
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.stroke();
      });

      starsRef.current.forEach((star, i) => {
        const isSelected = i === selectedRef.current;
        ctx.fillStyle = isSelected ? "#ffd36e" : "#f6faff";
        ctx.beginPath(); ctx.arc(star.x, star.y, star.r + (isSelected ? 3 : 0), 0, Math.PI * 2); ctx.fill();
        if (isSelected) {
          ctx.fillStyle = "#fff0b5"; ctx.font = "12px system-ui";
          ctx.fillText(star.name, star.x + 9, star.y - 8);
        }
      });
    });
  }, []);

  const clear = () => { linksRef.current = []; setLinkCount(0); };
  const release = () => { selectedRef.current = -1; setSelected(-1); };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2 text-xs">
        <span className="rounded-full bg-secondary px-3 py-1">Constellation lines <b>{linkCount}</b></span>
        <span className="rounded-full bg-secondary px-3 py-1">Static sky</span>
      </div>
      <Stage canvasRef={ref} ratio="aspect-[4/3]" />
      <div className="flex gap-2">
        <Button variant="outline" onClick={clear}>Clear constellations</Button>
        <Button variant="outline" onClick={release}>Release star</Button>
      </div>
      <Hint>Tap stars to connect them. The night sky stays fixed — selecting a star never changes the scene.</Hint>
    </div>
  );
}
