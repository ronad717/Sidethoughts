import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useSession } from "@/lib/session";
import { supabase } from "@/integrations/supabase/client";
import { Swords } from "lucide-react";
import { toast } from "sonner";
import { useBest } from "@/games/kit";

// Available for every game (not just chess/tic-tac-toe/connect four): a lightweight, universal
// way to "play together or compete" without needing a dedicated real-time match for each game —
// it sends a friend a DM with your current best score for this game, so they can open the same
// game and try to beat it. For the handful of games with real head-to-head play (chess), this
// sits alongside the game's own online invite, not instead of it.
export function ChallengeButton({ slug, title, emoji }: { slug: string; title: string; emoji: string }) {
  const { account } = useSession();
  const [best] = useBest(slug);
  const [open, setOpen] = useState(false);
  const [friends, setFriends] = useState<{ id: string; username: string }[]>([]);
  const [sent, setSent] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !account) return;
    void supabase.rpc("list_my_friends", { _caller_code: account.account_number }).then(({ data }) => {
      setFriends((data as { id: string; username: string }[]) ?? []);
    });
  }, [open, account?.account_number]);

  async function challenge(friendId: string, friendName: string) {
    if (!account) return;
    const content = best > 0
      ? `🎮 Challenge! I scored ${best} in ${emoji} ${title} — think you can beat it? Find it in the games hub.`
      : `🎮 Want to play ${emoji} ${title} together? Open the games hub and give it a go!`;
    const { error } = await supabase.rpc("send_dm", { _caller_code: account.account_number, _recipient_id: friendId, _content: content });
    if (error) { toast.error(error.message); return; }
    setSent(friendId);
    toast.success(`Challenge sent to ${friendName}.`);
    setTimeout(() => setOpen(false), 700);
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button size="sm" variant="secondary" className="gap-1.5">
          <Swords className="w-3.5 h-3.5"/> Challenge a friend
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-64 p-2">
        <p className="px-1 pb-1.5 text-xs text-muted-foreground">Send a friend your score and see if they can beat it.</p>
        {friends.length === 0 && <p className="px-1 py-2 text-xs text-muted-foreground">Add some friends first — use the ⋯ menu on a message.</p>}
        <div className="max-h-56 overflow-y-auto space-y-1">
          {friends.map((f) => (
            <button
              key={f.id}
              onClick={() => challenge(f.id, f.username)}
              disabled={sent === f.id}
              className="w-full text-left px-2 py-1.5 rounded-md text-sm hover:bg-muted/60 disabled:opacity-50"
            >
              {sent === f.id ? `Sent to ${f.username} ✓` : f.username}
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
