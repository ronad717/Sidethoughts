import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { loadSiteConfig } from "@/lib/site-config";

type ActiveHoliday = { id: string; name: string; emoji: string; accent_color: string | null };
const SNOWFLAKES = Array.from({ length: 24 }, (_, i) => ({
  left: (i * 37 + 11) % 100, delay: -((i * 1.7) % 14),
  duration: 10 + (i % 7) * 2, size: 10 + (i % 4) * 4,
}));

export function SeasonalDecorations() {
  const [holiday, setHoliday] = useState<ActiveHoliday | null>(null);
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    let alive = true;
    async function load() {
      const [{ data }, config] = await Promise.all([supabase.rpc("get_active_holiday"), loadSiteConfig()]);
      if (!alive) return;
      setHoliday(Array.isArray(data) && data.length ? data[0] as ActiveHoliday : null);
      setVisible(config.seasonalReskinsVisible !== false);
    }
    void load();
    const onConfig = (event: Event) => {
      const detail = (event as CustomEvent<{ seasonalReskinsVisible?: boolean }>).detail;
      if (detail && typeof detail.seasonalReskinsVisible === "boolean") setVisible(detail.seasonalReskinsVisible);
    };
    window.addEventListener("site-config-updated", onConfig);
    const refresh = window.setInterval(() => void load(), 30 * 60 * 1000);
    return () => { alive = false; window.clearInterval(refresh); window.removeEventListener("site-config-updated", onConfig); };
  }, []);
  if (!holiday || !visible) return null;
  const name = holiday.name.toLowerCase();
  const theme = /ramadan/.test(name) ? "ramadan"
    : /eid/.test(name) ? "eid"
    : /christmas|winter holidays/.test(name) ? "christmas"
    : /halloween/.test(name) ? "halloween"
    : /diwali/.test(name) ? "diwali"
    : /lunar new year/.test(name) ? "lunar-new-year" : "festive";
  return (
    <div aria-hidden="true" className={`seasonal-decor seasonal-${theme}`}
      style={{ "--seasonal-accent": holiday.accent_color || "#d6b46a" } as React.CSSProperties}>
      {theme === "christmas" && <>
        <div className="seasonal-garland"><span>✦</span><span>🔴</span><span>✦</span><span>🟡</span><span>✦</span><span>🔴</span><span>✦</span><span>🟡</span><span>✦</span></div>
        <div className="seasonal-corner seasonal-left">🎄</div><div className="seasonal-corner seasonal-right">🎄</div>
        <div className="seasonal-snow">{SNOWFLAKES.map((f, i) =>
          <span key={i} style={{ left: `${f.left}%`, animationDelay: `${f.delay}s`, animationDuration: `${f.duration}s`, fontSize: `${f.size}px` }}>❄</span>)}</div>
      </>}
      {theme === "ramadan" && <>
        <div className="seasonal-moon">☾</div>
        <div className="seasonal-lantern seasonal-left">🏮</div><div className="seasonal-lantern seasonal-right">🏮</div>
        <div className="seasonal-stars">✦　·　✧　　·　✦　　✧　·　✦</div>
      </>}
      {theme === "eid" && <>
        <div className="seasonal-moon">☾</div>
        <div className="seasonal-lantern seasonal-left">🏮</div><div className="seasonal-lantern seasonal-right">🏮</div>
        <div className="seasonal-stars">✧　✦　·　✧　✦　·　✧</div>
      </>}
      {theme === "halloween" && <div className="seasonal-garland seasonal-halloween-garland"><span>🕸️</span><span>🎃</span><span>🦇</span><span>🎃</span><span>🕸️</span></div>}
      {theme === "diwali" && <div className="seasonal-garland seasonal-diwali-garland"><span>🪔</span><span>✦</span><span>🪔</span><span>✧</span><span>🪔</span></div>}
      {theme === "lunar-new-year" && <div className="seasonal-garland seasonal-lunar-garland"><span>🏮</span><span>🧧</span><span>🏮</span><span>🧧</span><span>🏮</span></div>}
      {theme === "festive" && <div className="seasonal-stars">✧　✦　·　✧　✦　·　✧</div>}
    </div>
  );
}
