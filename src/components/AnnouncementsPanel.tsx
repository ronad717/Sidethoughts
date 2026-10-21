import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useSession } from "@/lib/session";
import { supabase } from "@/integrations/supabase/client";
import { defaultSiteConfig, loadSiteConfig, type Announcement, type SiteConfig } from "@/lib/site-config";
import { Megaphone, Pencil, Trash2, X, Check } from "lucide-react";
import { toast } from "sonner";

// A real announcements channel: every user can read the history here, and the creator can
// post, edit, or delete announcements right from this panel — no need to go through the AI
// website editor for something this simple. Storage-wise this still rides on the same
// site_agent_config JSON blob the AI editor also writes to (via the same creator-only RPC),
// it's just edited directly instead of through a prompt.
export function AnnouncementsPanel({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { account } = useSession();
  const isCreator = !!account?.is_creator;
  const [config, setConfig] = useState<Required<SiteConfig>>(defaultSiteConfig);
  const [draft, setDraft] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    void loadSiteConfig().then(setConfig);
  }, [open]);

  async function persist(nextHistory: Announcement[]) {
    if (!account) return;
    setBusy(true);
    const latest = nextHistory.length > 0 ? nextHistory[nextHistory.length - 1]!.text : "";
    const nextConfig: SiteConfig = { ...config, announcementHistory: nextHistory, announcement: latest };
    const { error } = await supabase.rpc("update_site_agent_config", { _caller_code: account.account_number, _config: nextConfig });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    const merged = { ...config, announcementHistory: nextHistory, announcement: latest };
    setConfig(merged);
    // Lets every open tab/component (like the top-bar badge) pick up the change immediately,
    // instead of waiting on their own 30s poll — this is what makes the +1 badge appear right
    // away when the creator posts, not up to half a minute later.
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("site-config-updated", { detail: merged }));
    }
  }

  async function post() {
    if (!draft.trim()) return;
    const entry: Announcement = { id: crypto.randomUUID(), text: draft.trim(), createdAt: new Date().toISOString() };
    await persist([...config.announcementHistory, entry].slice(-30));
    setDraft("");
    toast.success("Announcement posted.");
  }

  function startEdit(a: Announcement) {
    setEditingId(a.id);
    setEditText(a.text);
  }

  async function saveEdit() {
    if (!editingId || !editText.trim()) return;
    const next = config.announcementHistory.map((a) => (a.id === editingId ? { ...a, text: editText.trim() } : a));
    await persist(next);
    setEditingId(null); setEditText("");
    toast.success("Announcement updated.");
  }

  async function remove(id: string) {
    await persist(config.announcementHistory.filter((a) => a.id !== id));
    toast.success("Announcement deleted.");
  }

  const history = [...config.announcementHistory].reverse(); // newest first

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100vw-1rem)] sm:w-full max-w-md max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Megaphone className="w-4 h-4"/>Announcements</DialogTitle>
        </DialogHeader>

        {isCreator && (
          <div className="space-y-2 rounded-lg border border-border p-3">
            <Textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={3} placeholder="Write a new announcement for everyone..."/>
            <div className="flex justify-end">
              <Button size="sm" disabled={!draft.trim() || busy} onClick={post}>Post announcement</Button>
            </div>
          </div>
        )}

        <div className="space-y-2 mt-2">
          {history.length === 0 && (
            <p className="text-sm text-muted-foreground text-center py-6">No announcements yet.</p>
          )}
          {history.map((a) => (
            <div key={a.id} className="rounded-lg border border-border p-3">
              {editingId === a.id ? (
                <div className="space-y-2">
                  <Textarea value={editText} onChange={(e) => setEditText(e.target.value)} rows={3}/>
                  <div className="flex justify-end gap-2">
                    <Button size="sm" variant="ghost" onClick={() => setEditingId(null)}><X className="w-3.5 h-3.5 mr-1"/>Cancel</Button>
                    <Button size="sm" disabled={busy || !editText.trim()} onClick={saveEdit}><Check className="w-3.5 h-3.5 mr-1"/>Save</Button>
                  </div>
                </div>
              ) : (
                <>
                  <p className="text-sm text-foreground whitespace-pre-wrap break-words">{a.text}</p>
                  <div className="mt-2 flex items-center gap-2">
                    <span className="text-[11px] text-muted-foreground">{new Date(a.createdAt).toLocaleString()}</span>
                    {isCreator && (
                      <div className="ml-auto flex gap-1">
                        <Button size="icon" variant="ghost" className="h-7 w-7" aria-label="Edit" onClick={() => startEdit(a)}><Pencil className="w-3.5 h-3.5"/></Button>
                        <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive" aria-label="Delete" onClick={() => void remove(a.id)}><Trash2 className="w-3.5 h-3.5"/></Button>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
