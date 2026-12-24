import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { generateLocalVentReply } from "@/lib/local-vent-ai";
import { Heart, RotateCcw, Send, Sparkles, UserRound } from "lucide-react";

type Message = { role: "user" | "assistant"; content: string };

const opening = "Hey! I'm your SideThoughts companion. We can talk about absolutely ordinary stuff, swap random thoughts, laugh about something, or get into whatever's on your mind. And if you ever need to vent, I'm here for that too. What's up?";
const CRISIS_TERMS = /\b(suicid(?:e|al)|kill myself|end my life|hurt myself|self[- ]?harm|overdose|want to die|kill someone|hurt someone)\b/i;
const safetyReply = "I'm really glad you told me. I want to take this seriously. If you might act on these thoughts or someone is in immediate danger, please contact local emergency services now and reach out to a trusted person who can stay with you. You don't have to handle this alone. Are you in immediate danger right now?";

export function VentCompanion() {
  const [messages, setMessages] = useState<Message[]>([{ role: "assistant", content: opening }]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("Here for everyday chats, random thoughts, and venting. The private AI model loads on this device the first time you chat.");
  const [error, setError] = useState<string | null>(null);
  const [safetyMode, setSafetyMode] = useState(false);

  async function send(text = draft) {
    const content = text.trim();
    if (!content || busy) return;
    const next: Message[] = [...messages, { role: "user", content }];
    setMessages(next);
    setDraft("");
    setBusy(true);
    setError(null);
    setSafetyMode(false);
    try {
      if (CRISIS_TERMS.test(content)) {
        setMessages((current) => [...current, { role: "assistant", content: safetyReply }]);
        setSafetyMode(true);
        return;
      }
      setStatus("Thinking on your device…");
      const answer = await generateLocalVentReply(
        next.filter((message) => message.content !== opening).slice(-10),
        setStatus,
      );
      setMessages((current) => [...current, { role: "assistant", content: answer }]);
      setStatus("Your AI companion is ready on this device.");
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "The local AI model couldn't start.";
      setError(message + " Check your connection for the first model download, then try again.");
      setStatus("The model hasn't loaded yet.");
    } finally {
      setBusy(false);
    }
  }

  function startOver() {
    setMessages([{ role: "assistant", content: opening }]);
    setDraft("");
    setError(null);
    setSafetyMode(false);
  }

  return <div className="space-y-4">
    <div className="rounded-2xl border border-border bg-card p-4 sm:p-5 space-y-3">
      <div className="flex items-start gap-3">
        <div className="rounded-full bg-primary/10 p-3"><Heart className="h-5 w-5 text-primary" /></div>
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold text-foreground">Your SideThoughts Companion</h3>
          <p className="text-sm text-muted-foreground mt-1">A real language model runs on your device. No AI API key, paid account, or message-based AI bill.</p>
        </div>
        <Button variant="ghost" size="icon" onClick={startOver} aria-label="Start a new chat"><RotateCcw className="h-4 w-4" /></Button>
      </div>
      <div className="rounded-xl border border-border bg-background/60 p-3 sm:p-4 space-y-4 max-h-[48vh] overflow-y-auto" aria-live="polite">
        {messages.map((message, index) => <div key={index} className={`flex gap-2.5 ${message.role === "user" ? "justify-end" : "justify-start"}`}>
          {message.role === "assistant" && <div className="mt-1 shrink-0 rounded-full bg-primary/10 p-2"><Sparkles className="h-4 w-4 text-primary" /></div>}
          <div className={`max-w-[88%] rounded-2xl px-3.5 py-3 text-sm whitespace-pre-wrap break-words ${message.role === "user" ? "bg-primary text-primary-foreground rounded-br-md" : "bg-muted text-foreground rounded-bl-md"}`}>{message.content}</div>
          {message.role === "user" && <div className="mt-1 shrink-0 rounded-full bg-muted p-2"><UserRound className="h-4 w-4 text-muted-foreground" /></div>}
        </div>)}
        {busy && <p className="text-xs text-muted-foreground animate-pulse">{status}</p>}
      </div>
      <form onSubmit={(e) => { e.preventDefault(); void send(); }} className="space-y-2">
        <Textarea value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Say hi, ask something, share a random thought, or let it out…" maxLength={1800} rows={3} disabled={busy} aria-label="Your message to the vent companion" />
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs text-muted-foreground">{draft.length}/1800</span>
          <Button type="submit" disabled={busy || !draft.trim()}><Send className="h-4 w-4 mr-2" />{busy ? "Listening…" : "Send"}</Button>
        </div>
      </form>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void send("I don't need advice right now. Can you just listen?")}>Just listen</Button>
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void send("Can you help me think through what to do next?")}>Help me think</Button>
      </div>
      <p className="text-xs text-muted-foreground">Your messages are processed on this device and aren't sent to an AI provider or saved to your SideThoughts account by this feature. The model files download from Hugging Face the first time. Avoid sharing identifying details. This isn't therapy or an emergency service.</p>
      <p className="text-xs text-muted-foreground">{status}</p>
      {error && <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-xs text-muted-foreground">{error}</div>}
      {safetyMode && <p className="text-xs text-muted-foreground">If you're in immediate danger, contact local emergency services or a trusted person who can stay with you.</p>}
    </div>
  </div>;
}
