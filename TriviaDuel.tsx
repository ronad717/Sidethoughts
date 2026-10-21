import { useEffect, useState } from "react";
import { useSession } from "@/lib/session";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

type Question = { q: string; options: string[]; a?: number };
type Match = {
  id: string; host_id: string; guest_id: string; host_username: string; guest_username: string;
  status: "pending" | "active" | "done" | "declined";
  questions: Question[]; host_answers: (number | null)[]; guest_answers: (number | null)[];
  host_score: number; guest_score: number; created_at: string; updated_at: string;
};
type Friend = { id: string; username: string };

export default function TriviaDuel() {
  const { account } = useSession();
  const [matches, setMatches] = useState<Match[]>([]);
  const [friends, setFriends] = useState<Friend[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);

  async function load() {
    if (!account) return;
    const [m, f] = await Promise.all([
      supabase.rpc("list_trivia_matches", { _caller_code: account.account_number }),
      supabase.rpc("list_my_friends", { _caller_code: account.account_number }),
    ]);
    setMatches((m.data as Match[]) ?? []);
    setFriends((f.data as Friend[]) ?? []);
  }
  useEffect(() => { void load(); const t = setInterval(load, 5000); return () => clearInterval(t); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [account?.account_number]);

  async function invite(friendId: string) {
    if (!account) return;
    const { error } = await supabase.rpc("send_trivia_invite", { _caller_code: account.account_number, _to_id: friendId });
    if (error) { toast.error(error.message); return; }
    toast.success("Trivia invite sent!");
    void load();
  }

  async function respond(matchId: string, accept: boolean) {
    if (!account) return;
    await supabase.rpc("respond_trivia_invite", { _caller_code: account.account_number, _match_id: matchId, _accept: accept });
    void load();
    if (accept) setActiveId(matchId);
  }

  const active = matches.find(m => m.id === activeId);
  if (active && account) {
    return <MatchPlayer match={active} myId={account.id} onBack={() => { setActiveId(null); void load(); }} onAnswered={load}/>;
  }

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-border p-3">
        <p className="text-sm font-medium mb-2">Invite a friend to a trivia duel</p>
        {friends.length === 0 && <p className="text-xs text-muted-foreground">Add a friend first (⋯ menu on a message) to challenge them.</p>}
        <div className="flex flex-wrap gap-2">
          {friends.map(f => (
            <Button key={f.id} size="sm" variant="secondary" onClick={() => void invite(f.id)}>{f.username}</Button>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        {matches.length === 0 && <p className="text-sm text-muted-foreground text-center py-6">No trivia duels yet — invite a friend above.</p>}
        {matches.map(m => {
          const isHost = m.host_id === account?.id;
          const opponent = isHost ? m.guest_username : m.host_username;
          const iAmGuestPending = m.status === "pending" && !isHost;
          return (
            <div key={m.id} className="flex items-center gap-2 rounded-lg border border-border p-3">
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium">vs {opponent}</div>
                <div className="text-xs text-muted-foreground">
                  {m.status === "pending" && (iAmGuestPending ? "Invite pending — your move" : "Waiting for them to accept...")}
                  {m.status === "active" && "In progress"}
                  {m.status === "done" && `Final: you ${isHost ? m.host_score : m.guest_score} — them ${isHost ? m.guest_score : m.host_score} ${((isHost ? m.host_score : m.guest_score) > (isHost ? m.guest_score : m.host_score)) ? "🏆" : ""}`}
                  {m.status === "declined" && "Declined"}
                </div>
              </div>
              {iAmGuestPending && <>
                <Button size="sm" variant="secondary" onClick={() => void respond(m.id, false)}>Decline</Button>
                <Button size="sm" onClick={() => void respond(m.id, true)}>Accept</Button>
              </>}
              {m.status === "active" && <Button size="sm" onClick={() => setActiveId(m.id)}>Play</Button>}
              {m.status === "done" && <Button size="sm" variant="ghost" onClick={() => setActiveId(m.id)}>Review</Button>}
            </div>
          );
        })}
      </div>
      <p className="text-xs text-muted-foreground text-center">One invite per hour — it refunds instantly the moment someone accepts.</p>
    </div>
  );
}

function MatchPlayer({ match, myId, onBack, onAnswered }: { match: Match; myId: string; onBack: () => void; onAnswered: () => void }) {
  const { account } = useSession();
  const isHost = match.host_id === myId;
  const myAnswers = isHost ? match.host_answers : match.guest_answers;
  let nextIndex = -1;
  for (let i = 0; i < match.questions.length; i++) {
    if (myAnswers[i] === null || myAnswers[i] === undefined) { nextIndex = i; break; }
  }
  const done = match.status === "done";
  const [submitting, setSubmitting] = useState(false);

  async function answer(qIndex: number, optionIndex: number) {
    if (!account || submitting) return;
    setSubmitting(true);
    await supabase.rpc("submit_trivia_answer", { _caller_code: account.account_number, _match_id: match.id, _question_index: qIndex, _answer_index: optionIndex });
    setSubmitting(false);
    onAnswered();
  }

  if (done) {
    const myScore = isHost ? match.host_score : match.guest_score;
    const theirScore = isHost ? match.guest_score : match.host_score;
    return (
      <div className="space-y-3">
        <Button size="sm" variant="ghost" onClick={onBack}>← Back</Button>
        <div className="text-center py-4">
          <div className="text-3xl mb-2">{myScore > theirScore ? "🏆" : myScore === theirScore ? "🤝" : "🎉"}</div>
          <p className="text-lg font-semibold">You: {myScore} · Them: {theirScore}</p>
          <p className="text-sm text-muted-foreground mt-1">{myScore > theirScore ? "You won!" : myScore === theirScore ? "It's a tie!" : "Good game!"}</p>
        </div>
        <div className="space-y-2">
          {match.questions.map((q, i) => (
            <div key={i} className="rounded-lg border border-border p-2 text-sm">
              <p className="font-medium">{q.q}</p>
              <p className="text-xs text-muted-foreground mt-1">Answer: {q.options[q.a!]}</p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (nextIndex === -1) {
    return (
      <div className="space-y-3 text-center py-8">
        <Button size="sm" variant="ghost" className="float-left" onClick={onBack}>← Back</Button>
        <p className="text-3xl">⏳</p>
        <p className="text-sm text-muted-foreground">You've answered everything — waiting on your opponent to finish.</p>
      </div>
    );
  }

  const q = match.questions[nextIndex]!;
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Button size="sm" variant="ghost" onClick={onBack}>← Back</Button>
        <span className="text-xs text-muted-foreground">Question {nextIndex + 1} of {match.questions.length}</span>
      </div>
      <p className="text-lg font-medium text-center py-2">{q.q}</p>
      <div className="grid gap-2">
        {q.options.map((opt, i) => (
          <Button key={i} variant="secondary" disabled={submitting} onClick={() => void answer(nextIndex, i)} className="justify-start h-auto py-3 text-left">
            {opt}
          </Button>
        ))}
      </div>
    </div>
  );
}
