import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { askVentCompanion } from "@/lib/vent-companion.functions";
import { Heart, RotateCcw, Send, Sparkles, UserRound } from "lucide-react";

type Message = { role: "user" | "assistant"; content: string };

const opening = "Hey. I'm here to listen, not judge or rush you into fixing anything. You can start wherever you want — what’s been on your mind?";

export function VentCompanion() {
  const [messages, setMessages] = useState<Message[]>([{ role: "assistant", content: opening }]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<"ai" | "guided" | "safety" | null>(null);
  const [diagnostic, setDiagnostic] = useState<string | null>(null);

  async function send(text = draft) {
    const content = text.trim();
    if (!content || busy) return;
    const next: Message[] = [...messages, { role: "user", content }];
    setMessages(next);
    setDraft("");
    setBusy(true);
    try {
      const result = await askVentCompanion({ data: { messages: next.slice(-12) } });
      setMessages((current) => [...current, { role: "assistant", content: result.answer }]);
      setMode(result.mode);
      setDiagnostic(result.reason);
    } catch {
      setMessages((current) => [...current, { role: "assistant", content: "I'm still here. The reply service didn't respond just now, but you can try sending that again." }]);
      setMode("guided");
      setDiagnostic("The chat request failed before a provider result was returned. Check the Vercel runtime logs.");
    } finally {
      setBusy(false);
    }
  }

  function startOver() {
    setMessages([{ role: "assistant", content: opening }]);
    setDraft("");
    setMode(null);
    setDiagnostic(null);
  }

  return <div className="space-y-4">
    <div className="rounded-2xl border border-border bg-card p-4 sm:p-5 space-y-3">
      <div className="flex items-start gap-3">
        <div className="rounded-full bg-primary/10 p-3"><Heart className="h-5 w-5 text-primary" /></div>
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold text-foreground">A place to let it out</h3>
          <p className="text-sm text-muted-foreground mt-1">No perfect wording needed. I can listen, help you untangle a thought, or brainstorm next steps if you ask.</p>
        </div>
        <Button variant="ghost" size="icon" onClick={startOver} aria-label="Start a new vent"><RotateCcw className="h-4 w-4" /></Button>
      </div>
      <div className="rounded-xl border border-border bg-background/60 p-3 sm:p-4 space-y-4 max-h-[48vh] overflow-y-auto" aria-live="polite">
        {messages.map((message, index) => <div key={index} className={`flex gap-2.5 ${message.role === "user" ? "justify-end" : "justify-start"}`}>
          {message.role === "assistant" && <div className="mt-1 shrink-0 rounded-full bg-primary/10 p-2"><Sparkles className="h-4 w-4 text-primary" /></div>}
          <div className={`max-w-[88%] rounded-2xl px-3.5 py-3 text-sm whitespace-pre-wrap break-words ${message.role === "user" ? "bg-primary text-primary-foreground rounded-br-md" : "bg-muted text-foreground rounded-bl-md"}`}>{message.content}</div>
          {message.role === "user" && <div className="mt-1 shrink-0 rounded-full bg-muted p-2"><UserRound className="h-4 w-4 text-muted-foreground" /></div>}
        </div>)}
        {busy && <p className="text-xs text-muted-foreground animate-pulse">Taking a moment to listen…</p>}
      </div>
      <form onSubmit={(e) => { e.preventDefault(); void send(); }} className="space-y-2">
        <Textarea value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Let it out… you can write as much or as little as you want." maxLength={1800} rows={3} disabled={busy} aria-label="Your message to the vent companion" />
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs text-muted-foreground">{draft.length}/1800</span>
          <Button type="submit" disabled={busy || !draft.trim()}><Send className="h-4 w-4 mr-2" />{busy ? "Listening…" : "Send"}</Button>
        </div>
      </form>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void send("I don't need advice right now. Can you just listen?")}>Just listen</Button>
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void send("Can you help me think through what to do next?")}>Help me think</Button>
      </div>
      <p className="text-xs text-muted-foreground">Your conversation stays in this page session and isn't saved to your SideThoughts account by this feature. Avoid sharing identifying details. This isn't therapy or an emergency service.</p>
      {mode === "guided" && <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-xs text-muted-foreground"><p>The AI service did not return a usable reply, so this is a fallback message.</p>{diagnostic && <p className="mt-1">Troubleshooting detail: {diagnostic}</p>}</div>}
      {mode === "safety" && <p className="text-xs text-muted-foreground">If you're in immediate danger, contact local emergency services or a trusted person who can stay with you.</p>}
    </div>
  </div>;
}
