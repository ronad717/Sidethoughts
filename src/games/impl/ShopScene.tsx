import React from "react";

type Props = { visitor?: string; visitorEmoji?: string; selected?: string; quote?: string; selectedEmoji?: string; offering?: boolean; leaving?: boolean };

export default function ShopScene({ visitor, visitorEmoji, selected, quote, selectedEmoji, offering, leaving }: Props) {
  return (
    <div className="shop-scene relative mb-4 overflow-hidden rounded-2xl border-2 border-[#b88d67] bg-[#e8d6b9] text-[#5c4030]" role="img" aria-label="An animated hand-drawn cozy little shop with a visitor, shelves, plants and a glowing window">
      <style>{`
        .shop-scene { isolation:isolate; box-shadow:inset 0 0 0 4px #f5e8d2, 0 4px 0 #d1b18c; }
        .shop-scene .scene-sun { animation:sun-breathe 4s ease-in-out infinite; transform-origin:75% 28%; }
        .shop-scene .scene-dust { animation:dust-float 6s ease-in-out infinite; }
        .shop-scene .scene-dust.delay { animation-delay:-3s; }
        .shop-scene .scene-leaf { transform-origin:50% 100%; animation:leaf-sway 3.5s ease-in-out infinite; }
        .shop-scene .scene-bell { transform-origin:50% 0%; animation:bell-sway 5s ease-in-out infinite; }
        .shop-scene .scene-person { transform-origin:50% 100%; animation:person-breathe 3s ease-in-out infinite; transition:opacity .55s ease, transform .65s ease; }\n        .shop-scene .scene-person.is-leaving { opacity:0; transform:translate(100px, 30px) scale(.78); }\n        .shop-scene .scene-person.is-arriving { animation:person-arrive .65s ease-out both, person-breathe 3s ease-in-out .65s infinite; }\n        .shop-scene .floating-object { position:absolute; z-index:20; left:48%; top:61%; font-size:2rem; pointer-events:none; animation:object-fly .8s cubic-bezier(.2,.7,.25,1) both; filter:drop-shadow(0 3px 2px #7d563955); }\n        .shop-scene .speech-bubble { position:absolute; z-index:10; left:40%; top:20%; max-width:55%; border:2px solid #9c7454; border-radius:16px; background:#fff9ed; padding:8px 12px; font-size:clamp(10px,2.4vw,14px); line-height:1.3; box-shadow:2px 3px 0 #b88d6733; }\n        .shop-scene .speech-bubble:after { content:""; position:absolute; left:20px; bottom:-8px; width:12px; height:12px; background:#fff9ed; border-right:2px solid #9c7454; border-bottom:2px solid #9c7454; transform:rotate(45deg); }
        .shop-scene .scene-steam { animation:steam-rise 3s ease-out infinite; }
        .shop-scene .scene-heart { animation:heart-pop 2.4s ease-in-out infinite; transform-origin:center; }
        @keyframes person-arrive { from{opacity:0;transform:translate(70px,15px) scale(.8)} to{opacity:1;transform:translate(0,0) scale(1)} }\n        @keyframes object-fly { 0%{opacity:1;transform:translate(0,30px) scale(.85) rotate(-12deg)} 65%{opacity:1;transform:translate(40px,-48px) scale(1.15) rotate(8deg)} 100%{opacity:0;transform:translate(65px,-65px) scale(.55) rotate(20deg)} }\n        @keyframes sun-breathe { 0%,100%{opacity:.65;transform:scale(1)} 50%{opacity:1;transform:scale(1.05)} }
        @keyframes dust-float { 0%,100%{transform:translate(0,4px);opacity:.2} 50%{transform:translate(7px,-10px);opacity:.8} }
        @keyframes leaf-sway { 0%,100%{transform:rotate(-3deg)} 50%{transform:rotate(5deg)} }
        @keyframes bell-sway { 0%,90%,100%{transform:rotate(0)} 93%{transform:rotate(12deg)} 96%{transform:rotate(-9deg)} }
        @keyframes person-breathe { 0%,100%{transform:translateY(0)} 50%{transform:translateY(-2px)} }
        @keyframes steam-rise { 0%{opacity:0;transform:translateY(5px)} 30%{opacity:.7} 100%{opacity:0;transform:translateY(-13px)} }
        @keyframes heart-pop { 0%,100%{opacity:.45;transform:scale(.85) translateY(2px)} 50%{opacity:1;transform:scale(1.12) translateY(-3px)} }
        @media (prefers-reduced-motion: reduce) { .shop-scene * { animation:none !important; } }
      `}</style>
      <div className="absolute left-3 top-3 z-10 rounded-full border border-[#b88d67] bg-[#fff7e8]/90 px-3 py-1 text-[11px] font-semibold tracking-wide shadow-sm">OPEN · COME AS YOU ARE</div>
      {visitor && quote && <div className="speech-bubble">{visitor}: “{quote}”</div>}\n      {offering && selectedEmoji && <div key={selectedEmoji} className="floating-object" aria-hidden="true">{selectedEmoji}</div>}\n      <svg viewBox="0 0 620 300" className="block w-full" aria-hidden="true">
        <defs>
          <linearGradient id="shop-wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f8edda"/><stop offset="1" stopColor="#ead2ad"/></linearGradient>
          <linearGradient id="shop-window" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#f7d99b"/><stop offset="1" stopColor="#d99d79"/></linearGradient>
        </defs>
        <rect width="620" height="300" fill="url(#shop-wall)"/>
        <path d="M0 235 Q145 226 310 237 T620 232 V300 H0Z" fill="#c99e76" stroke="#8f674b" strokeWidth="2"/>
        <path d="M0 257 Q150 248 300 260 T620 253 M0 282 Q170 274 340 286 T620 278" fill="none" stroke="#ad805e" strokeWidth="2" opacity=".7"/>
        <path d="M15 52 Q60 35 110 52 L110 176 L15 176Z" fill="#b88b65" stroke="#76523e" strokeWidth="3"/>
        <path d="M23 60 Q60 47 102 60 L102 166 L23 166Z" fill="#d8e4d0" stroke="#76523e" strokeWidth="2"/>
        <path d="M62 58 V166 M24 111 H101" stroke="#a77955" strokeWidth="4"/>
        <path d="M29 69 Q54 62 92 68" fill="none" stroke="#fff7df" strokeWidth="3" opacity=".8"/>
        <circle className="scene-sun" cx="77" cy="82" r="17" fill="#f6c66f"/>
        <path d="M26 153 Q40 140 52 153 T78 153 T100 151" fill="none" stroke="#a1b8a0" strokeWidth="3"/>
        <rect x="144" y="43" width="220" height="104" rx="5" fill="#a77752" stroke="#76523e" strokeWidth="3"/>
        <rect x="152" y="51" width="204" height="88" rx="3" fill="#f6dfb6" stroke="#d1a57a" strokeWidth="2"/>
        <path d="M155 72 Q180 62 205 72 T255 72 T305 72 T354 72" fill="none" stroke="#e7c99f" strokeWidth="2"/>
        <path d="M174 101 Q188 88 203 101 T232 101 T261 101" fill="none" stroke="#c9a57e" strokeWidth="2"/>
        <rect x="174" y="82" width="28" height="39" rx="2" fill="#b6c5a5" stroke="#80664e" strokeWidth="2"/>
        <path d="M188 83 V120 M175 101 H201" stroke="#80664e" strokeWidth="2"/>
        <path d="M276 54 V138 M323 54 V138" stroke="#d3ad81" strokeWidth="2"/>
        <path d="M265 53 Q300 77 334 53" fill="none" stroke="#ba765f" strokeWidth="5"/>
        <path d="M262 55 L262 70 M335 55 L335 70" stroke="#ba765f" strokeWidth="4"/>
        <rect x="397" y="37" width="195" height="142" rx="5" fill="#a77752" stroke="#76523e" strokeWidth="3"/>
        <rect x="406" y="46" width="177" height="124" rx="2" fill="url(#shop-window)" stroke="#f8e7c7" strokeWidth="3"/>
        <path d="M494 47 V169 M407 108 H582" stroke="#a77752" strokeWidth="5"/>
        <path d="M412 53 Q448 46 480 54 M506 53 Q545 45 577 54" stroke="#fff3d7" strokeWidth="3" fill="none"/>
        <circle className="scene-sun" cx="548" cy="78" r="18" fill="#fff0ad" opacity=".85"/>
        <path d="M416 151 Q442 134 466 151 T516 151 T572 151" fill="none" stroke="#b8785d" strokeWidth="3" opacity=".8"/>
        <path d="M420 165 Q450 158 481 165 T575 165" fill="none" stroke="#b8785d" strokeWidth="2"/>
        <path d="M0 205 Q150 194 310 206 T620 201" fill="none" stroke="#9a6d4e" strokeWidth="3"/>
        <path d="M15 207 Q170 200 310 208 T605 205" fill="none" stroke="#f5dfbc" strokeWidth="2"/>
        <g stroke="#76523e" strokeWidth="3" strokeLinejoin="round">
          <path d="M33 210 L33 177 L116 177 L116 210Z" fill="#b57d56"/>
          <path d="M27 177 Q75 166 122 177 L116 186 L33 186Z" fill="#d9a56e"/>
          <path d="M42 177 Q53 150 66 174 Q77 143 90 174 Q103 152 112 177" fill="#8da17a"/>
          <path className="scene-leaf" d="M62 175 Q47 154 49 143 Q68 147 68 172Z" fill="#a6b58b"/>
          <path className="scene-leaf" d="M77 175 Q85 148 100 145 Q100 166 80 177Z" fill="#7f9b76"/>
          <path d="M505 207 L505 183 L558 183 L558 207Z" fill="#c58a61"/>
          <path d="M499 183 Q531 173 564 183 L558 190 L505 190Z" fill="#e4b77e"/>
          <path d="M511 183 Q503 164 515 158 Q527 170 518 183 M526 182 Q527 154 544 154 Q547 173 531 183 M540 183 Q552 165 562 169 Q560 182 545 186" fill="#7f9b76"/>
        </g>
        <g className="scene-bell"><path d="M300 15 V28" stroke="#76523e" strokeWidth="3"/><path d="M289 35 Q290 24 300 24 Q310 24 311 35Z" fill="#d5a85d" stroke="#76523e" strokeWidth="2"/><circle cx="300" cy="36" r="3" fill="#76523e"/></g>
        {visitor && <g className={"scene-person " + (leaving ? "is-leaving" : "is-arriving")} transform="translate(258 145)">
          <ellipse cx="27" cy="72" rx="28" ry="7" fill="#9d7454" opacity=".35"/>
          <path d="M6 42 Q2 66 8 70 L20 70 L23 50 M34 50 L39 70 L51 70 Q55 55 47 41" fill="#806b79" stroke="#654a46" strokeWidth="3" strokeLinejoin="round"/>
          <path d="M5 26 Q1 40 7 53 Q24 64 46 51 L50 30Z" fill="#b67e68" stroke="#654a46" strokeWidth="3"/>
          <path d="M10 30 Q-1 9 17 2 Q37 -5 45 12 L46 33 Q29 42 10 30Z" fill={visitor ? "#b77c62" : "#d2a477"} stroke="#654a46" strokeWidth="3"/>
          <path d="M10 13 Q20 -2 40 10" fill="none" stroke="#654a46" strokeWidth="5" strokeLinecap="round"/>
          <circle cx="19" cy="20" r="2" fill="#493a35"/><circle cx="35" cy="20" r="2" fill="#493a35"/>
          <path d={selected ? "M20 29 Q27 36 35 28" : "M21 29 Q27 31 33 29"} fill="none" stroke="#654a46" strokeWidth="2" strokeLinecap="round"/>
          <path d="M5 40 Q-4 38 -3 29 M48 40 Q58 36 56 28" fill="none" stroke="#654a46" strokeWidth="4" strokeLinecap="round"/>
          <text x="27" y="-8" textAnchor="middle" fontSize="12" fill="#654a46">{visitorEmoji || "♡"}</text>
        </g>}
        <g className="scene-dust" fill="#fff4d5"><circle cx="137" cy="88" r="3"/><circle cx="376" cy="75" r="2.5"/><circle cx="375" cy="190" r="2"/></g>
        <g className="scene-dust delay" fill="#fff4d5"><circle cx="225" cy="168" r="2.5"/><circle cx="365" cy="115" r="2"/><circle cx="580" cy="215" r="3"/></g>
        <g className="scene-heart" transform="translate(320 155)"><path d="M0 7 C-18 -5 -13 -18 -4 -15 L0 -10 L4 -15 C13 -18 18 -5 0 7Z" fill="#c97c70" stroke="#925c4b" strokeWidth="1.5"/></g>
        <g aria-label="Items displayed on the counter" fontSize="22" textAnchor="middle"><rect x="132" y="211" width="254" height="29" rx="8" fill="#f1d9b6" stroke="#9a6d4e" strokeWidth="1.5"/><text x="157" y="233">🌙</text><text x="203" y="233">🗝️</text><text x="249" y="233">🎵</text><text x="295" y="233">🌼</text><text x="341" y="233">🧵</text><text x="367" y="233">⭐</text></g>\n        <path d="M135 228 Q310 219 480 228" fill="none" stroke="#f6e4c9" strokeWidth="2" strokeDasharray="3 7"/>
      </svg>
      <div className="flex items-center justify-between gap-3 bg-[#fff6e5] px-4 py-3 text-xs sm:text-sm">
        <span className="font-medium">{leaving ? "Thank you for stopping by…" : visitor ? visitor + " is here — take your time." : "The bell is waiting for the next visitor…"}</span>
        <span className="shrink-0 text-[#9a6d4e]">✦ hand-drawn days ✦</span>
      </div>
    </div>
  );
}
