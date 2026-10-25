import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Download, Play, Square, RotateCcw } from "lucide-react";
import { toast } from "sonner";

type Scene = { title: string; visual: string; camera: string; audio: string; caption: string; text: string };
type AdPlan = { hook: string; scenes: Scene[]; caption: string; hashtags: string[] };
type Style = "Cinematic science" | "Cosmic mystery" | "Dreamlike thoughts";
const WIDTH = 720, HEIGHT = 1280, DURATION = 18000;
const STYLES: Style[] = ["Cinematic science", "Cosmic mystery", "Dreamlike thoughts"];

function wrapText(ctx: CanvasRenderingContext2D, value: string, maxWidth: number) {
  const lines: string[] = []; let line = "";
  for (const word of value.split(/\\s+/)) {
    const test = line ? line + " " + word : word;
    if (ctx.measureText(test).width > maxWidth && line) { lines.push(line); line = word; } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}
function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
}
function hash(n: number) { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); }
function ease(v: number) { const x = Math.max(0, Math.min(1, v)); return x * x * (3 - 2 * x); }

export function AdVideoBuilder({ plan, platform }: { plan: AdPlan; platform: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animationRef = useRef<number | null>(null);
  const startedAtRef = useRef(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const [playing, setPlaying] = useState(false);
  const [recording, setRecording] = useState(false);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [style, setStyle] = useState<Style>("Cinematic science");

  useEffect(() => () => {
    if (animationRef.current !== null) cancelAnimationFrame(animationRef.current);
    if (videoUrl) URL.revokeObjectURL(videoUrl);
  }, [videoUrl]);

  function paint(time: number, animate: boolean) {
    const canvas = canvasRef.current, ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const t = Math.max(0, Math.min(DURATION, time));
    const count = Math.max(1, plan.scenes.length);
    const segment = DURATION / count;
    const sceneIndex = Math.min(count - 1, Math.floor(t / segment));
    const scene = plan.scenes[sceneIndex];
    const local = (t - sceneIndex * segment) / segment;
    const fadeIn = ease(local / 0.18);
    const fadeOut = ease((1 - local) / 0.18);
    const alpha = animate ? Math.min(fadeIn, fadeOut) : 1;
    const drift = animate ? local : 0;
    const isCosmic = style === "Cosmic mystery";
    const isDream = style === "Dreamlike thoughts";
    const colors = isCosmic
      ? ["#030611", "#101a36", "#392b56"]
      : isDream ? ["#080b14", "#22253d", "#49364b"] : ["#05080e", "#132238", "#3a3048"];

    const bg = ctx.createLinearGradient(0, 0, WIDTH * (0.3 + drift), HEIGHT);
    bg.addColorStop(0, colors[0]); bg.addColorStop(0.52, colors[1]); bg.addColorStop(1, colors[2]);
    ctx.fillStyle = bg; ctx.fillRect(0, 0, WIDTH, HEIGHT);

    // A layered, procedural atmosphere: stars, dust and distant light, not a stock card.
    const glow = ctx.createRadialGradient(360 + Math.sin(t / 2400) * 75, 365, 5, 360, 365, 520);
    glow.addColorStop(0, isDream ? "rgba(216,143,179,.22)" : "rgba(111,167,224,.23)");
    glow.addColorStop(1, "rgba(8,12,28,0)");
    ctx.fillStyle = glow; ctx.fillRect(0, 0, WIDTH, 850);

    for (let i = 0; i < 125; i++) {
      const x = hash(i + 8) * WIDTH;
      const y = (hash(i + 41) * 850 + (animate ? (t * (8 + hash(i) * 18) / 1000) : 0)) % 850;
      const r = 0.7 + hash(i + 3) * 2.1;
      ctx.globalAlpha = 0.2 + hash(i + 12) * 0.65;
      ctx.fillStyle = i % 7 === 0 ? "#d8c6ff" : "#e8f1ff";
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Oversized celestial subject shifts slightly with the camera move.
    const cx = isCosmic ? 470 : 515, cy = 300 - (animate ? local * 24 : 0);
    const radius = isDream ? 116 : 145;
    const orb = ctx.createRadialGradient(cx - radius * .34, cy - radius * .4, 3, cx, cy, radius * 1.2);
    orb.addColorStop(0, isDream ? "#f4c9d8" : "#f6e9d2");
    orb.addColorStop(.55, isCosmic ? "#c6c8f2" : "#d4d9ed");
    orb.addColorStop(1, "rgba(135,159,201,0)");
    ctx.globalAlpha = .9; ctx.fillStyle = orb; ctx.beginPath(); ctx.arc(cx, cy, radius * 1.35, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
    ctx.strokeStyle = "rgba(222,230,255,.18)"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(cx, cy, radius * 1.55, radius * .42, -.2, 0, Math.PI * 2); ctx.stroke();

    // Distant ridgelines create scale and a cinematic horizon.
    for (let layer = 0; layer < 4; layer++) {
      const base = 690 + layer * 92;
      ctx.beginPath(); ctx.moveTo(0, HEIGHT);
      for (let x = 0; x <= WIDTH; x += 12) {
        const wave = Math.sin(x * (.008 + layer * .002) + layer * 2.1) * (46 + layer * 10)
          + Math.sin(x * .021 + layer) * 18;
        ctx.lineTo(x, base - wave + (animate ? Math.sin(t / 2300 + layer) * 12 : 0));
      }
      ctx.lineTo(WIDTH, HEIGHT); ctx.closePath();
      ctx.fillStyle = ["rgba(12,20,37,.36)", "rgba(10,17,31,.58)", "rgba(7,11,21,.8)", "#05070d"][layer];
      ctx.fill();
    }

    // Atmospheric beams and drifting motes.
    ctx.save(); ctx.globalCompositeOperation = "screen"; ctx.globalAlpha = .1;
    for (let i = 0; i < 7; i++) {
      ctx.fillStyle = isDream ? "#d89cbf" : "#8fc9ed";
      ctx.beginPath(); ctx.moveTo(280 + i * 28, 390); ctx.lineTo(300 + i * 48, 870); ctx.lineTo(320 + i * 38, 870); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    for (let i = 0; i < 28; i++) {
      const x = (hash(i + 200) * WIDTH + (animate ? t * (i % 3 + 1) / 110 : 0)) % WIDTH;
      const y = 520 + hash(i + 300) * 470;
      ctx.globalAlpha = .14 + hash(i + 400) * .25; ctx.fillStyle = "#d9e7ff";
      ctx.beginPath(); ctx.arc(x, y, 1 + hash(i + 500) * 2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Editorial typography: large, high-contrast, clean and deliberately restrained.
    const vignette = ctx.createRadialGradient(WIDTH / 2, HEIGHT / 2, 160, WIDTH / 2, HEIGHT / 2, 780);
    vignette.addColorStop(0, "rgba(0,0,0,0)"); vignette.addColorStop(1, "rgba(0,0,0,.48)");
    ctx.fillStyle = vignette; ctx.fillRect(0, 0, WIDTH, HEIGHT);
    const topFade = ctx.createLinearGradient(0, 720, 0, 1080);
    topFade.addColorStop(0, "rgba(3,5,12,0)"); topFade.addColorStop(1, "rgba(3,5,12,.94)");
    ctx.fillStyle = topFade; ctx.fillRect(0, 690, WIDTH, 390);

    ctx.fillStyle = "rgba(226,233,249,.75)"; ctx.font = "600 17px system-ui, sans-serif";
    ctx.fillText(isCosmic ? "A QUESTION ABOUT THE UNIVERSE" : isDream ? "A THOUGHT WORTH KEEPING" : "SCIENCE • CURIOSITY • WONDER", 48, 78);
    ctx.fillStyle = "rgba(226,233,249,.38)"; ctx.fillRect(48, 100, 90, 2);

    const headline = (scene?.text || plan.hook || "What if everything changed?").replace(/\\s+/g, " ").trim();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = "#f6f3ed";
    const words = wrapText(ctx, headline, WIDTH - 96);
    const fontSize = words.length > 4 ? 42 : words.length > 2 ? 49 : 57;
    ctx.font = "700 " + fontSize + "px system-ui, sans-serif";
    const shown = words.slice(0, 5);
    const blockHeight = shown.length * (fontSize * 1.13);
    const startY = 850 - blockHeight / 2 + (animate ? (1 - fadeIn) * 34 : 0);
    shown.forEach((line, i) => ctx.fillText(line, 48, startY + i * fontSize * 1.13));

    const caption = scene?.caption || (sceneIndex === count - 1 ? "Follow the thought a little further." : "");
    if (caption) {
      ctx.fillStyle = "rgba(225,230,244,.8)"; ctx.font = "400 22px system-ui, sans-serif";
      const capLines = wrapText(ctx, caption, WIDTH - 100).slice(0, 2);
      capLines.forEach((line, i) => ctx.fillText(line, 50, Math.min(1000, startY + blockHeight + 42 + i * 30)));
    }

    // Branding is a quiet end-card detail, not a hard-sell banner.
    const isLast = sceneIndex === count - 1;
    ctx.fillStyle = "rgba(238,240,250,.76)"; ctx.font = "500 17px system-ui, sans-serif";
    ctx.fillText(isLast ? "A quieter corner of the internet  ·  Sidethoughts" : "ST / " + String(sceneIndex + 1).padStart(2, "0"), 48, 1168);
    ctx.fillStyle = "rgba(255,255,255,.25)"; roundRect(ctx, 48, 1200, WIDTH - 96, 2, 1); ctx.fill();
    ctx.fillStyle = "rgba(230,220,255,.9)"; roundRect(ctx, 48, 1200, (WIDTH - 96) * (t / DURATION), 2, 1); ctx.fill();
    ctx.globalAlpha = 1;
  }

  function stopAnimation() {
    if (animationRef.current !== null) cancelAnimationFrame(animationRef.current);
    animationRef.current = null; setPlaying(false);
  }
  function play() {
    stopAnimation(); setVideoUrl(null); startedAtRef.current = performance.now(); setPlaying(true);
    const tick = (now: number) => {
      const elapsed = now - startedAtRef.current;
      paint(elapsed, true); setProgress(Math.min(100, elapsed / DURATION * 100));
      if (elapsed >= DURATION) {
        animationRef.current = null; setPlaying(false); paint(DURATION, false);
        if (recorderRef.current?.state === "recording") recorderRef.current.stop();
        return;
      }
      animationRef.current = requestAnimationFrame(tick);
    };
    animationRef.current = requestAnimationFrame(tick);
  }
  function createVideo() {
    const canvas = canvasRef.current;
    if (!canvas || !("captureStream" in canvas) || !("MediaRecorder" in window)) {
      toast.error("Video export isn't supported in this browser. Try a recent version of Chrome or Edge."); return;
    }
    const stream = canvas.captureStream(30);
    const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9") ? "video/webm;codecs=vp9" : "video/webm";
    let recorder: MediaRecorder;
    try { recorder = new MediaRecorder(stream, { mimeType }); }
    catch {
      toast.error("This browser cannot export the animation."); stream.getTracks().forEach(track => track.stop()); return;
    }
    chunksRef.current = [];
    recorder.ondataavailable = event => { if (event.data.size) chunksRef.current.push(event.data); };
    recorder.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: mimeType });
      setVideoUrl(URL.createObjectURL(blob)); stream.getTracks().forEach(track => track.stop());
      setRecording(false); toast.success("Your cinematic animation is ready to preview and download.");
    };
    recorderRef.current = recorder;
    setRecording(true); play(); recorder.start();
  }
  function reset() {
    stopAnimation(); if (recorderRef.current?.state === "recording") recorderRef.current.stop();
    setProgress(0); paint(0, false);
  }
  useEffect(() => { paint(0, false); }, [plan, platform, style]);

  return <section className="rounded-xl border border-border p-3 sm:p-4 space-y-3">
    <div>
      <h4 className="font-semibold text-sm">Cinematic video maker</h4>
      <p className="text-xs text-muted-foreground mt-1">Creates an original animated 9:16 short with a moving celestial scene, atmospheric layers, drifting particles, eased transitions and editorial captions. It is free procedural motion graphics—not realistic AI-generated footage.</p>
    </div>
    <Select value={style} onValueChange={value => setStyle(value as Style)} disabled={playing || recording}>
      <SelectTrigger><SelectValue /></SelectTrigger>
      <SelectContent>{STYLES.map(item => <SelectItem key={item} value={item}>{item}</SelectItem>)}</SelectContent>
    </Select>
    <canvas ref={canvasRef} width={WIDTH} height={HEIGHT} className="w-full max-w-[300px] mx-auto rounded-xl border border-border bg-black aspect-[9/16]" aria-label="Cinematic animated video preview" />
    <div className="h-1.5 rounded-full bg-muted overflow-hidden"><div className="h-full bg-primary transition-[width]" style={{ width: progress + "%" }} /></div>
    <div className="flex flex-wrap gap-2">
      {!playing ? <Button onClick={play} disabled={recording}><Play className="w-4 h-4 mr-2" />Preview animation</Button> : <Button variant="destructive" onClick={() => { stopAnimation(); if (recorderRef.current?.state === "recording") recorderRef.current.stop(); }}><Square className="w-4 h-4 mr-2" />Stop preview</Button>}
      <Button variant="secondary" onClick={createVideo} disabled={playing || recording}><Download className="w-4 h-4 mr-2" />Create video</Button>
      <Button variant="ghost" onClick={reset}><RotateCcw className="w-4 h-4 mr-2" />Reset</Button>
    </div>
    {recording && <p className="text-xs text-muted-foreground">Rendering in real time for 18 seconds. Keep this panel open until it finishes.</p>}
    {videoUrl && <div className="space-y-2"><video src={videoUrl} controls playsInline className="w-full max-w-[300px] rounded-xl mx-auto" /><a href={videoUrl} download="sidethoughts-cinematic-short.webm" className="inline-flex text-sm text-primary underline"><Download className="w-4 h-4 mr-2" />Download video (.webm)</a><p className="text-xs text-muted-foreground">WebM works in modern browsers and many editors. Convert it to MP4 in a video editor if your platform requires MP4.</p></div>}
  </section>;
}
