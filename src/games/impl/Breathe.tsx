import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Hint } from "../kit";

const PHASES = [
  { label: "Breathe in", secs: 4, scale: 1 },
  { label: "Hold", secs: 4, scale: 1 },
  { label: "Breathe out", secs: 6, scale: 0.55 },
  { label: "Rest", secs: 2, scale: 0.55 },
];

export default function Breathe() {
  const [running, setRunning] = useState(false);
  const [phase, setPhase] = useState(0);
  const [left, setLeft] = useState(PHASES[0]!.secs);
  const [cycles, setCycles] = useState(0);
  const phaseRef = useRef(0);

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      setLeft((l) => {
        if (l > 1) return l - 1;
        const nextIndex = (phaseRef.current + 1) % PHASES.length;
        phaseRef.current = nextIndex;
        setPhase(nextIndex);
        if (nextIndex === 0) setCycles((c) => c + 1);
        return PHASES[nextIndex]!.secs;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [running]);

  const current = PHASES[phase]!;

  return (
    <div>
      <div className="relative w-full aspect-[3/4] sm:aspect-[4/3] overflow-hidden rounded-2xl border border-border bg-card grid place-items-center">
        <div className="absolute inset-0 bg-gradient-to-b from-primary/10 to-transparent" />
        <div className="relative text-center">
          <div
            className="mx-auto grid place-items-center rounded-full border border-primary/40 bg-primary/10"
            style={{
              width: 200,
              height: 200,
              transform: `scale(${running ? current.scale : 0.8})`,
              transition: `transform ${current.secs}s ease-in-out`,
            }}
          >
            <span className="text-3xl font-semibold text-foreground">{running ? left : "•"}</span>
          </div>
          <p className="mt-6 text-xl font-semibold text-foreground">{running ? current.label : "Ready when you are"}</p>
          <p className="mt-1 text-sm text-muted-foreground">{cycles} round{cycles === 1 ? "" : "s"} completed</p>
        </div>
      </div>

      <div className="mt-4 flex justify-center gap-3">
        <Button size="lg" onClick={() => setRunning((r) => !r)}>{running ? "Pause" : "Start"}</Button>
        <Button
          size="lg"
          variant="secondary"
          onClick={() => { setRunning(false); phaseRef.current = 0; setPhase(0); setLeft(PHASES[0]!.secs); setCycles(0); }}
        >
          Reset
        </Button>
      </div>

      <Hint>Follow the circle: in for 4, hold for 4, out for 6. Three rounds is usually enough to settle.</Hint>
    </div>
  );
}