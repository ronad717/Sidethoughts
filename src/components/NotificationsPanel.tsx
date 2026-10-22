import { useCallback, useEffect, useState } from "react";
import { Bell, CheckCheck, Clock3 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/lib/session";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

interface NotificationRow {
  id: string;
  content: string;
  created_at: string;
  read: boolean;
}

export function NotificationsPanel({
  open,
  onOpenChange,
  onUnreadChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUnreadChange: (count: number) => void;
}) {
  const { account } = useSession();
  const [rows, setRows] = useState<NotificationRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [working, setWorking] = useState(false);

  const load = useCallback(async () => {
    if (!account) return;
    setLoading((current) => current || rows.length === 0);
    const { data, error } = await supabase.rpc("list_notification_center", {
      _caller_code: account.account_number,
    });
    setLoading(false);
    if (error) {
      toast.error("Couldn't load your notifications.");
      return;
    }
    const list = (data as NotificationRow[]) ?? [];
    setRows(list);
    onUnreadChange(list.filter((n) => !n.read).length);
  }, [account?.account_number, onUnreadChange, rows.length]);

  useEffect(() => {
    if (!open) return;
    void load();
    const timer = window.setInterval(() => { void load(); }, 8000);
    return () => window.clearInterval(timer);
  }, [open, load]);

  async function markRead(ids: string[]) {
    if (!account || ids.length === 0 || working) return;
    setWorking(true);
    const { error } = await supabase.rpc("mark_notifications_read", {
      _caller_code: account.account_number,
      _ids: ids,
    });
    setWorking(false);
    if (error) {
      toast.error("Couldn't update notifications. Please try again.");
      return;
    }
    const idSet = new Set(ids);
    const next = rows.map((n) => idSet.has(n.id) ? { ...n, read: true } : n);
    setRows(next);
    onUnreadChange(next.filter((n) => !n.read).length);
  }

  const unreadRows = rows.filter((n) => !n.read);
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full sm:max-w-md flex flex-col p-0">
        <SheetHeader className="p-4 border-b border-border">
          <SheetTitle className="flex items-center gap-2">
            <Bell className="w-5 h-5" /> Notifications
            {unreadRows.length > 0 && (
              <span className="rounded-full bg-primary text-primary-foreground text-xs px-2 py-0.5">{unreadRows.length} new</span>
            )}
          </SheetTitle>
        </SheetHeader>
        <div className="flex items-center justify-between gap-2 p-3 border-b border-border">
          <p className="text-xs text-muted-foreground">Your latest notifications are saved here.</p>
          <Button size="sm" variant="ghost" className="shrink-0" disabled={working || unreadRows.length === 0} onClick={() => void markRead(unreadRows.map((n) => n.id))}>
            <CheckCheck className="w-4 h-4 mr-1" /> Mark all read
          </Button>
        </div>
        <div className="flex-1 overflow-y-auto">
          {loading && <div className="p-6 text-center text-sm text-muted-foreground">Loading notifications…</div>}
          {!loading && rows.length === 0 && (
            <div className="p-8 text-center space-y-2">
              <Bell className="w-8 h-8 mx-auto text-muted-foreground/60" />
              <p className="text-sm font-medium">You're all caught up</p>
              <p className="text-xs text-muted-foreground">New notifications will appear here.</p>
            </div>
          )}
          {rows.map((n) => (
            <div key={n.id} className={`flex gap-3 px-4 py-3 border-b border-border ${n.read ? "opacity-70" : "bg-primary/5"}`}>
              <div className={`mt-1.5 h-2 w-2 rounded-full shrink-0 ${n.read ? "bg-muted-foreground/30" : "bg-primary"}`} />
              <div className="min-w-0 flex-1">
                <p className="text-sm whitespace-pre-wrap break-words">{n.content}</p>
                <p className="mt-1 text-[11px] text-muted-foreground flex items-center gap-1">
                  <Clock3 className="w-3 h-3" />
                  {new Date(n.created_at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}
                  {!n.read && <span className="ml-1">· Unread</span>}
                </p>
              </div>
              {!n.read && (
                <Button size="sm" variant="ghost" className="shrink-0 h-7 px-2 text-xs" disabled={working} onClick={() => void markRead([n.id])}>
                  Read
                </Button>
              )}
            </div>
          ))}
          {!loading && rows.length > 0 && <p className="p-3 text-center text-[11px] text-muted-foreground">You're viewing your notification history.</p>}
        </div>
      </SheetContent>
    </Sheet>
  );
}
