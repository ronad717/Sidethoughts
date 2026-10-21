import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/lib/session";
import { RefreshCw, Lightbulb } from "lucide-react";
import { Button } from "@/components/ui/button";

type Daily = { day: string; visitors: number; accounts: number; messages: number };
type Country = { country: string; visitors: number };
type Analytics = {
  unique_visitors: number; interactive_visitors: number; total_visits: number; visitors_24h: number; returning_visitors: number;
  average_time_seconds: number;
  total_accounts: number; accounts_24h: number; accounts_7d: number;
  total_messages: number; messages_24h: number; messages_vent: number; messages_chat: number; messages_other: number;
  total_dms: number; online_now: number; active_bans: number; open_reports: number;
  pending_appeals: number; feedback_total: number; countries: Country[]; daily: Daily[];
  diary_accounts_with_entries: number; diary_entries_total: number;
};

export function AnalyticsTab() {
  const { account } = useSession();
  const [data, setData] = useState<Analytics | null>(null);
  const [loading, setLoading] = useState(true);

  async function load() {
    if (!account) return;
    setLoading(true);
    const { data: res, error } = await supabase.rpc("get_site_analytics", { _caller_code: account.account_number });
    if (!error && res) setData(res as unknown as Analytics);
    setLoading(false);
  }

  useEffect(() => { load(); const t = setInterval(load, 60_000); return () => clearInterval(t);
    /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [account?.account_number]);

  if (loading && !data) return <div className="text-sm text-muted-foreground">Loading analytics…</div>;
  if (!data) return <div className="text-sm text-muted-foreground">Analytics unavailable.</div>;

  const max = Math.max(1, ...data.daily.map(d => Math.max(d.visitors, d.messages, d.accounts)));
  const avgMinutes = Math.floor((data.average_time_seconds ?? 0) / 60);
  const avgSeconds = Math.round((data.average_time_seconds ?? 0) % 60);

  const tips = [
    data.interactive_visitors < 10 ? "Invite a few trusted people to try the site and give feedback on the first-time experience." : "Your visitor base is growing — keep the landing experience simple and fast.",
    data.returning_visitors < Math.max(1, data.interactive_visitors * 0.2) ? "Returning visitors are low. Add a small reason to come back, such as rotating prompts, new rooms, or community events." : "People are returning. Keep the features that are bringing them back visible.",
    data.messages_24h < data.interactive_visitors ? "Try a gentle prompt in the room picker so new visitors know what they can do immediately." : "Conversation activity is healthy. Highlight the safest, most welcoming parts of the community.",
    "Share short, non-clickbait clips that show how the site works rather than making exaggerated promises.",
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <p className="text-xs text-muted-foreground">Live site analytics · refreshes every minute</p>
        <Button variant="ghost" size="icon" onClick={load} aria-label="Refresh"><RefreshCw className="w-4 h-4"/></Button>
      </div>

      <Group title="Audience">
        <Stat label="Interactive visitors" value={data.interactive_visitors} accent/>
        <Stat label="Average time on site" value={`${avgMinutes}m ${avgSeconds}s`}/>
        <Stat label="Visitors (24h)" value={data.visitors_24h}/>
        <Stat label="Total visits" value={data.total_visits}/>
        <Stat label="Returning visitors" value={data.returning_visitors}/>
        <Stat label="Accounts" value={data.total_accounts}/>
        <Stat label="New accounts (24h)" value={data.accounts_24h}/>
        <Stat label="New accounts (7d)" value={data.accounts_7d}/>
      </Group>

      <Group title="Activity">
        <Stat label="Messages (24h)" value={data.messages_24h} accent/>
        <Stat label="Messages total" value={data.total_messages}/>
        <Stat label="Vent messages" value={data.messages_vent}/>
        <Stat label="Chat messages" value={data.messages_chat}/>
        {data.messages_other > 0 && <Stat label="Custom room messages" value={data.messages_other}/>}
        <Stat label="DMs sent" value={data.total_dms}/>
        <Stat label="Feedback received" value={data.feedback_total}/>
      </Group>

      <Group title="Diary">
        <Stat label="People with a diary entry" value={data.diary_accounts_with_entries} accent/>
        <Stat label="Total diary entries" value={data.diary_entries_total}/>
      </Group>
      <p className="-mt-4 text-[11px] text-muted-foreground">Counts only — there is no way to read anyone's actual diary content from here.</p>

      <Group title="Moderation">
        <Stat label="Active bans" value={data.active_bans}/>
        <Stat label="Open reports" value={data.open_reports}/>
        <Stat label="Pending appeals" value={data.pending_appeals}/>
      </Group>

      <div>
        <h3 className="text-sm font-semibold text-foreground mb-3">Visitors by country</h3>
        <div className="rounded-xl border border-border bg-card p-3 space-y-2">
          {(data.countries ?? []).slice(0, 12).map(c => {
            const peak = Math.max(1, ...(data.countries ?? []).map(x => x.visitors));
            return <div key={c.country} className="flex items-center gap-2 text-xs">
              <span className="w-12 text-muted-foreground">{c.country}</span>
              <div className="h-2 flex-1 rounded-full bg-muted overflow-hidden">
                <div className="h-full rounded-full bg-primary" style={{ width: `${(c.visitors / peak) * 100}%` }}/>
              </div>
              <span className="w-8 text-right tabular-nums">{c.visitors}</span>
            </div>;
          })}
          {(data.countries ?? []).length === 0 && <div className="text-xs text-muted-foreground">Country data will appear as new visitors arrive.</div>}
        </div>
      </div>

      <div>
        <h3 className="text-sm font-semibold text-foreground mb-3">Last 14 days</h3>
        <div className="rounded-xl border border-border bg-card p-3">
          <div className="flex items-end gap-1 h-44 border-b border-border/70 px-1">
            {data.daily.map(d => (
              <div key={d.day} className="flex-1 h-full flex flex-col justify-end group min-w-0" title={`${d.day}\n${d.visitors} visitors · ${d.accounts} accounts · ${d.messages} messages`}>
                <div className="flex items-end gap-px h-full">
                  <div className="w-1/2 min-w-0 rounded-t bg-primary/40" style={{ height: `${Math.max(d.visitors ? 5 : 1, (d.visitors / max) * 100)}%` }}/>
                  <div className="w-1/2 min-w-0 rounded-t bg-primary/80" style={{ height: `${Math.max(d.messages ? 5 : 1, (d.messages / max) * 100)}%` }}/>
                </div>
                <div className="text-[8px] text-muted-foreground text-center mt-1 truncate">{d.day.slice(5)}</div>
              </div>
            ))}
            {data.daily.length === 0 && <div className="w-full text-center text-xs text-muted-foreground self-center">No daily data yet.</div>}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-4 text-[11px] text-muted-foreground">
            <span><span className="inline-block w-2 h-2 rounded-sm bg-primary/40 mr-1"/>Visitors</span>
            <span><span className="inline-block w-2 h-2 rounded-sm bg-primary/80 mr-1"/>Messages</span>
            <span className="ml-auto">{data.daily[0]?.day} → {data.daily[data.daily.length - 1]?.day}</span>
          </div>
        </div>
      </div>

      <div>
        <h3 className="text-sm font-semibold text-foreground mb-3 flex items-center gap-2"><Lightbulb className="w-4 h-4"/>Growth tips</h3>
        <div className="space-y-2">
          {tips.map((tip, i) => <div key={i} className="rounded-xl border border-border bg-card p-3 text-sm text-muted-foreground">{tip}</div>)}
        </div>
      </div>
    </div>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return <div><h3 className="text-sm font-semibold text-foreground mb-2">{title}</h3><div className="grid grid-cols-2 gap-2">{children}</div></div>;
}

function Stat({ label, value, accent }: { label: string; value: number | string; accent?: boolean }) {
  return <div className={`rounded-xl border p-3 ${accent ? "border-primary/40 bg-primary/5" : "border-border bg-card"}`}>
    <div className="text-xl font-semibold text-foreground tabular-nums">{value ?? 0}</div>
    <div className="text-[11px] text-muted-foreground mt-0.5">{label}</div>
  </div>;
}
