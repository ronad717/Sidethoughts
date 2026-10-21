import type { CSSProperties } from "react";
import { supabase } from "@/integrations/supabase/client";

const ANIMALS = [
  "otter","panda","koala","fox","sparrow","dolphin","hedgehog","penguin","rabbit","owl",
  "lynx","seal","turtle","badger","raccoon","bear","deer","moose","kitten","puppy",
  "duckling","fawn","robin","finch","heron","crane","swan","goose","hare","chipmunk",
  "squirrel","koi","narwhal","manatee","platypus","axolotl","quokka","alpaca","llama","yak",
  "gazelle","antelope","zebra","giraffe","elephant","hippo","tapir","meerkat","mongoose","capybara",
  "wombat","kangaroo","wallaby","tanuki","gecko","chameleon","toucan","parrot","peacock","flamingo",
  "puffin","kiwi","hummingbird","kingfisher","pelican","stingray","cuttlefish","seahorse","jellyfish","starfish",
  "octopus","clam","urchin","crab","lobster","shrimp","salmon","trout","minnow","perch",
];

export function generateUsername(): string {
  const a = ANIMALS[Math.floor(Math.random() * ANIMALS.length)];
  const n = Math.floor(Math.random() * 900 + 100);
  return `anonymous-${a}${n}`;
}

export function generateAccountNumber(): string {
  // 10 digits, first digit 1-9
  let s = String(Math.floor(Math.random() * 9) + 1);
  for (let i = 0; i < 9; i++) s += Math.floor(Math.random() * 10);
  if (s.length !== 10) return generateAccountNumber();
  return s;
}

const SLURS = ["pussy", "nigga", "retarded", "penis", "dick"];
// Words the creator/moderators add later (via the AI website editor or directly) load from the
// database on startup and merge with the built-in list — detectSlur itself stays synchronous so
// it never slows down or blocks sending a message.
let dynamicSlurs: string[] = [];
export async function refreshSlurWords(): Promise<void> {
  try {
    const { data } = await supabase.from("slur_words").select("word");
    if (Array.isArray(data)) dynamicSlurs = data.map((r: { word: string }) => r.word).filter(Boolean);
  } catch { /* keep using the built-in list only */ }
}
if (typeof window !== "undefined") void refreshSlurWords();

export function detectSlur(text: string): string | null {
  const t = text.toLowerCase();
  for (const w of [...SLURS, ...dynamicSlurs]) {
    const re = new RegExp(`\\b${w}\\b`, "i");
    if (re.test(t)) return w;
  }
  return null;
}

// A device fingerprint derived from stable browser/hardware signals, not stored-and-retrieved
// state. The previous version stored a random UUID in localStorage — that resets to a brand
// new value the instant someone clears site data, which defeats the entire point of a
// device-level ban (a serious rule-breaker could clear storage and immediately come back).
// This version re-derives the same value from the same browser/device every time, so a ban
// tied to it survives a storage clear. It's a moderation signal, not a tracking one: it's
// never sent anywhere except the ban check itself, and it's not a perfect signal — a different
// browser, a different device, or privacy tools that randomize these same signals can still
// evade it. IP-based bans (already in place) remain the most reliable layer on top of this.
export function getFingerprint(): string {
  if (typeof window === "undefined") return "ssr";
  const signals: string[] = [
    navigator.userAgent ?? "",
    navigator.language ?? "",
    String(navigator.hardwareConcurrency ?? ""),
    String((navigator as { deviceMemory?: number }).deviceMemory ?? ""),
    `${screen.width}x${screen.height}x${screen.colorDepth}`,
    Intl.DateTimeFormat().resolvedOptions().timeZone ?? "",
  ];
  try {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.textBaseline = "top";
      ctx.font = "14px 'Arial'";
      ctx.fillStyle = "#f60";
      ctx.fillRect(0, 0, 60, 20);
      ctx.fillStyle = "#069";
      ctx.fillText("sidethoughts-fp", 2, 2);
      signals.push(canvas.toDataURL());
    }
  } catch { /* canvas fingerprinting blocked — fall back to the remaining signals */ }
  const raw = signals.join("|");
  let hash = 5381;
  for (let i = 0; i < raw.length; i++) hash = ((hash << 5) + hash + raw.charCodeAt(i)) | 0;
  return `fp_${(hash >>> 0).toString(36)}`;
}

export function formatDuration(ms: number): string {
  if (ms <= 0) return "expired";
  const s = Math.floor(ms / 1000);
  const y = Math.floor(s / (365 * 86400));
  if (y > 0) return `${y}y`;
  const d = Math.floor(s / 86400);
  if (d > 0) return `${d}d`;
  const h = Math.floor(s / 3600);
  if (h > 0) return `${h}h`;
  const m = Math.floor(s / 60);
  if (m > 0) return `${m}m`;
  return `${s}s`;
}

// Curated safe GIF list (Giphy public embeds)
export const SAFE_GIFS: { title: string; url: string }[] = [
  { title: "hug", url: "https://media.giphy.com/media/od5H3PmEG5EVq/giphy.gif" },
  { title: "cry", url: "https://media.giphy.com/media/L95W4wv8nnb9K/giphy.gif" },
  { title: "hearts", url: "https://media.giphy.com/media/xUOxfg2kMhltMkVsA0/giphy.gif" },
  { title: "wave", url: "https://media.giphy.com/media/l0MYt5jPR6QX5pnqM/giphy.gif" },
  { title: "smile", url: "https://media.giphy.com/media/chzz1FQgqhytWRWbp3/giphy.gif" },
  { title: "thumbs up", url: "https://media.giphy.com/media/l4pTfCEs9lNbLxwPu/giphy.gif" },
  { title: "support", url: "https://media.giphy.com/media/l0HlL2vlfpWmxvxAA/giphy.gif" },
  { title: "sleepy", url: "https://media.giphy.com/media/13borq7Zo2kulO/giphy.gif" },
  { title: "cat", url: "https://media.giphy.com/media/vFKqnCdLPNOKc/giphy.gif" },
  { title: "dog", url: "https://media.giphy.com/media/mCRJDo24UvJMA/giphy.gif" },
  { title: "heart hands", url: "https://media.giphy.com/media/xT9DPIBYf0pAviBLzO/giphy.gif" },
  { title: "clap", url: "https://media.giphy.com/media/7rj2ZgttvgomY/giphy.gif" },
  { title: "high five", url: "https://media.giphy.com/media/g9582DNuQppxC/giphy.gif" },
  { title: "sad", url: "https://media.giphy.com/media/OPU6wzx8JrHna/giphy.gif" },
  { title: "warm hug", url: "https://media.giphy.com/media/qscdhWs5o3ZOoWiOgH/giphy.gif" },
  { title: "sparkles", url: "https://media.giphy.com/media/26xBI73gWquCBBCDe/giphy.gif" },
  { title: "flowers", url: "https://media.giphy.com/media/l3q2K5jinAlChoCLS/giphy.gif" },
  { title: "coffee", url: "https://media.giphy.com/media/DrJm6F9poo4aA/giphy.gif" },
  { title: "peace", url: "https://media.giphy.com/media/2A75RyXVzzSI2bx4Gj/giphy.gif" },
  { title: "excited", url: "https://media.giphy.com/media/lJNoBCvQYp7nq/giphy.gif" },
  { title: "puppy", url: "https://media.giphy.com/media/mlvseq9yvZhba/giphy.gif" },
  { title: "kitten", url: "https://media.giphy.com/media/JIX9t2j0ZTN9S/giphy.gif" },
  { title: "rainbow", url: "https://media.giphy.com/media/xTiTnEA6mSAJnvHiUE/giphy.gif" },
  { title: "stars", url: "https://media.giphy.com/media/xUOxfjsW9fWPqEWouI/giphy.gif" },
  { title: "you got this", url: "https://media.giphy.com/media/26tPplGWjN0xLybiU/giphy.gif" },
  { title: "thinking", url: "https://media.giphy.com/media/3o7btNa0RUYa5E7iiQ/giphy.gif" },
  { title: "shrug", url: "https://media.giphy.com/media/8L0Pky6C83SzkzU55a/giphy.gif" },
  { title: "mind blown", url: "https://media.giphy.com/media/26ufdipQqU2lhNA4g/giphy.gif" },
  { title: "wink", url: "https://media.giphy.com/media/l0HlHFRbmaZtBRhXG/giphy.gif" },
  { title: "yay", url: "https://media.giphy.com/media/26u4lOMA8JKSnL9Uk/giphy.gif" },
  { title: "calm ocean", url: "https://media.giphy.com/media/l0HlBO7eyXzSZkJri/giphy.gif" },
  { title: "rain window", url: "https://media.giphy.com/media/3o7btPCcdNniyf0ArS/giphy.gif" },
  { title: "cozy fire", url: "https://media.giphy.com/media/l0MYIBl4TCJXBH1Nu/giphy.gif" },
  { title: "night sky", url: "https://media.giphy.com/media/3o7btVSLfBHnDXQzDy/giphy.gif" },
  { title: "sleepy cat", url: "https://media.giphy.com/media/VbnUQpnihPSIgIXuZv/giphy.gif" },
  { title: "happy dance", url: "https://media.giphy.com/media/blSTtZehjAZ8I/giphy.gif" },
  { title: "proud of you", url: "https://media.giphy.com/media/l0HlQXlQ3nHyLMvte/giphy.gif" },
  { title: "take care", url: "https://media.giphy.com/media/3ohhwF34cGDoFFhRfy/giphy.gif" },
  { title: "good night", url: "https://media.giphy.com/media/l0HlKghz8IvzWlNZS/giphy.gif" },
  { title: "good morning", url: "https://media.giphy.com/media/3o7abBP0nMjrIQPjaE/giphy.gif" },
  { title: "tea", url: "https://media.giphy.com/media/l3q2XhfQ8oCkm1Ts4/giphy.gif" },
  { title: "reading book", url: "https://media.giphy.com/media/3o7527pa7qs9kCG78A/giphy.gif" },
  { title: "music notes", url: "https://media.giphy.com/media/3oEjHV0z8S7WM4MwnK/giphy.gif" },
  { title: "listening", url: "https://media.giphy.com/media/3o6ozwHXPvcO3ge6uc/giphy.gif" },
  { title: "here for you", url: "https://media.giphy.com/media/l4pTsNgkZoNb2Xf4c/giphy.gif" },
  { title: "you matter", url: "https://media.giphy.com/media/3o6Zt6ML6BklcajjsA/giphy.gif" },
  { title: "breathe", url: "https://media.giphy.com/media/3o7TKUM3IgJBX2as9O/giphy.gif" },
  { title: "sunset", url: "https://media.giphy.com/media/xUOxeUCTgHK9Yv5FoI/giphy.gif" },
  { title: "panda", url: "https://media.giphy.com/media/ZFyfjHfEO7dg4/giphy.gif" },
  { title: "duck", url: "https://media.giphy.com/media/Ov5NiLVXT8JEc/giphy.gif" },
  { title: "plant growing", url: "https://media.giphy.com/media/3o7TKtsBEnRQyRJt9m/giphy.gif" },
  { title: "celebrate", url: "https://media.giphy.com/media/l0MYEqEzwMWFCg8rm/giphy.gif" },
  { title: "okay", url: "https://media.giphy.com/media/3o7TKSjRrfIPjeiVyM/giphy.gif" },
  { title: "nodding", url: "https://media.giphy.com/media/3oEjHGr1Fhz0kyv8Ll/giphy.gif" },
  { title: "confused", url: "https://media.giphy.com/media/3o7TKMt1VVNkHV2PaE/giphy.gif" },
  { title: "facepalm", url: "https://media.giphy.com/media/XsUtdIeJ0MWMo/giphy.gif" },
  { title: "comfort", url: "https://media.giphy.com/media/2UIcmK4pn7rYNLRboG/giphy.gif" },
  { title: "cheer up", url: "https://media.giphy.com/media/GoT50QNVUdoyI/giphy.gif" },
  { title: "proud", url: "https://media.giphy.com/media/PudZiAbQDUEik/giphy.gif" },
  { title: "friendship", url: "https://media.giphy.com/media/7AMwT7W3erzfG/giphy.gif" },
  { title: "calm", url: "https://media.giphy.com/media/anSiSGG5YaXeBn5gv4/giphy.gif" },
  { title: "meditation", url: "https://media.giphy.com/media/H7kfFDvD9HSYGRbvid/giphy.gif" },
  { title: "rain", url: "https://media.giphy.com/media/5W5TOAKuoZfa0/giphy.gif" },
  { title: "sunrise", url: "https://media.giphy.com/media/jYHubSVdAWUbwMGvNN/giphy.gif" },
  { title: "stars night", url: "https://media.giphy.com/media/FlodpfQUBSp20/giphy.gif" },
  { title: "cozy", url: "https://media.giphy.com/media/ehgd3ANQJbRmpA7GNJ/giphy.gif" },
  { title: "cute cat", url: "https://media.giphy.com/media/6iqK0cXu38mR0qxyx2/giphy.gif" },
  { title: "cute dog", url: "https://media.giphy.com/media/pXlMfS2J14Ay3jH9ZX/giphy.gif" },
  { title: "bunny", url: "https://media.giphy.com/media/wsJHi6a1JwoXC/giphy.gif" },
  { title: "flowers bloom", url: "https://media.giphy.com/media/8EvcxIrfrz3TG/giphy.gif" },
  { title: "butterfly", url: "https://media.giphy.com/media/7OM8aqLAr2xQ4/giphy.gif" },
  { title: "ocean waves", url: "https://media.giphy.com/media/l0ExpMzowNRkPNnvW/giphy.gif" },
  { title: "forest", url: "https://media.giphy.com/media/TuptaxRZphuyA/giphy.gif" },
  { title: "hot chocolate", url: "https://media.giphy.com/media/hPFKu8dKRRNgQ/giphy.gif" },
  { title: "study", url: "https://media.giphy.com/media/fhAwk4DnqNgw8/giphy.gif" },
  { title: "congrats", url: "https://media.giphy.com/media/jJQC2puVZpTMO4vUs0/giphy.gif" },
  { title: "good luck", url: "https://media.giphy.com/media/12XDYvMJNcmLgQ/giphy.gif" },
  { title: "welcome", url: "https://media.giphy.com/media/l0MYC0LajbaPoEADu/giphy.gif" },
  { title: "thank you", url: "https://media.giphy.com/media/IcGkqdUmYLFGE/giphy.gif" },
  { title: "sorry", url: "https://media.giphy.com/media/fV8iuSEwLQ6005diSh/giphy.gif" },
  { title: "goodbye", url: "https://media.giphy.com/media/kaBU6pgv0OsPHz2yxy/giphy.gif" },
  { title: "sleep well", url: "https://media.giphy.com/media/IcdH4BchntX19U7Psm/giphy.gif" },
  { title: "stretch", url: "https://media.giphy.com/media/Up0tbonVHG7UNOQAmu/giphy.gif" },
  { title: "smile shy", url: "https://media.giphy.com/media/lL2S2jieOYaIbPHxt5/giphy.gif" },
  { title: "excited happy", url: "https://media.giphy.com/media/F6PFPjc3K0CPe/giphy.gif" },
  { title: "dancing happy", url: "https://media.giphy.com/media/LUhUvH4BsfE9USnlPd/giphy.gif" },
  { title: "heart", url: "https://media.giphy.com/media/R6gvnAxj2ISzJdbA63/giphy.gif" },
  { title: "snow", url: "https://media.giphy.com/media/6YNgoTEPs6vZe/giphy.gif" },
  { title: "autumn leaves", url: "https://media.giphy.com/media/jtiEbw24ILTXJ9TpEp/giphy.gif" },
  { title: "koala", url: "https://media.giphy.com/media/QGGkk6wjO3tJ4mOLAJ/giphy.gif" },
  { title: "penguin", url: "https://media.giphy.com/media/H4uE6w9G1uK4M/giphy.gif" },
  { title: "fox", url: "https://media.giphy.com/media/dvBgr7pA6FTJOMOALY/giphy.gif" },
  { title: "tea time", url: "https://media.giphy.com/media/3o85xGocUH8RYoDKKs/giphy.gif" },
  { title: "music dance", url: "https://media.giphy.com/media/4oMoIbIQrvCjm/giphy.gif" },
  { title: "fist bump", url: "https://media.giphy.com/media/Dnt2VnWFknFNm/giphy.gif" },
  { title: "applause", url: "https://media.giphy.com/media/DvWJHSOxTff84SQsD9/giphy.gif" },
  { title: "relax", url: "https://media.giphy.com/media/9u1J84ZtCSl9K/giphy.gif" },
  { title: "gratitude", url: "https://media.giphy.com/media/L7A0SMUrPoJcq725hX/giphy.gif" },
  { title: "kindness", url: "https://media.giphy.com/media/QyQTgSSFN2ukxaO4bi/giphy.gif" },
  { title: "positive vibes", url: "https://media.giphy.com/media/VkpGGB8UO4Xa3szhrU/giphy.gif" },
  { title: "you can do it", url: "https://media.giphy.com/media/yoJC2K6rCzwNY2EngA/giphy.gif" },
];

export const REACTION_EMOJIS = ["😭","💔","💀","😂","🤗","🙁","👍","👎","👀","❤️"];

export const MAX_USERNAME_LEN = 30;

export const TEXT_COLORS: { name: string; hex: string }[] = [
  { name: "default", hex: "" },
  { name: "pink", hex: "#ff5fa2" },
  { name: "yellow", hex: "#ffe066" },
  { name: "turquoise", hex: "#40e0d0" },
  { name: "white", hex: "#ffffff" },
  { name: "blue", hex: "#60a5fa" },
  { name: "navy blue", hex: "#4c6ef5" },
  { name: "red", hex: "#ef4444" },
  { name: "cherry red", hex: "#e11d48" },
  { name: "light pink", hex: "#ffb3c6" },
  { name: "baby pink", hex: "#ffd1dc" },
  { name: "baby blue", hex: "#a2d2ff" },
  { name: "green", hex: "#22c55e" },
  { name: "light green", hex: "#86efac" },
  { name: "cyan", hex: "#22d3ee" },
  { name: "peach", hex: "#ffb997" },
  { name: "orange", hex: "#fb923c" },
  { name: "purple", hex: "#a855f7" },
  { name: "light purple", hex: "#d8b4fe" },
  { name: "grey", hex: "#cbd5e1" },
  { name: "gold", hex: "#facc15" },
  { name: "rose", hex: "#fb7185" },
  { name: "teal", hex: "#2dd4bf" },
  { name: "indigo", hex: "#818cf8" },
  { name: "bubblegum", hex: "#f472b6" },
  { name: "lime", hex: "#a3e635" },
  { name: "amber", hex: "#fbbf24" },
  { name: "sky", hex: "#38bdf8" },
  { name: "lavender", hex: "#c084fc" },
  { name: "coral", hex: "#f87171" },
];

// Streak-gated fonts. Requires the matching Google Fonts stylesheet link to be present (see
// __root.tsx) and the exact family name below to be used as CSS font-family. The creator
// ignores the "days" requirement entirely (see ProfileTab) and can pick any of these too.
export const FONTS: { name: string; family: string; days: number }[] = [
  { name: "Default", family: "Inter", days: 0 },
  { name: "Poppins", family: "Poppins", days: 12 },
  { name: "Comic Neue", family: "Comic Neue", days: 24 },
  { name: "Caveat (handwritten)", family: "Caveat", days: 36 },
  { name: "Press Start (pixel)", family: "Press Start 2P", days: 48 },
  { name: "Playfair (elegant)", family: "Playfair Display", days: 60 },
  { name: "Pacifico (script)", family: "Pacifico", days: 72 },
];

export function colorStyle(hex: string | null | undefined): CSSProperties {
  if (!hex) return {};
  // Ensure visibility on dark AND light backgrounds with a subtle dual halo. The outline/glow
  // colors are CSS custom properties (defined in styles.css, different per theme) so this same
  // inline value automatically gets the right contrast in both themes via the cascade.
  return {
    color: hex,
    textShadow:
      "-0.8px -0.8px 0 var(--uc-outline), 0.8px -0.8px 0 var(--uc-outline), -0.8px 0.8px 0 var(--uc-outline), 0.8px 0.8px 0 var(--uc-outline), 0 0 3px var(--uc-glow)",
  };
}

// Creator username is always gold, overriding any picked color.
export const CREATOR_GOLD = "#FFC42E";
export function usernameStyle(opts: { isCreator?: boolean | null; textColor?: string | null }): CSSProperties {
  if (opts.isCreator) return colorStyle(opts.textColor || CREATOR_GOLD);
  return colorStyle(opts.textColor ?? null);
}