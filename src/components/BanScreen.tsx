import { useEffect, useState } from "react";
import { useSession } from "@/lib/session";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { formatDuration } from "@/lib/anon";

type Appeal = {
  id: string;
  ban_id: string | null;
  content: string;
  status: string;
  moderator_reply: string | null;
  replied_by: string | null;
  replied_at: string | null;
  created_at: string;
};

export function BanScreen() {
  const { activeBan, account, logout } = useSession();
  const [appeal, setAppeal] = useState("");
  const [sent, setSent] = useState(false);
  const [appeals, setAppeals] = useState<Appeal[]>([]);

  async function loadAppeals() {
    if (!account) return;
    const { data } = await supabase.rpc("list_my_ban_appeals", { _caller_code: account.account_number });
    const rows = (data as Appeal[]) ?? [];
    // Only show appeals belonging to the ban currently blocking this screen.
    setAppeals(activeBan?.id ? rows.filter(row => row.ban_id === activeBan.id) : rows);
  
  }

  useEffect(() => {
    void loadAppeals();
    if (!account?.account_number) return;
    // Keep the banned user's moderation-message tab up to date while they wait.
    const timer = window.setInterval(() => { void loadAppeals(); }, 5000);
    return () => window.clearInterval(timer);
  }, [account?.account_number, activeBan?.id]);

  if (!activeBan) return null;
  const remainingMs = new Date(activeBan.lift_at).getTime() - Date.now();

  async function submitAppeal() {
    if (!appeal.trim() || !account || !activeBan) return;
    const { error } = await supabase.rpc("submit_ban_appeal", {
      _caller_code: account.account_number,
      _ban_id: activeBan.id,
      _content: appeal.trim(),
    });
    if (error) { toast.error(error.message); return; }
    setSent(true);
    setAppeal("");
    await loadAppeals();
    toast.success("Appeal submitted.");
  }

  const latest = appeals[0];

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-background p-6">
      <div className="max-w-md w-full rounded-2xl border border-destructive/40 bg-card p-8 shadow-2xl">
        <div className="text-4xl mb-3">🛑</div>
        <h1 className="text-2xl font-semibold text-foreground">You are banned</h1>
        <p className="mt-1 text-sm text-muted-foreground">You cannot use the website while this ban is active. You can only view this ban screen and communicate with moderation.</p>
        <div className="mt-4 space-y-1 text-sm">
          <div><span className="text-muted-foreground">Reason:</span> <span className="text-foreground">{activeBan.reason}</span></div>
          <div><span className="text-muted-foreground">By:</span> <span className="text-foreground">{activeBan.banned_by ?? "system"}</span></div>
          <div><span className="text-muted-foreground">Lifts:</span> <span className="text-foreground">{new Date(activeBan.lift_at).toLocaleString()} ({formatDuration(remainingMs)} left)</span></div>
        </div>

        <Tabs defaultValue="appeal" className="mt-6">
          <TabsList className="w-full">
            <TabsTrigger value="appeal" className="flex-1">Appeal</TabsTrigger>
            <TabsTrigger value="messages" className="flex-1">Moderator messages{latest?.moderator_reply ? " •" : ""}</TabsTrigger>
          </TabsList>
          <TabsContent value="appeal" className="space-y-2">
            {!sent ? (
              <>
                <Textarea value={appeal} onChange={e => setAppeal(e.target.value)} placeholder="Write your appeal to the moderation team..." rows={4}/>
                <div className="flex gap-2 justify-end">
                  <Button variant="secondary" onClick={logout}>Log out</Button>
                  <Button onClick={submitAppeal} disabled={!appeal.trim()}>Appeal ban</Button>
                </div>
              </>
            ) : (
              <div className="text-sm text-muted-foreground">Your appeal has been sent. You can check for a moderator reply in the other tab.</div>
            )}
          </TabsContent>
          <TabsContent value="messages">
            <div className="mb-3 rounded-lg bg-secondary/60 p-3 text-xs text-muted-foreground">
              This tab is only for messages about your ban. You remain unable to access the rest of Sidethoughts until the ban is lifted.
            </div>
            {latest ? (
              <div className="space-y-3 text-sm">
                <div className="rounded-lg border border-border p-3">
                  <div className="text-xs text-muted-foreground mb-1">Your appeal · {new Date(latest.created_at).toLocaleString()}</div>
                  <div className="whitespace-pre-wrap">{latest.content}</div>
                </div>
                <div className="rounded-lg border border-primary/30 bg-primary/5 p-3">
                  <div className="text-xs text-muted-foreground mb-1">Moderation team {latest.replied_at ? `· ${new Date(latest.replied_at).toLocaleString()}` : ""}</div>
                  <div className="whitespace-pre-wrap">
                    {latest.moderator_reply || "No reply yet. Your appeal is still being reviewed."}
                  </div>
                </div>
                <div className="text-xs text-muted-foreground">Status: {latest.status}</div>
              </div>
            ) : (
              <div className="text-sm text-muted-foreground">You have not submitted an appeal for this ban yet.</div>
            )}
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
