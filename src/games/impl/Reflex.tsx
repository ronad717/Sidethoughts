import { useRef, useState } from "react";
import { HUD, Hint, Overlay, P, Stage, useBest, useGameCanvas } from "../kit";

const ROUNDS = 10;

export default function Reflex() {
  const [best, submitBest] = useBest("reflex");
  const [score, setScore] = useState(0);
  const [dead, setDead] = useState(false);
  const [round, setRound] = useState(0);
  const [times, setTimes] = useState<number[]>([]);

  const ref = useGameCanvas(({ canvas, ctx, onFrame, on }) => {
    let phase: "waiting" | "armed" | "go" | "result" | "early" = "waiting";
    let waitFor = 0.8 + Math.random() * 1.6;
    let elapsed = 0;
    let goAt = 0;
    let reactionMs = 0;
    let roundIndex = 0;
    let resultTimer = 0;
    let over = false;
    let pulse = 0;
    // Tracked locally, not just via React state — state updates from inside this closure would
    // otherwise be stale by the time the final average is computed (the closure captures
    // `times` from the render that created it, not from the setTimes calls made during play).
    const localTimes: number[] = [];

    const tap = () => {
      if (over) return;
      if (phase === "waiting" || phase === "armed") {
        // Tapped before the ring turned green — that's a miss for this round.
        phase = "early";
        resultTimer = 0.9;
        return;
      }
      if (phase === "go") {
        reactionMs = Math.round((elapsed - goAt) * 1000);
        localTimes.push(reactionMs);
        setTimes((t) => [...t, reactionMs]);
        setScore((s) => s + Math.max(10, 500 - reactionMs));
        phase = "result";
        resultTimer = 0.7;
      }
    };

    on(canvas, "pointerdown", tap);
    on(window, "keydown", (e: KeyboardEvent) => { if (e.key === " ") { e.preventDefault(); tap(); } });

    onFrame((dt, w, h) => {
      if (!over) {
        elapsed += dt;
        pulse += dt;
        if (phase === "waiting" && elapsed >= waitFor * 0.4) phase = "armed";
        if ((phase === "armed") && elapsed >= waitFor) { phase = "go"; goAt = elapsed; }
        if (phase === "result" || phase === "early") {
          resultTimer -= dt;
          if (resultTimer <= 0) {
            roundIndex++;
            if (roundIndex >= ROUNDS) {
              over = true;
              setDead(true);
              const avg = localTimes.length ? Math.round(localTimes.reduce((a, b) => a + b, 0) / localTimes.length) : 999;
              submitBest(Math.max(0, 2000 - avg));
            } else {
              phase = "waiting";
              elapsed = 0;
              waitFor = 0.8 + Math.random() * 1.6;
            }
          }
        }
      }

      ctx.fillStyle = P.bg;
      ctx.fillRect(0, 0, w, h);

      const cx = w / 2, cy = h / 2;
      const baseR = Math.min(w, h) * 0.22;
      const ringColor = phase === "go" ? P.green : phase === "early" ? P.red : P.dim;
      const scale = phase === "go" ? 1 + Math.sin(pulse * 10) * 0.03 : 1;

      ctx.strokeStyle = ringColor;
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(cx, cy, baseR * scale, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = ringColor;
      ctx.font = `bold ${Math.round(baseR * 0.34)}px system-ui`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      let label = "wait...";
      if (phase === "go") label = "TAP!";
      else if (phase === "result") label = `${reactionMs}ms`;
      else if (phase === "early") label = "too soon!";
      ctx.fillText(label, cx, cy);

      ctx.fillStyle = P.ink;
      ctx.font = "14px system-ui";
      ctx.fillText(`Round ${Math.min(roundIndex + 1, ROUNDS)} / ${ROUNDS}`, cx, h * 0.14);
    });
  }, [round]);

  const avg = times.length ? Math.round(times.reduce((a, b) => a + b, 0) / times.length) : null;

  return (
    <div>
      <HUD
        score={score}
        best={best}
        extra={avg != null ? <span className="rounded-full bg-secondary px-3 py-1 text-secondary-foreground">Avg <b className="text-foreground">{avg}ms</b></span> : undefined}
        onRestart={() => { setDead(false); setScore(0); setTimes([]); setRound((r) => r + 1); }}
      />
      <Stage canvasRef={ref}>
        {dead && (
          <Overlay
            title="Round complete"
            sub={avg != null ? `Average reaction: ${avg}ms` : ""}
            action="Try again"
            onAction={() => { setDead(false); setScore(0); setTimes([]); setRound((r) => r + 1); }}
          />
        )}
      </Stage>
      <Hint>Wait for the ring to turn green, then tap or press Space as fast as you can. Tapping early resets that round.</Hint>
    </div>
  );
}
