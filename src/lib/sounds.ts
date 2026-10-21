// Lightweight WebAudio notification tones — configurable volume.
const KEY = "sv-sound-enabled";
const VOLUME_KEY = "sv-sound-volume";

export function soundEnabled(): boolean {
  if (typeof window === "undefined") return false;
  return localStorage.getItem(KEY) !== "off";
}

export function setSoundEnabled(on: boolean) {
  if (typeof window === "undefined") return;
  localStorage.setItem(KEY, on ? "on" : "off");
}

export function soundVolume(): number {
  if (typeof window === "undefined") return 0.35;
  const stored = localStorage.getItem(VOLUME_KEY);
  // Bug: Number(null) is 0, which is a *finite* number — so before this fix, anyone who'd
  // never touched the volume slider silently got a near-inaudible 0.02 gain instead of the
  // intended default, because the "nothing saved yet" case fell through the Number.isFinite
  // check as if 0 had been explicitly chosen. Checking for a stored value first, and raising
  // the default itself, is what actually makes notifications louder out of the box.
  if (stored === null) return 0.82;
  const raw = Number(stored);
  return Number.isFinite(raw) ? Math.min(1, Math.max(0.02, raw)) : 0.82;
}

export function setSoundVolume(value: number) {
  if (typeof window === "undefined") return;
  localStorage.setItem(VOLUME_KEY, String(Math.min(1, Math.max(0.02, value))));
}

let ctx: AudioContext | null = null;
function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!ctx) ctx = new Ctor();
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

export function primeAudio() {
  if (typeof window === "undefined") return;
  const unlock = () => { audio(); window.removeEventListener("pointerdown", unlock); window.removeEventListener("keydown", unlock); };
  window.addEventListener("pointerdown", unlock, { once: true });
  window.addEventListener("keydown", unlock, { once: true });
}

function tone(freqs: number[], dur = 0.14, gain = soundVolume()) {
  if (!soundEnabled()) return;
  const ac = audio();
  if (!ac) return;
  const safeGain = Math.min(1, Math.max(0.01, gain));
  freqs.forEach((f, i) => {
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = "sine";
    osc.frequency.value = f;
    const start = ac.currentTime + i * dur * 0.85;
    g.gain.setValueAtTime(0, start);
    g.gain.linearRampToValueAtTime(safeGain, start + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(g).connect(ac.destination);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  });
}

export type SoundKind = "dm" | "friend" | "mod" | "alert";

export function playSound(kind: SoundKind) {
  switch (kind) {
    case "dm": tone([784, 1046], 0.14, soundVolume()); break;
    case "friend": tone([659, 880], 0.14, soundVolume()); break;
    case "mod": tone([523, 659, 784], 0.14, soundVolume()); break;
    case "alert": tone([880, 660], 0.18, soundVolume()); break;
  }
}
