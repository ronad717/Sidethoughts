import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Check, ClipboardList, Plus, RefreshCw, Send, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { useSession } from "@/lib/session";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

type PollOption = { id: string; label: string; position: number; vote_count: number; voted_by_me: boolean };
type FeaturePoll = { id: string; title: string; description: string; created_at: string; options: PollOption[]; my_vote: string | null };

function timeAgo(value: string) {
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 1000));
  if (seconds < 60) return "just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}

export function FeaturePollsRoom({ onBack }: { onBack: () => void }) {
  const { account } = useSession();
  const isCreator = !!account?.is_creator;
  const [polls, setPolls] = useState<FeaturePoll[]>([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [options, setOptions] = useState(["", ""]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const loadPolls = useCallback(async () => {
    if (!account?.account_number) { setLoading(false); return; }
    const { data, error } = await (supabase as any).rpc("list_feature_polls", { _caller_code: account.account_number });
    if (error) { toast.error(error.message || "Couldn't load feature polls."); setLoading(false); return; }
    setPolls((data ?? []).map((p: any) => ({ ...p, options: Array.isArray(p.options) ? p.options : [] })));
    setLoading(false);
  }, [account?.account_number]);

  useEffect(() => {
    void loadPolls();
    const timer = window.setInterval(() => { void loadPolls(); }, 15000);
    return () => window.clearInterval(timer);
  }, [loadPolls]);

  async function publishPoll() {
    const cleanOptions = options.map((option) => option.trim());
    if (!title.trim() || !description.trim() || cleanOptions.some((option) => !option) || new Set(cleanOptions.map((option) => option.toLowerCase())).size !== cleanOptions.length) {
      toast.error("Add a title, description, and unique names for every option.");
      return;
    }
    setBusy(true);
    const { error } = await (supabase as any).rpc("create_feature_poll", {
      _caller_code: account?.account_number,
      _title: title.trim(),
      _description: description.trim(),
      _options: cleanOptions,
    });
    setBusy(false);
    if (error) { toast.error(error.message || "Couldn't publish the poll."); return; }
    setTitle(""); setDescription(""); setOptions(["", ""]);
    toast.success("Feature poll published.");
    await loadPolls();
  }

  async function deletePoll(poll: FeaturePoll) {
    if (!account?.account_number || busy) return;
    const confirmed = window.confirm(`Delete “${poll.title}”? This will permanently remove the poll and all its votes.`);
    if (!confirmed) return;
    setBusy(true);
    const { error } = await (supabase as any).rpc("delete_feature_poll", {
      _caller_code: account.account_number,
      _poll_id: poll.id,
    });
    setBusy(false);
    if (error) { toast.error(error.message || "Couldn't delete the poll."); return; }
    toast.success("Feature poll deleted.");
    await loadPolls();
  }

  async function vote(poll: FeaturePoll, option: PollOption) {
    if (!account?.account_number || busy) return;
    setBusy(true);
    const { error } = await (supabase as any).rpc("vote_feature_poll", {
      _caller_code: account.account_number,
      _poll_id: poll.id,
      _option_id: option.id,
    });
    setBusy(false);
    if (error) { toast.error(error.message || "Couldn't save your vote."); return; }
    await loadPolls();
  }

  const totalVotes = (poll: FeaturePoll) => poll.options.reduce((sum, option) => sum + Number(option.vote_count || 0), 0);

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-background">
      <div className="flex items-center gap-3 border-b border-border px-3 py-3 sm:px-5">
        <Button variant="ghost" size="icon" onClick={onBack} aria-label="Back to room picker"><ArrowLeft className="h-5 w-5"/></Button>
        <div className="min-w-0 flex-1">
          <h1 className="text-lg font-semibold text-foreground">Feature Polls</h1>
          <p className="text-xs text-muted-foreground">Help shape what SideThoughts becomes next.</p>
        </div>
        <Button variant="ghost" size="icon" onClick={() => { setLoading(true); void loadPolls(); }} aria-label="Refresh feature polls"><RefreshCw className="h-4 w-4"/></Button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl px-3 py-4 sm:px-5 sm:py-6">
          {isCreator && (
            <section className="mb-6 rounded-2xl border border-primary/30 bg-card p-4 sm:p-5">
              <div className="mb-4 flex items-center gap-2">
                <div className="grid h-9 w-9 place-items-center rounded-xl bg-primary/10 text-primary"><ClipboardList className="h-5 w-5"/></div>
                <div><h2 className="font-semibold text-foreground">Create a feature poll</h2><p className="text-xs text-muted-foreground">Ask the community what they'd like to see next.</p></div>
              </div>
              <div className="space-y-3">
                <div><label htmlFor="feature-poll-title" className="mb-1.5 block text-sm font-medium text-foreground">Poll title</label><Input id="feature-poll-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="e.g. Should we add profile themes?" /></div>
                <div><label htmlFor="feature-poll-description" className="mb-1.5 block text-sm font-medium text-foreground">Tell everyone about the idea</label><Textarea id="feature-poll-description" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={1000} placeholder="Describe the feature you're thinking about and how it might work..." className="min-h-24 resize-y bg-background"/></div>
                <div>
                  <div className="mb-2 flex items-center justify-between gap-2"><label className="text-sm font-medium text-foreground">Poll options</label><span className="text-xs text-muted-foreground">{options.length}/8</span></div>
                  <div className="space-y-2">
                    {options.map((option, index) => <div key={index} className="flex items-center gap-2"><span className="w-5 shrink-0 text-center text-xs text-muted-foreground">{index + 1}.</span><Input aria-label={`Option ${index + 1}`} value={option} onChange={(e) => setOptions((old) => old.map((value, i) => i === index ? e.target.value : value))} maxLength={100} placeholder={index === 0 ? "Yes, add it" : index === 1 ? "No, not right now" : `Option ${index + 1}`} /><Button type="button" variant="ghost" size="icon" disabled={options.length <= 2} aria-label={`Remove option ${index + 1}`} onClick={() => setOptions((old) => old.filter((_, i) => i !== index))}><span aria-hidden="true">×</span></Button></div>)}
                  </div>
                  <Button type="button" variant="outline" size="sm" className="mt-3 gap-2" disabled={options.length >= 8} onClick={() => setOptions((old) => [...old, ""])}><Plus className="h-4 w-4"/>Add option</Button>
                </div>
                <div className="flex justify-end"><Button onClick={() => void publishPoll()} disabled={busy || !title.trim() || !description.trim() || options.some((option) => !option.trim())} className="gap-2"><Send className="h-4 w-4"/>{busy ? "Saving..." : "Publish poll"}</Button></div>
              </div>
            </section>
          )}

          {loading ? <div className="py-12 text-center text-sm text-muted-foreground">Loading feature polls…</div> : polls.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border px-5 py-12 text-center"><div className="mb-3 text-3xl">🗳️</div><h2 className="font-medium text-foreground">No feature polls yet</h2><p className="mt-2 text-sm text-muted-foreground">{isCreator ? "Create the first poll above and let everyone weigh in." : "When the creator shares an idea, you'll be able to vote on it here."}</p></div>
          ) : polls.map((poll) => {
            const total = totalVotes(poll);
            return <article key={poll.id} className="mb-4 rounded-2xl border border-border bg-card p-4 sm:p-5">
              <div className="mb-4 flex items-start gap-3"><div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-border bg-secondary text-xl">🗳️</div><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><span className="text-sm font-semibold text-foreground">SideThoughts creator</span><span className="text-xs text-muted-foreground">· {timeAgo(poll.created_at)}</span></div><h2 className="mt-2 text-lg font-semibold text-foreground">{poll.title}</h2><p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-muted-foreground">{poll.description}</p></div>{isCreator && <Button type="button" variant="ghost" size="icon" disabled={busy} onClick={() => void deletePoll(poll)} aria-label={`Delete poll: ${poll.title}`} title="Delete poll" className="shrink-0 text-destructive hover:text-destructive"><Trash2 className="h-4 w-4"/></Button>}</div>
              <div className="space-y-2">
                {poll.options.map((option) => {
                  const count = Number(option.vote_count || 0);
                  const percentage = total ? Math.round(count / total * 100) : 0;
                  const selected = poll.my_vote === option.id;
                  return <button key={option.id} onClick={() => void vote(poll, option)} disabled={busy} aria-pressed={selected} className={`relative w-full overflow-hidden rounded-xl border px-3 py-3 text-left transition-colors disabled:cursor-wait ${selected ? "border-primary/70 bg-primary/5" : "border-border hover:border-primary/50"}`}>
                    <span className="absolute inset-y-0 left-0 bg-primary/10 transition-all" style={{ width: `${percentage}%` }} />
                    <span className="relative flex items-center gap-2"><span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border ${selected ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/50"}`}>{selected && <Check className="h-3 w-3"/>}</span><span className="min-w-0 flex-1 break-words text-sm font-medium text-foreground">{option.label}</span><span className="shrink-0 text-xs tabular-nums text-muted-foreground">{count} · {percentage}%</span></span>
                  </button>;
                })}
              </div>
              <div className="mt-3 flex items-center justify-between gap-2 text-xs text-muted-foreground"><span>{total} {total === 1 ? "vote" : "votes"}</span><span>{poll.my_vote ? "Your vote is saved · tap another option to change it" : "Choose one option to vote"}</span></div>
            </article>;
          })}
          <p className="py-4 text-center text-xs text-muted-foreground">Your vote is tied to your SideThoughts account, but your identity is not shown in the results.</p>
        </div>
      </div>
    </div>
  );
}
