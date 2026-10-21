import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/lib/session";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { formatDuration } from "@/lib/anon";

interface DM {
  id: string; sender_id: string; recipient_id: string; sender_username: string;
  content: string | null; gif_url: string | null; read: boolean; created_at: string;
}
interface FriendRow { id: string; username: string; is_banned?: boolean; ban_lift_at?: string | null; last_at: string; unread_count?: number; }

// Same reasoning as the chat room's version: a dead GIF link shouldn't look like sending is
// broken — show a clear, honest fallback instead of a silently blank image.
function DmGifImage({ src }: { src: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return <div className="rounded-md bg-muted/40 px-2 py-1.5 text-[11px] text-muted-foreground mt-1 max-w-[180px]">GIF unavailable</div>;
  }
  return <img src={src} loading="lazy" onError={() => setFailed(true)} className="rounded-md max-h-40 max-w-full w-auto mt-1" alt=""/>;
}

export function DMsPanel({ open, onOpenChange, onUnreadChange }: { open: boolean; onOpenChange: (o: boolean) => void; onUnreadChange: (n: number) => void; }) {
  const { account } = useSession();
  const [friends, setFriends] = useState<FriendRow[]>([]);
  const [thread, setThread] = useState<FriendRow | null>(null);
  const [messages, setMessages] = useState<DM[]>([]);
  const [input, setInput] = useState("");

  async function loadFriends() {
    if (!account) return;
    const { data: rows } = await supabase.rpc("list_my_friends", { _caller_code: account.account_number });
    const list = (rows as FriendRow[]) ?? [];
    setFriends(list);
    const unread = list.reduce((s, f) => s + (f.unread_count ?? 0), 0);
    onUnreadChange(unread);
  }

  useEffect(() => {
    if (!account) return;
    loadFriends();
    const t = setInterval(() => loadFriends(), 8000);
    return () => { clearInterval(t); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account?.id]);

  async function openThread(f: FriendRow) {
    if (!account) return;
    setThread(f);
    const { data } = await supabase.rpc("list_dm_thread", { _caller_code: account.account_number, _other_id: f.id });
    setMessages((data as DM[]) ?? []);
    await supabase.rpc("mark_dm_thread_read", { _caller_code: account.account_number, _other_id: f.id });
    loadFriends();
  }

  async function send() {
    if (!thread || !account || !input.trim()) return;
    const text = input.trim();
    const words = text.split(/\s+/).filter(Boolean).length;
    if (!account.is_creator && words > 300) {
      toast.error("Messages are limited to 300 words.");
      return;
    }
    setInput("");
    const { error } = await supabase.rpc("send_dm", { _caller_code: account.account_number, _recipient_id: thread.id, _content: text });
    if (error) {
      toast.error(error.message === "recipient has DMs off" ? "This user turned DMs off." : error.message || "Couldn't send that message.");
      return;
    }
    openThread(thread);
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full sm:max-w-md flex flex-col p-0">
        <SheetHeader className="p-4 border-b border-border">
          <SheetTitle className="flex items-center gap-2">
            {thread ? `DM · ${thread.username}` : "Messages"}
            {thread && (
              <Button
                size="sm" variant="ghost" className="h-7 px-2 text-xs ml-auto mr-14"
                onClick={async () => {
                  if (!account) return;
                  if (!window.confirm(`Invite ${thread.username} to a game of chess?`)) return;
                  const { error } = await supabase.rpc("send_chess_invite", { _caller_code: account.account_number, _to_id: thread.id });
                  if (error) { toast.error(error.message); return; }
                  toast.success(`Chess invite sent to ${thread.username}. Find it in Quiet Space → Chess.`);
                }}
              >♟️ Invite to chess</Button>
            )}
          </SheetTitle>
        </SheetHeader>
        {!thread ? (
          <div className="flex-1 overflow-y-auto">
            {friends.length === 0 && <div className="p-8 text-center text-sm text-muted-foreground">No friends yet. Accept a friend request to start messaging.</div>}
            {friends.map(f => (
              <button key={f.id} onClick={() => openThread(f)} className="w-full text-left px-4 py-3 border-b border-border hover:bg-secondary flex items-center gap-2">
                <div className="flex-1 min-w-0">
                  <div className="font-medium text-foreground flex items-center gap-2 min-w-0">
                    <span className="truncate">{f.username}</span>
                    {f.is_banned && f.ban_lift_at && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-destructive/20 text-destructive">
                        banned · {formatDuration(new Date(f.ban_lift_at).getTime() - Date.now())} left
                      </span>
                    )}
                  </div>
                </div>
                {(f.unread_count ?? 0) > 0 && (
                  <span className="text-[10px] bg-primary text-primary-foreground rounded-full min-w-5 h-5 grid place-items-center px-1.5 font-semibold">
                    +{f.unread_count}
                  </span>
                )}
              </button>
            ))}
          </div>
        ) : (
          <>
            <div className="p-2 border-b border-border">
              <button className="text-xs text-muted-foreground hover:text-foreground" onClick={() => setThread(null)}>← back</button>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {messages.map(m => (
                <div key={m.id} className={`flex ${m.sender_id === account?.id ? "justify-end" : "justify-start"}`}>
                  <div className={`max-w-[80%] rounded-2xl border px-3 py-2 ${m.sender_id === account?.id ? "border-primary/60 bg-accent/40" : "border-border bg-card"}`}>
                    {m.content && <div className="text-sm break-words whitespace-pre-wrap">{m.content}</div>}
                    {m.gif_url && <DmGifImage src={m.gif_url}/>}
                    <div className="text-[10px] text-muted-foreground mt-1">{new Date(m.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</div>
                  </div>
                </div>
              ))}
            </div>
            <div className="p-2 border-t border-border flex gap-2">
              <Input value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => { if (e.key === "Enter") send(); }} placeholder="type a message..."/>
              <Button onClick={send}>Send</Button>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}