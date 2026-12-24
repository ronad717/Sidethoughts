import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { supabase } from "@/integrations/supabase/client";
import { loadSiteConfig } from "@/lib/site-config";

type ActiveHoliday = { id: string; name: string; emoji: string; accent_color: string | null };

function calendarHoliday(): ActiveHoliday | null {
  const now = new Date();
  const month = now.getMonth();
  const day = now.getDate();
  if ((month === 11 && day <= 26) || (month === 0 && day <= 7)) {
    return { id: "calendar-winter", name: "Christmas", emoji: "🎄", accent_color: "#d6b46a" };
  }
  return null;
}

const SNOWFLAKES = Array.from({ length: 76 }, (_, i) => ({
  left: (i * 37 + 11) % 100,
  delay: -((i * 1.37) % 19),
  duration: 13 + (i % 9) * 2.4,
  size: 8 + (i % 5) * 3,
}));

export function SeasonalDecorations() {
  const [holiday, setHoliday] = useState<ActiveHoliday | null>(() => calendarHoliday());
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    let alive = true;
    async function load() {
      const [{ data, error }, config] = await Promise.all([
        supabase.rpc("get_active_holiday"),
        loadSiteConfig(),
      ]);
      if (!alive) return;
      // During the winter holiday window, always show the winter theme even if
      // the database has a stale or differently configured active-holiday row.
      const winterHoliday = calendarHoliday();
      if (winterHoliday) {
        setHoliday(winterHoliday);
      } else if (!error && Array.isArray(data) && data.length > 0) {
        setHoliday(data[0] as ActiveHoliday);
      } else {
        setHoliday(null);
      }
      // Winter snowfall is the requested seasonal effect; do not let a stale
      // site-wide decoration toggle silently hide the Christmas snow layer.
      setVisible(winterHoliday ? true : config.seasonalReskinsVisible !== false);
    }
    void load();
    const onConfig = (event: Event) => {
      const detail = (event as CustomEvent<{ seasonalReskinsVisible?: boolean }>).detail;
      if (detail && typeof detail.seasonalReskinsVisible === "boolean") {
        setVisible(detail.seasonalReskinsVisible);
      }
    };
    window.addEventListener("site-config-updated", onConfig);
    const refresh = window.setInterval(() => void load(), 30 * 60 * 1000);
    return () => {
      alive = false;
      window.clearInterval(refresh);
      window.removeEventListener("site-config-updated", onConfig);
    };
  }, []);

  const activeHoliday = calendarHoliday() ?? holiday;
  const name = activeHoliday?.name.toLowerCase() ?? "";

  // Give actual chat message bubbles a tiny settled-snow edge. The observer
  // also catches messages added after the conversation initially renders.
  useEffect(() => {
    if (!holiday || !/christmas|winter holidays/i.test(holiday.name) || !visible) return;
    const selector = '[data-message-bubble], .message-bubble, .chat-bubble, .chat-message, [class*="message-bubble"], [class*="chat-message"]';
    const decorate = (root: ParentNode) => {
      root.querySelectorAll<HTMLElement>(selector).forEach((node) => node.classList.add("seasonal-snowcap"));
    };
    decorate(document);
    const observer = new MutationObserver((records) => {
      records.forEach((record) => record.addedNodes.forEach((node) => {
        if (node instanceof HTMLElement) {
          if (node.matches(selector)) node.classList.add("seasonal-snowcap");
          decorate(node);
        }
      }));
    });
    observer.observe(document.body, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      document.querySelectorAll(".seasonal-snowcap").forEach((node) => node.classList.remove("seasonal-snowcap"));
    };
  }, [holiday, visible]);

  if (!activeHoliday || (!calendarHoliday() && !visible)) return null;
  const theme = /ramadan/.test(name) ? "ramadan"
    : /eid/.test(name) ? "eid"
    : /christmas|winter holidays/.test(name) ? "christmas"
    : /halloween/.test(name) ? "halloween"
    : /diwali/.test(name) ? "diwali"
    : /lunar new year/.test(name) ? "lunar-new-year"
    : "festive";

  return createPortal(
    <div aria-hidden="true" className={`seasonal-decor seasonal-${theme}`}
      style={{ "--seasonal-accent": activeHoliday.accent_color || "#d6b46a", zIndex: 2147483000, position: "fixed", inset: 0, pointerEvents: "none", overflow: "hidden" } as React.CSSProperties}>
      <div style={{ position: "fixed", top: 8, left: "50%", transform: "translateX(-50%)", zIndex: 2147483647, padding: "6px 12px", borderRadius: 999, background: "#064e3b", color: "#fff", font: "bold 12px/1.2 sans-serif", boxShadow: "0 2px 12px #0008" }}>SEASONAL LAYER ACTIVE</div>
      {theme === "christmas" && <>
        <div className="seasonal-garland"><span>✦</span><span>🔴</span><span>✦</span><span>🟡</span><span>✦</span><span>🔴</span><span>✦</span><span>🟡</span><span>✦</span></div>
        <div className="seasonal-corner seasonal-left">🎄</div>
        <div className="seasonal-corner seasonal-right">🎄</div>
        <div className="seasonal-snow">{SNOWFLAKES.map((f, i) =>
          <span key={i} style={{ position: "absolute", left: `${f.left}%`, top: "-12vh", animationDelay: `${f.delay}s`, animationDuration: `${f.duration}s`, fontSize: `${f.size}px` }}>❄</span>)}</div>
      </>}
      {theme === "ramadan" && <>
        <div className="seasonal-moon">☾</div>
        <div className="seasonal-lantern seasonal-left">🏮</div>
        <div className="seasonal-lantern seasonal-right">🏮</div>
        <div className="seasonal-stars">✦　·　✧　　·　✦　　✧　·　✦</div>
      </>}
      {theme === "eid" && <>
        <div className="seasonal-moon">☾</div>
        <div className="seasonal-lantern seasonal-left">🏮</div>
        <div className="seasonal-lantern seasonal-right">🏮</div>
        <div className="seasonal-stars">✧　✦　·　✧　✦　·　✧</div>
      </>}
      {theme === "halloween" && <div className="seasonal-garland seasonal-halloween-garland"><span>🕸️</span><span>🎃</span><span>🦇</span><span>🎃</span><span>🕸️</span></div>}
      {theme === "diwali" && <div className="seasonal-garland seasonal-diwali-garland"><span>🪔</span><span>✦</span><span>🪔</span><span>✧</span><span>🪔</span></div>}
      {theme === "lunar-new-year" && <div className="seasonal-garland seasonal-lunar-garland"><span>🏮</span><span>🧧</span><span>🏮</span><span>🧧</span><span>🏮</span></div>}
      {theme === "festive" && <div className="seasonal-stars">✧　✦　·　✧　✦　·　✧</div>}
    </div>,
    document.body
  );
}
