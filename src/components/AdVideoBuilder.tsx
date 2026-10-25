import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Download, Play, Square, RotateCcw } from "lucide-react";
import { toast } from "sonner";

type Scene = { title: string; visual: string; camera: string; audio: string; caption: string; text: string };
type AdPlan = { hook: string; scenes: Scene[]; caption: string; hashtags: string[] };

const WIDTH = 720;
const HEIGHT = 1280;
const DURATION = 15000;

function wrapText(ctx: CanvasRenderingContext2D, value: string, maxWidth: number) {
  const words = value.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const test = line ? line + " " + word : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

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

  useEffect(() => () => {
    if (animationRef.current !== null) cancelAnimationFrame(animationRef.current);
    if (videoUrl) URL.revokeObjectURL(videoUrl);
  }, [videoUrl]);

  function paint(time: number, animate: boolean) {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const t = Math.max(0, Math.min(DURATION, time));
    const sceneIndex = Math.min(plan.scenes.length - 1, Math.floor(t / (DURATION / plan.scenes.length)));
    const scene = plan.scenes[sceneIndex];
    const local = (t % (DURATION / plan.scenes.length)) / (DURATION / plan.scenes.length);
    const fade = Math.min(1, local * 5, (1 - local) * 5);
    const eased = 1 - Math.pow(1 - Math.max(0, Math.min(1, local)), 3);

    const bg = ctx.createLinearGradient(0, 0, WIDTH, HEIGHT);
    bg.addColorStop(0, "#11121b");
    bg.addColorStop(0.55, "#202034");
    bg.addColorStop(1, "#101018");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    ctx.globalAlpha = 0.22;
    ctx.fillStyle = "#8b7cff";
    ctx.beginPath();
    ctx.arc(570 + Math.sin(t / 1200) * 24, 240, 160 + Math.sin(t / 900) * 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#68d7c5";
    ctx.beginPath();
    ctx.arc(110, 900 + Math.cos(t / 1400) * 20, 190, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    ctx.fillStyle = "#b8b4ff";
    ctx.font = "600 22px system-ui, sans-serif";
    ctx.fillText("SIDETHOUGHTS", 56, 84);
    ctx.fillStyle = "#9a9ab0";
    ctx.font = "16px system-ui, sans-serif";
    ctx.fillText("A quieter corner of the internet", 56, 114);

    // Abstract phone card: original motion graphics, not a fabricated screenshot of the website.
    const cardX = 64;
    const cardY = 210 + (animate ? (1 - eased) * 30 : 0);
    const cardW = WIDTH - 128;
    const cardH = 570;
    ctx.fillStyle = "rgba(8, 9, 17, 0.78)";
    roundedRect(ctx, cardX, cardY, cardW, cardH, 34);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.13)";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = "#77758e";
    ctx.beginPath();
    ctx.arc(cardX + 34, cardY + 38, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#d9d7e9";
    ctx.font = "500 18px system-ui, sans-serif";
    ctx.fillText("a thought, just for now", cardX + 56, cardY + 44);

    ctx.fillStyle = "#f5f3ff";
    ctx.font = "700 34px system-ui, sans-serif";
    const headline = scene?.text || plan.hook;
    const headlineLines = wrapText(ctx, headline, cardW - 76).slice(0, 5);
    headlineLines.forEach((line, i) => ctx.fillText(line, cardX + 38, cardY + 130 + i * 46));

    const quoteY = cardY + 390;
    ctx.fillStyle = "rgba(139,124,255,0.18)";
    roundedRect(ctx, cardX + 30, quoteY, cardW - 60, 92, 20);
    ctx.fill();
    ctx.fillStyle = "#c8c2ff";
    ctx.font = "500 19px system-ui, sans-serif";
    const captionLines = wrapText(ctx, scene?.caption || "You can put it into words.", cardW - 100).slice(0, 2);
    captionLines.forEach((line, i) => ctx.fillText(line, cardX + 50, quoteY + 37 + i * 27));

    ctx.fillStyle = "#d8d5e8";
    ctx.font = "500 21px system-ui, sans-serif";
    ctx.fillText("Somewhere to say it.", 64, 875);
    ctx.fillStyle = "#a7a4ba";
    ctx.font = "19px system-ui, sans-serif";
    ctx.fillText("No big speech required.", 64, 910);

    const ctaY = 1010;
    ctx.fillStyle = "#c5baff";
    roundedRect(ctx, 64, ctaY, WIDTH - 128, 84, 25);
    ctx.fill();
    ctx.fillStyle = "#171522";
    ctx.font = "700 25px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Find your corner on Sidethoughts", WIDTH / 2, ctaY + 51);
    ctx.textAlign = "left";

    ctx.fillStyle = "#77758e";
    ctx.font = "16px system-ui, sans-serif";
    ctx.fillText(platform + " • " + String(sceneIndex + 1).padStart(2, "0") + " / " + String(plan.scenes.length).padStart(2, "0"), 64, 1190);
    ctx.fillStyle = "rgba(255,255,255,0.15)";
    roundedRect(ctx, 64, 1210, WIDTH - 128, 5, 3);
    ctx.fill();
    ctx.fillStyle = "#b8b0ff";
    roundedRect(ctx, 64, 1210, (WIDTH - 128) * (t / DURATION), 5, 3);
    ctx.fill();

    // Subtle scene transition veil.
    ctx.globalAlpha = animate ? Math.max(0, 0.12 - fade * 0.12) : 0;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.globalAlpha = 1;
  }

  function stopAnimation() {
    if (animationRef.current !== null) cancelAnimationFrame(animationRef.current);
    animationRef.current = null;
    setPlaying(false);
    setRecording(false);
  }

  function play() {
    stopAnimation();
    setVideoUrl(null);
    startedAtRef.current = performance.now();
    setPlaying(true);
    const tick = (now: number) => {
      const elapsed = now - startedAtRef.current;
      paint(elapsed, true);
      setProgress(Math.min(100, elapsed / DURATION * 100));
      if (elapsed >= DURATION) {
        stopAnimation();
        paint(DURATION, false);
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
      toast.error("Video export isn't supported in this browser. Try a recent desktop browser.");
      return;
    }
    const stream = canvas.captureStream(30);
    const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9") ? "video/webm;codecs=vp9" : "video/webm";
    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(stream, { mimeType });
    } catch {
      toast.error("This browser cannot export the animation.");
      stream.getTracks().forEach((track) => track.stop());
      return;
    }
    chunksRef.current = [];
    recorder.ondataavailable = (event) => { if (event.data.size) chunksRef.current.push(event.data); };
    recorder.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: mimeType });
      setVideoUrl(URL.createObjectURL(blob));
      stream.getTracks().forEach((track) => track.stop());
      setRecording(false);
      toast.success("Your animated ad is ready to preview and download.");
    };
    recorderRef.current = recorder;
    setRecording(true);
    play();
    // play() starts a new timeline; recorder is attached before the first animation frame.
    recorder.start();
  }

  function reset() {
    stopAnimation();
    setProgress(0);
    paint(0, false);
  }

  useEffect(() => { paint(0, false); }, [plan, platform]);

  return <section className="rounded-xl border border-border p-3 sm:p-4 space-y-3">
    <div>
      <h4 className="font-semibold text-sm">Animated video maker</h4>
      <p className="text-xs text-muted-foreground mt-1">Builds a 15-second vertical motion-graphics ad from this plan. No paid video API required. This is a designed animation, not realistic AI footage.</p>
    </div>
    <canvas ref={canvasRef} width={WIDTH} height={HEIGHT} className="w-full max-w-[300px] mx-auto rounded-xl border border-border bg-black aspect-[9/16]" aria-label="Animated ad preview" />
    <div className="h-1.5 rounded-full bg-muted overflow-hidden"><div className="h-full bg-primary transition-[width]" style={{ width: progress + "%" }} /></div>
    <div className="flex flex-wrap gap-2">
      {!playing ? <Button onClick={play} disabled={recording}><Play className="w-4 h-4 mr-2" />Preview animation</Button> : <Button variant="destructive" onClick={() => { stopAnimation(); if (recorderRef.current?.state === "recording") recorderRef.current.stop(); }}><Square className="w-4 h-4 mr-2" />Stop preview</Button>}
      <Button variant="secondary" onClick={createVideo} disabled={playing || recording}><Download className="w-4 h-4 mr-2" />Create downloadable video</Button>
      <Button variant="ghost" onClick={reset}><RotateCcw className="w-4 h-4 mr-2" />Reset</Button>
    </div>
    {recording && <p className="text-xs text-muted-foreground">Recording the animation in real time. Keep this panel open until it finishes (15 seconds).</p>}
    {videoUrl && <div className="space-y-2"><video src={videoUrl} controls playsInline className="w-full max-w-[300px] rounded-xl mx-auto" /><a href={videoUrl} download="sidethoughts-animated-ad.webm" className="inline-flex text-sm text-primary underline"><Download className="w-4 h-4 mr-2" />Download video (.webm)</a><p className="text-xs text-muted-foreground">WebM is supported by modern browsers and editing apps. If you specifically need MP4, convert the downloaded file in a video editor.</p></div>}
  </section>;
}
