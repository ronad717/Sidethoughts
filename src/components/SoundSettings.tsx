import { useEffect, useState } from "react";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { soundEnabled, setSoundEnabled, playSound, soundVolume, setSoundVolume } from "@/lib/sounds";
import { useSession } from "@/lib/session";

export function SoundSettings() {
  const { account } = useSession();
  const [on, setOn] = useState(true);
  const [volume, setVolume] = useState(82);
  useEffect(() => { setOn(soundEnabled()); setVolume(Math.round(soundVolume() * 100)); }, []);
  const isMod = !!(account?.is_creator || account?.is_moderator);
  const change = (value: number) => { const v = Math.max(0, Math.min(100, value)); setVolume(v); setSoundVolume(v / 100); setOn(true); };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between rounded-xl border border-border bg-card p-4">
        <div><Label htmlFor="snd">Notification sounds</Label><p className="text-xs text-muted-foreground mt-1">Turn notification sounds on or off.</p></div>
        <Switch id="snd" checked={on} onCheckedChange={v => { setOn(v); setSoundEnabled(v); if (v) playSound("dm"); }}/>
      </div>
      <div className="rounded-xl border border-border bg-card p-4 space-y-4">
        <div className="flex items-center justify-between"><div><Label>Notification loudness</Label><p className="text-xs text-muted-foreground mt-1">Drag the slider or use the buttons. Tap Test to hear the exact level.</p></div><span className="text-sm font-semibold tabular-nums">{volume}%</span></div>
        <Slider value={[volume]} min={0} max={100} step={1} onValueChange={v => change(v[0] ?? 82)} onValueCommit={() => playSound("dm")} aria-label="Notification loudness" />
        <div className="grid grid-cols-4 gap-2"><Button variant="outline" size="sm" onClick={() => change(volume - 10)}>-10</Button><Button variant="outline" size="sm" onClick={() => change(volume - 1)}>-1</Button><Button variant="outline" size="sm" onClick={() => change(volume + 1)}>+1</Button><Button variant="outline" size="sm" onClick={() => change(volume + 10)}>+10</Button></div>
        <div className="flex gap-2"><Button variant="secondary" className="flex-1" onClick={() => playSound("dm")}>🔊 Test sound</Button><Button variant="ghost" onClick={() => change(82)}>Reset</Button></div>
      </div>
      <div className="text-sm text-muted-foreground space-y-1"><p className="text-foreground font-medium">You'll hear a sound for:</p><ul className="list-disc pl-5 space-y-0.5"><li>New direct messages</li><li>New friend requests</li><li>New feature polls</li>{isMod && <li>New user reports, mod messages, and ban appeals</li>}{account?.is_creator && <li>New feedback</li>}</ul></div>
    </div>
  );
}
