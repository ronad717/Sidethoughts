import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Heart, MessageCircle, Send, Flag, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useSession } from "@/lib/session";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

type Reply = { id: string; body: string; created_at: string };
type Post = {
  id: string; body: string; created_at: string; support_count: number;
  reply_count: number; supported_by_me: boolean; replies: Reply[];
};
type PostReport = { id: string; post_id: string; post_body: string; reason: string; created_at: string };

function timeAgo(value: string) {
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 1000));
  if (seconds < 60) return "just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}

export function PostsRoom({ onBack }: { onBack: () => void }) {
  const { account } = useSession();
  const [posts, setPosts] = useState<Post[]>([]);
  const [draft, setDraft] = useState("");
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [replyOpen, setReplyOpen] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [reports, setReports] = useState<PostReport[]>([]);
  const isMod = !!(account?.is_creator || account?.is_moderator);

  const loadPosts = useCallback(async () => {
    if (!account?.account_number) return;
    const { data, error } = await (supabase as any).rpc("list_community_posts", { _caller_code: account.account_number });
    if (error) { toast.error("Couldn't load posts. Please try again."); setLoading(false); return; }
    setPosts((data ?? []).map((p: any) => ({ ...p, replies: Array.isArray(p.replies) ? p.replies : [] })));
    setLoading(false);
  }, [account?.account_number]);

  const loadReports = useCallback(async () => {
    if (!isMod || !account?.account_number) return;
    const { data, error } = await (supabase as any).rpc("list_community_post_reports", { _caller_code: account.account_number });
    if (!error) setReports((data ?? []) as PostReport[]);
  }, [isMod, account?.account_number]);

  useEffect(() => {
    void loadPosts();
    void loadReports();
    const timer = window.setInterval(() => { void loadPosts(); void loadReports(); }, 15000);
    return () => window.clearInterval(timer);
  }, [loadPosts, loadReports]);

  async function createPost() {
    const body = draft.trim();
    if (!body || sending || !account?.account_number) return;
    setSending(true);
    const { error } = await (supabase as any).rpc("create_community_post", { _caller_code: account.account_number, _body: body });
    setSending(false);
    if (error) { toast.error(error.message || "Couldn't publish your post."); return; }
    setDraft("");
    toast.success("Your post is up.");
    await loadPosts();
  }

  async function toggleSupport(post: Post) {
    if (!account?.account_number) return;
    const { error } = await (supabase as any).rpc("toggle_community_post_support", { _caller_code: account.account_number, _post_id: post.id });
    if (error) { toast.error(error.message || "Couldn't send support."); return; }
    await loadPosts();
  }

  async function sendReply(post: Post) {
    const body = (replyDrafts[post.id] ?? "").trim();
    if (!body || !account?.account_number) return;
    const { error } = await (supabase as any).rpc("reply_to_community_post", { _caller_code: account.account_number, _post_id: post.id, _body: body });
    if (error) { toast.error(error.message || "Couldn't send your reply."); return; }
    setReplyDrafts((old) => ({ ...old, [post.id]: "" }));
    toast.success("Reply sent.");
    await loadPosts();
  }

  async function hideReportedPost(report: PostReport) {
    if (!account?.account_number) return;
    const { error } = await (supabase as any).rpc("moderate_community_post", { _caller_code: account.account_number, _post_id: report.post_id, _hide: true });
    if (error) { toast.error(error.message || "Could not moderate this post."); return; }
    toast.success("Post hidden and reports resolved.");
    await Promise.all([loadPosts(), loadReports()]);
  }

  async function reportPost(post: Post) {
    const reason = window.prompt("Why are you reporting this post?");
    if (!reason?.trim() || !account?.account_number) return;
    const { error } = await (supabase as any).rpc("report_community_post", { _caller_code: account.account_number, _post_id: post.id, _reason: reason.trim() });
    if (error) toast.error(error.message || "Couldn't send report.");
    else toast.success("Report sent to the moderation queue. Thank you.");
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-background">
      <div className="flex items-center gap-3 border-b border-border px-3 py-3 sm:px-5">
        <Button variant="ghost" size="icon" onClick={onBack} aria-label="Back to room picker"><ArrowLeft className="h-5 w-5"/></Button>
        <div className="min-w-0 flex-1">
          <h1 className="text-lg font-semibold text-foreground">Posts</h1>
          <p className="text-xs text-muted-foreground">Random thoughts, little wins, vents, facts — whatever.</p>
        </div>
        <Button variant="ghost" size="icon" onClick={() => { setLoading(true); void loadPosts(); }} aria-label="Refresh posts"><RefreshCw className="h-4 w-4"/></Button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto">
        <div className="mx-auto w-full max-w-2xl px-3 py-4 sm:px-5">
          {isMod && reports.length > 0 && (
            <section className="mb-5 rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4">
              <h2 className="mb-3 text-sm font-semibold text-foreground">Posts reported for review ({reports.length})</h2>
              <div className="space-y-3">
                {reports.map((report) => (
                  <div key={report.id} className="rounded-xl border border-border bg-card p-3">
                    <p className="whitespace-pre-wrap break-words text-sm text-foreground">{report.post_body}</p>
                    <p className="mt-2 text-xs text-muted-foreground">Report: {report.reason}</p>
                    <Button size="sm" variant="destructive" className="mt-3" onClick={() => void hideReportedPost(report)}>Hide post &amp; resolve report</Button>
                  </div>
                ))}
              </div>
            </section>
          )}
          <div className="mb-5 rounded-2xl border border-border bg-card p-4">
            <label htmlFor="community-post-draft" className="mb-2 block text-sm font-medium text-foreground">What's on your mind?</label>
            <Textarea id="community-post-draft" value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={1000} placeholder="A random thought, something funny, a fact, a vent, a tiny win..." className="min-h-24 resize-y bg-background" />
            <div className="mt-3 flex items-center justify-between gap-3">
              <span className="text-xs text-muted-foreground">Posted anonymously · {draft.length}/1000</span>
              <Button onClick={() => void createPost()} disabled={!draft.trim() || sending} className="gap-2"><Send className="h-4 w-4"/>{sending ? "Posting..." : "Post"}</Button>
            </div>
          </div>

          {loading ? (
            <div className="py-12 text-center text-sm text-muted-foreground">Loading posts…</div>
          ) : posts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border px-5 py-12 text-center">
              <div className="mb-3 text-3xl">🪴</div>
              <h2 className="font-medium text-foreground">It's quiet in here. Start us off?</h2>
              <p className="mt-2 text-sm text-muted-foreground">Share a fact, a thought, a question, or whatever your day looks like.</p>
            </div>
          ) : posts.map((post) => (
            <article key={post.id} className="mb-3 rounded-2xl border border-border bg-card p-4">
              <div className="mb-3 flex items-start gap-3">
                <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-border bg-secondary text-lg">☁️</div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-foreground">anonymous</span>
                    <span className="text-xs text-muted-foreground">· {timeAgo(post.created_at)}</span>
                  </div>
                  <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-foreground">{post.body}</p>
                </div>
                <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0 text-muted-foreground" onClick={() => void reportPost(post)} aria-label="Report post" title="Report post"><Flag className="h-4 w-4"/></Button>
              </div>
              <div className="ml-12 flex flex-wrap items-center gap-4 border-t border-border/70 pt-3">
                <button onClick={() => void toggleSupport(post)} className={`inline-flex items-center gap-1.5 text-sm transition-colors ${post.supported_by_me ? "text-rose-400" : "text-muted-foreground hover:text-rose-400"}`} aria-pressed={post.supported_by_me}>
                  <Heart className={`h-4 w-4 ${post.supported_by_me ? "fill-current" : ""}`}/>{post.support_count || "Support"}
                </button>
                <button onClick={() => setReplyOpen((old) => old === post.id ? null : post.id)} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
                  <MessageCircle className="h-4 w-4"/>{post.reply_count || "Reply"}
                </button>
              </div>
              {post.replies.length > 0 && (
                <div className="ml-12 mt-3 space-y-3 border-l border-border pl-3">
                  {post.replies.map((reply) => <div key={reply.id}><div className="mb-1 text-xs text-muted-foreground">anonymous · {timeAgo(reply.created_at)}</div><p className="whitespace-pre-wrap break-words text-sm text-foreground">{reply.body}</p></div>)}
                </div>
              )}
              {replyOpen === post.id && (
                <div className="ml-12 mt-3 flex items-end gap-2">
                  <Textarea value={replyDrafts[post.id] ?? ""} onChange={(e) => setReplyDrafts((old) => ({ ...old, [post.id]: e.target.value }))} maxLength={500} placeholder="Write a reply..." className="min-h-16 resize-y bg-background"/>
                  <Button size="icon" onClick={() => void sendReply(post)} disabled={!(replyDrafts[post.id] ?? "").trim()} aria-label="Send reply"><Send className="h-4 w-4"/></Button>
                </div>
              )}
            </article>
          ))}
          <p className="py-4 text-center text-xs text-muted-foreground">Be kind, keep it anonymous, and report anything that doesn't belong here.</p>
        </div>
      </div>
    </div>
  );
}
