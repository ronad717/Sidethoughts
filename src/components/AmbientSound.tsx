import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { CloudRain, Waves, Music2, VolumeX } from "lucide-react";

type Mode = "off" | "rain" | "white" | "lofi";

// All sound here is generated on the fly with the Web Audio API — filtered noise for
// rain/white-noise, and a couple of slow detuned oscillators for a lo-fi-ish pad — rather than
// shipping or hotlinking actual audio files.
export function AmbientSound() {
  const [mode, setMode] = useState<Mode>("off");
  const ctxRef = useRef<AudioContext | null>(null);
  const nodesRef = useRef<{ stop: () => void } | null>(null);

  useEffect(() => {
    nodesRef.current?.stop();
    nodesRef.current = null;
    if (mode === "off") return;

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = ctxRef.current ?? new AudioCtx();
    ctxRef.current = ctx;
    if (ctx.state === "suspended") void ctx.resume();

    const master = ctx.createGain();
    master.gain.value = 0.18;
    master.connect(ctx.destination);

    if (mode === "rain" || mode === "white") {
      const bufferSize = 2 * ctx.sampleRate;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        // Brown-ish noise (integrated white noise) sounds much more like rain/rumble than raw
        // white noise, which reads as harsh static.
        lastOut = (lastOut + 0.02 * white) / 1.02;
        data[i] = lastOut * 3.5;
      }
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = mode === "rain" ? "highpass" : "lowpass";
      filter.frequency.value = mode === "rain" ? 700 : 4000;
      source.connect(filter).connect(master);
      source.start();
      nodesRef.current = { stop: () => { source.stop(); source.disconnect(); filter.disconnect(); master.disconnect(); } };
    } else {
      // lofi: two slow, gently detuned sine pads a fifth apart, with a slow tremolo — enough
      // to feel like ambient music without needing an actual audio file.
      const oscA = ctx.createOscillator(); oscA.type = "sine"; oscA.frequency.value = 110;
      const oscB = ctx.createOscillator(); oscB.type = "sine"; oscB.frequency.value = 110 * 1.5;
      const tremolo = ctx.createOscillator(); tremolo.frequency.value = 0.15;
      const tremoloGain = ctx.createGain(); tremoloGain.gain.value = 0.06;
      tremolo.connect(tremoloGain).connect(master.gain);
      const padGain = ctx.createGain(); padGain.gain.value = 0.5;
      oscA.connect(padGain); oscB.connect(padGain); padGain.connect(master);
      oscA.start(); oscB.start(); tremolo.start();
      nodesRef.current = {
        stop: () => { oscA.stop(); oscB.stop(); tremolo.stop(); oscA.disconnect(); oscB.disconnect(); tremolo.disconnect(); tremoloGain.disconnect(); padGain.disconnect(); master.disconnect(); },
      };
    }

    return () => { nodesRef.current?.stop(); nodesRef.current = null; };
  }, [mode]);

  // Stop everything when the component using this unmounts (e.g. Quiet Space closed).
  useEffect(() => () => { nodesRef.current?.stop(); }, []);

  const options: { id: Mode; label: string; icon: typeof CloudRain }[] = [
    { id: "off", label: "Off", icon: VolumeX },
    { id: "rain", label: "Rain", icon: CloudRain },
    { id: "white", label: "White noise", icon: Waves },
    { id: "lofi", label: "Lo-fi pad", icon: Music2 },
  ];

  return (
    <div className="flex items-center gap-1">
      {options.map((o) => (
        <Button
          key={o.id}
          size="sm"
          variant={mode === o.id ? "default" : "ghost"}
          onClick={() => setMode(o.id)}
          className="h-7 px-2 text-xs gap-1"
          aria-pressed={mode === o.id}
        >
          <o.icon className="w-3.5 h-3.5"/>{o.label}
        </Button>
      ))}
    </div>
  );
}
