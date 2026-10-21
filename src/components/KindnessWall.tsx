import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useSession } from "@/lib/session";
import { supabase } from "@/integrations/supabase/client";
import { Heart, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";

type Note = { id: string; content: string; hearts: number; created_at: string; hearted_by_me: boolean };

export function KindnessWall({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { account } = useSession();
  const isMod = !!(account?.is_creator || account?.is_moderator);
  const [notes, setNotes] = useState<Note[]>([]);
  const [draft, setDraft] = useState("");
  const [posting, setPosting] = useState(false);

  async function load() {
    if (!account) return;
    const { data } = await supabase.rpc("list_kindness_wall", { _caller_code: account.account_number, _limit: 60 });
    setNotes((data as Note[]) ?? []);
  }
  useEffect(() => { if (open) void load(); }, [open, account?.account_number]);

  async function post() {
    if (!account || !draft.trim() || posting) return;
    setPosting(true);
    const { error } = await supabase.rpc("post_kindness_note", { _caller_code: account.account_number, _content: draft.trim() });
    setPosting(false);
    if (error) { toast.error(error.message); return; }
    setDraft("");
    toast.success("Posted anonymously to the wall. 💛");
    void load();
  }

  async function heart(n: Note) {
    if (!account) return;
    setNotes(prev => prev.map(x => x.id === n.id ? { ...x, hearted_by_me: !x.hearted_by_me, hearts: x.hearts + (x.hearted_by_me ? -1 : 1) } : x));
    await supabase.rpc("toggle_kindness_heart", { _caller_code: account.account_number, _note_id: n.id });
  }

  async function hide(id: string) {
    if (!account) return;
    await supabase.rpc("hide_kindness_note", { _caller_code: account.account_number, _note_id: id });
    setNotes(prev => prev.filter(n => n.id !== id));
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100vw-1rem)] sm:w-full max-w-lg max-h-[85dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Sparkles className="w-4 h-4"/>Kindness Wall</DialogTitle>
        </DialogHeader>
        <p className="text-sm text-muted-foreground -mt-2">Leave something encouraging for whoever reads it next — completely anonymous, even to you once it's posted.</p>

        <div className="space-y-2 rounded-lg border border-border p-3">
          <Textarea value={draft} onChange={e => setDraft(e.target.value)} rows={3} maxLength={500} placeholder="You're doing better than you think. / Proud of you for showing up today. / ..."/>
          <div className="flex justify-end"><Button size="sm" disabled={!draft.trim() || posting} onClick={post}>Post anonymously</Button></div>
        </div>

        <div className="space-y-2">
          {notes.length === 0 && <p className="text-sm text-muted-foreground text-center py-6">Nothing here yet — be the first.</p>}
          {notes.map(n => (
            <div key={n.id} className="rounded-lg border border-border p-3">
              <p className="text-sm whitespace-pre-wrap break-words">{n.content}</p>
              <div className="mt-2 flex items-center gap-2">
                <button onClick={() => void heart(n)} className={`flex items-center gap-1 text-xs ${n.hearted_by_me ? "text-primary" : "text-muted-foreground"}`}>
                  <Heart className={`w-3.5 h-3.5 ${n.hearted_by_me ? "fill-current" : ""}`}/> {n.hearts}
                </button>
                {isMod && (
                  <Button size="icon" variant="ghost" className="h-6 w-6 ml-auto text-destructive" onClick={() => void hide(n.id)} aria-label="Hide">
                    <Trash2 className="w-3.5 h-3.5"/>
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
