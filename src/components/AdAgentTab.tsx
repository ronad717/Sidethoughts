import { useEffect, useRef, useState } from "react";
import { useSession } from "@/lib/session";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { Sparkles, Copy, Download, Circle, Square, Mic } from "lucide-react";
import { AdVideoBuilder } from "@/components/AdVideoBuilder";

type AdPlan = { hook: string; scenes: { title: string; visual: string; camera: string; audio: string; caption: string; text: string }[]; caption: string; hashtags: string[] };
const formats = ["POV / relatable", "Fast problem → solution", "Comment-reply style", "Mini storytime", "Screen-recording explainer"];

function localAdPlan(platform: string, format: string, goal: string, trend: string): AdPlan {
  const hook = format === "Comment-reply style"
    ? "someone asked where I go when I just need to get a thought out"
    : format === "Fast problem → solution"
      ? "when you have something to say but do not want a whole conversation"
      : "POV: you found a quiet corner of the internet that actually feels genuine";
  return {
    hook,
    scenes: [
      { title: "0–3s", visual: "Handheld front-camera clip in an ordinary room; start mid-sentence with no intro card.", text: hook },
      { title: "3–6s", visual: "Same room, quick cut to the creator looking at their phone; natural pause before speaking.", text: "I just wanted somewhere to write it without making it a whole thing." },
      { title: "6–9s", visual: "Real screen recording of the Sidethoughts site, slowly opening a room; no fake UI.", text: "I opened Sidethoughts, picked a room, and typed it out." },
      { title: "9–12s", visual: "Back to the creator; tiny smile or shrug, imperfect timing, normal room sound.", text: "That was honestly all I needed." },
      { title: "12–15s", visual: "Brief real-site screen recording with a small caption in the corner, then end naturally.", text: "If you need somewhere to say it, you can try Sidethoughts." },
    ],
    caption: `${goal}. Keep it casual and creator-made, not like a commercial.${trend ? ` Use the trend only as a pacing reference: ${trend}` : ""}`,
    hashtags: platform === "TikTok" ? ["#sidethoughts", "#pov", "#relatable"] : ["#sidethoughts", "#reels", "#relatable"],
  };
}

export function AdAgentTab() {
  const [platform, setPlatform] = useState<"TikTok" | "Instagram Reels">("TikTok");
  const [trend, setTrend] = useState("");
  const [format, setFormat] = useState(formats[0]);
  const [goal, setGoal] = useState("Get people to try Sidethoughts");
  const [plan, setPlan] = useState<AdPlan | null>(null);
  const [loading, setLoading] = useState(false);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [includeMic, setIncludeMic] = useState(true);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const tracksRef = useRef<MediaStreamTrack[]>([]);
  const chunksRef = useRef<Blob[]>([]);

  const { account } = useSession();
  async function generate() {
    setLoading(true); setVideoUrl(null);
    try {
      const response = await fetch("/api/creator/ad-agent", { method:"POST", headers:{"content-type":"application/json"}, body:JSON.stringify({ callerCode:account?.account_number, platform, format:format.replace("POV / relatable","POV").replace("Comment-reply style","Comment reply"), goal, trend }) });
      const data=await response.json().catch(()=>({}));
      if(!response.ok || !data?.ok || !data?.plan) throw new Error(data?.error || "The advertising agent could not create the campaign.");
      setPlan(data.plan as AdPlan);
      toast.success(data.ai ? "Creator-style ad ready." : "Creator-style ad ready in fallback mode.");
    } catch (e) {
      // Always leave the creator with a usable plan even if auth, API keys, or
      // the external AI service are unavailable.
      setPlan(localAdPlan(platform, format, goal, trend));
      toast.message("AI service unavailable — created a creator-style plan locally.");
    } finally { setLoading(false); }
  }

  useEffect(() => () => { if (videoUrl) URL.revokeObjectURL(videoUrl); }, [videoUrl]);

  async function startRecording() {
    if (!("mediaDevices" in navigator) || !navigator.mediaDevices.getDisplayMedia || !("MediaRecorder" in window)) {
      toast.error("Screen recording isn't supported in this browser.");
      return;
    }
    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: 30 } as MediaTrackConstraints,
        audio: true,
      });
      let micStream: MediaStream | null = null;
      let audioTracks = displayStream.getAudioTracks();
      if (includeMic) {
        try {
          micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
          const ctx = new AudioContext();
          const dest = ctx.createMediaStreamDestination();
          if (audioTracks.length) ctx.createMediaStreamSource(new MediaStream(audioTracks)).connect(dest);
          ctx.createMediaStreamSource(micStream).connect(dest);
          audioTracks = dest.stream.getAudioTracks();
        } catch {
          toast.message("Microphone unavailable — recording video only.");
        }
      }
      const combined = new MediaStream([...displayStream.getVideoTracks(), ...audioTracks]);
      tracksRef.current = [...displayStream.getTracks(), ...(micStream?.getTracks() ?? [])];

      const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus") ? "video/webm;codecs=vp9,opus" : "video/webm";
      const recorder = new MediaRecorder(combined, { mimeType: mime });
      chunksRef.current = [];
      recorder.ondataavailable = (e) => { if (e.data.size) chunksRef.current.push(e.data); };
      recorder.onstop = () => {
        setVideoUrl(URL.createObjectURL(new Blob(chunksRef.current, { type: "video/webm" })));
        tracksRef.current.forEach((tr) => tr.stop());
        setRecording(false);
        toast.success("Your real screen recording is ready.");
      };
      // If the person uses the browser's own "Stop sharing" control, end gracefully too.
      displayStream.getVideoTracks()[0]?.addEventListener("ended", () => { if (recorderRef.current?.state === "recording") recorderRef.current.stop(); });
      recorderRef.current = recorder;
      setVideoUrl(null);
      recorder.start();
      setRecording(true);
    } catch {
      toast.message("Recording was cancelled or blocked.");
    }
  }

  function stopRecording() {
    recorderRef.current?.stop();
  }

  async function copyPlan() { if (!plan) return; await navigator.clipboard.writeText([plan.hook, ...plan.scenes.map(s => `${s.title}: ${s.text}\n  Caption: ${s.caption}\n  Visual: ${s.visual}\n  Camera: ${s.camera}\n  Audio: ${s.audio}`), plan.caption, plan.hashtags.join(" ")].join("\n")); toast.success("Ad plan copied."); }

  return <div className="space-y-4">
    <div><h3 className="text-sm font-semibold flex items-center gap-2"><Sparkles className="w-4 h-4"/>AI advertising studio</h3><p className="text-xs text-muted-foreground mt-1">Writes a creator-style 15-second shot list — natural dialogue, handheld pacing, a soft CTA — then lets you record a real screen capture of the actual site to match it. No fake mockups or AI-rendered visuals.</p></div>
    <div className="grid grid-cols-2 gap-2"><Select value={platform} onValueChange={v => setPlatform(v as typeof platform)}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent><SelectItem value="TikTok">TikTok</SelectItem><SelectItem value="Instagram Reels">Instagram Reels</SelectItem></SelectContent></Select><Select value={format} onValueChange={setFormat}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent>{formats.map(f => <SelectItem key={f} value={f}>{f}</SelectItem>)}</SelectContent></Select></div>
    <Input value={goal} onChange={e => setGoal(e.target.value)} placeholder="Advertising goal" />
    <Textarea value={trend} onChange={e => setTrend(e.target.value)} placeholder="Paste a current TikTok/Instagram trend, sound, meme or creator format here…" rows={3}/>
    <Button onClick={generate} disabled={loading} className="w-full">{loading ? "Writing…" : <><Sparkles className="w-4 h-4 mr-2"/>Write the shot list</>}</Button>
    {plan && <div className="rounded-xl border border-border bg-card p-4 space-y-3"><div className="flex items-center justify-between"><b className="text-sm">{platform} campaign</b><div className="flex gap-1"><Button variant="ghost" size="icon" onClick={copyPlan} aria-label="Copy"><Copy className="w-4 h-4"/></Button>{videoUrl && <a href={videoUrl} download="sidethoughts-ad.webm"><Button variant="ghost" size="icon" aria-label="Download"><Download className="w-4 h-4"/></Button></a>}</div></div><div><div className="text-xs text-muted-foreground">Hook</div><div className="text-sm font-medium">{plan.hook}</div></div><ol className="space-y-2">{plan.scenes.map((s,i)=><li key={i} className="rounded-lg bg-muted/40 p-3 space-y-1"><b className="text-xs">{s.title}</b><div className="text-sm font-medium">{s.text}</div>{s.caption && <div className="text-xs text-primary">On-screen: "{s.caption}"</div>}<div className="text-xs text-muted-foreground">Visual: {s.visual}</div>{s.camera && <div className="text-xs text-muted-foreground">Camera: {s.camera}</div>}{s.audio && <div className="text-xs text-muted-foreground">Audio: {s.audio}</div>}</li>)}</ol><div className="text-sm">{plan.caption}</div><div className="text-xs text-primary">{plan.hashtags.join(" ")}</div>

      <AdVideoBuilder plan={plan} platform={platform} />

      <div className="rounded-lg border border-border bg-muted/30 p-3 space-y-2">
        <p className="text-xs text-muted-foreground">Follow the shot list above while you record — pick the Sidethoughts tab (or your whole screen) when the browser asks. This is a genuine recording of the real site, not a generated video.</p>
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          <input type="checkbox" checked={includeMic} onChange={(e) => setIncludeMic(e.target.checked)} disabled={recording} />
          <Mic className="w-3.5 h-3.5" /> Record my microphone too (for narration)
        </label>
        {!recording ? (
          <Button variant="secondary" onClick={startRecording} className="w-full"><Circle className="w-4 h-4 mr-2 text-red-500 fill-red-500" />Start recording</Button>
        ) : (
          <Button variant="destructive" onClick={stopRecording} className="w-full"><Square className="w-4 h-4 mr-2" />Stop &amp; save recording</Button>
        )}
      </div>

      {videoUrl && <video className="w-full rounded-lg border border-border" src={videoUrl} controls playsInline />}</div>}
  </div>;
}
