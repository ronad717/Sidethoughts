import { createFileRoute } from "@tanstack/react-router";

const allowedKeys = ["brandName", "tagline", "announcement", "welcomeBadges", "welcomeButton", "accentColor", "welcomeCards", "gamesVisible", "sectionOrder", "sectionLabels", "welcomeCardSize", "dmsVisible", "announcementsVisible", "socialLinksVisible", "socialLinks", "partners"] as const;
type Card = { title: string; text: string };
type Section = "prompt" | "rooms" | "games";
type RoomKey = "chat" | "vent" | "games" | "quiet";
type SocialLink = { label: string; url: string };
type Partner = { name: string; url: string; blurb: string; logoUrl: string };
type Patch = Partial<Record<(typeof allowedKeys)[number], string | string[] | Card[] | boolean | Section[] | Partial<Record<RoomKey, string>> | SocialLink[] | Partner[]>>;
const VALID_ROOM_KEYS: RoomKey[] = ["chat", "vent", "games", "quiet"];

function cleanPatch(input: unknown): Patch {
  const source = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const patch: Patch = {};

  for (const key of allowedKeys) {
    const value = source[key];
    if (key === "welcomeBadges") {
      if (Array.isArray(value)) {
        patch[key] = value
          .filter((v): v is string => typeof v === "string")
          .map((v) => v.trim())
          .filter(Boolean)
          .slice(0, 8);
      }
    } else if (key === "welcomeCards") {
      if (Array.isArray(value)) {
        patch[key] = value
          .filter((v): v is Record<string, unknown> => !!v && typeof v === "object")
          .map((v) => ({ title: String(v.title ?? "").trim(), text: String(v.text ?? "").trim() }))
          .filter((v) => v.title && v.text)
          .slice(0, 6);
      }
    } else if (key === "gamesVisible") {
      if (typeof value === "boolean") patch.gamesVisible = value;
    } else if (key === "sectionOrder") {
      if (Array.isArray(value)) {
        const known: Section[] = ["prompt", "rooms", "games"];
        const cleaned = [...new Set(value.filter((v): v is Section => typeof v === "string" && known.includes(v as Section)))];
        if (cleaned.length) patch.sectionOrder = cleaned;
      }
    } else if (key === "sectionLabels") {
      if (value && typeof value === "object") {
        const src = value as Record<string, unknown>;
        const cleaned: Partial<Record<RoomKey, string>> = {};
        for (const rk of VALID_ROOM_KEYS) {
          if (typeof src[rk] === "string" && (src[rk] as string).trim()) cleaned[rk] = (src[rk] as string).trim().slice(0, 60);
        }
        if (Object.keys(cleaned).length) patch.sectionLabels = cleaned;
      }
    } else if (key === "welcomeCardSize") {
      if (value === "sm" || value === "md" || value === "lg") patch.welcomeCardSize = value;
    } else if (key === "dmsVisible") {
      if (typeof value === "boolean") patch.dmsVisible = value;
    } else if (key === "announcementsVisible") {
      if (typeof value === "boolean") patch.announcementsVisible = value;
    } else if (key === "socialLinksVisible") {
      if (typeof value === "boolean") patch.socialLinksVisible = value;
    } else if (key === "socialLinks") {
      if (Array.isArray(value)) {
        patch.socialLinks = value
          .filter((v): v is Record<string, unknown> => !!v && typeof v === "object")
          .map((v) => ({ label: String(v.label ?? "").trim(), url: String(v.url ?? "").trim() }))
          .filter((v) => v.label && /^https?:\/\//i.test(v.url))
          .slice(0, 10);
      }
    } else if (key === "partners") {
      if (Array.isArray(value)) {
        patch.partners = value
          .filter((v): v is Record<string, unknown> => !!v && typeof v === "object")
          .map((v) => ({
            name: String(v.name ?? "").trim().slice(0, 60),
            url: String(v.url ?? "").trim(),
            blurb: String(v.blurb ?? "").trim().slice(0, 300),
            logoUrl: String(v.logoUrl ?? "").trim(),
          }))
          .filter((v) => v.name && /^https?:\/\//i.test(v.url) && (!v.logoUrl || /^https?:\/\//i.test(v.logoUrl)))
          .slice(0, 12);
      }
    } else if (typeof value === "string") {
      const trimmed = value.trim();
      if (trimmed.length <= 240) patch[key] = trimmed;
    }
  }

  if (patch.accentColor && !/^#[0-9a-fA-F]{6}$/.test(patch.accentColor as string)) delete patch.accentColor;
  return patch;
}

// Real, specific knowledge about this codebase's known games and areas — used to give an
// honest, accurate diagnosis when a request is a code-level bug report rather than a content
// edit. This editor can publish content changes live, but it cannot rewrite and redeploy
// source files from inside the running site — that needs repo write access this app doesn't
// have. A precise diagnosis is the most useful thing it can do for that kind of request.
const BUG_KB: { match: RegExp; area: string; diagnosis: string }[] = [
  {
    match: /word\s*search/i,
    area: "Word Search",
    diagnosis: "Letter selection (mouse, touch, and drag) and word detection are implemented with pointer events in src/games/impl/WordSearch.tsx, which should work consistently across desktop and mobile. If it's not working for you, it's most likely a stale deployed build rather than the source code.",
  },
  {
    match: /grow\s*a?\s*plant|\bplant\b/i,
    area: "Grow a Plant",
    diagnosis: "The light and feed buttons affect real state (sunlight/health), each of the four species has a distinct silhouette and color, and dragging moves the whole pot rather than tilting a branch — all in src/games/impl/Plant.tsx.",
  },
  {
    match: /stargaz|\bstars?\b/i,
    area: "Stargazing",
    diagnosis: "The star field is generated once and never regenerates — selecting a star only selects/connects it, never reshuffles the sky (src/games/impl/Stars.tsx).",
  },
  {
    match: /highway/i,
    area: "Highway",
    diagnosis: "Highway uses a real converging-perspective road, lane lines, and traffic scaling toward a horizon, not a flat top-down layout (src/games/impl/Highway.tsx).",
  },
  {
    match: /chess|invit/i,
    area: "Chess / multiplayer invites",
    diagnosis: "Chess invites are real and database-backed (send_chess_invite / respond_chess_invite / play_chess_move RPCs in Supabase). If an invite isn't arriving, check that both accounts are already friends and that the request reached the server — that's a data/connectivity issue, not a missing feature.",
  },
  {
    match: /overflow|responsive|small screen|phone|mobile layout/i,
    area: "Mobile layout",
    diagnosis: "Known overflow issues (chat/DM GIF images without a max-width, a fixed-width GIF search popover, and a dialog using vh instead of dvh) have already been fixed. If you're seeing overflow somewhere new, the exact page and element will narrow it down fast.",
  },
  {
    match: /flash|flicker|white screen|black screen/i,
    area: "Flashing/flicker",
    diagnosis: "Canvas games clear and redraw every frame rather than toggling opaque white/black fills, so this shouldn't happen in Plant, Stars, Highway, Chicken Defender, or Whispering Trail. If you're seeing a flash, it may be a CSS transition rather than a game canvas — worth naming the exact screen.",
  },
  {
    match: /chicken/i,
    area: "Chicken Defender",
    diagnosis: "This is an original build (src/games/impl/Chicken.tsx) with wave formations, diving enemies, a shooting commander type, lives, and difficulty scaling already implemented.",
  },
  {
    match: /whispering trail|lighthouse|greenhouse/i,
    area: "Whispering Trail",
    diagnosis: "The story runs Forest → Creek/Grove → Greenhouse → Cove → Lighthouse with real chapter transitions (src/games/impl/TrailQuest.tsx). A bug where one early choice failed to advance the chapter has been fixed.",
  },
];

function fallback(instruction: string, current: Record<string, unknown>): { patch: Patch; changes: string[]; diagnosis?: string; clarify?: string } {
  const text = instruction.trim();
  const patch: Patch = {};
  const changes: string[] = [];
  const clarifications: string[] = [];
  const currentBadges = Array.isArray(current.welcomeBadges)
    ? current.welcomeBadges.filter((v): v is string => typeof v === "string")
    : [];
  const currentCards = Array.isArray(current.welcomeCards)
    ? current.welcomeCards.filter((v): v is { title: string; text: string } => !!v && typeof v === "object" && typeof (v as any).title === "string" && typeof (v as any).text === "string")
    : [];
  const currentLabels = (current.sectionLabels && typeof current.sectionLabels === "object" ? current.sectionLabels : {}) as Partial<Record<RoomKey, string>>;
  const clean = (s: string) => s.trim().replace(/^['"“”]+|['"“”]+$/g, "").trim();

  // Split only on common action joiners. Quoted text remains intact, so commands such as
  // "rename to X and change the button to Y" can be handled without the old greedy parser.
  const clauses = text
    .split(/\s+(?:and then|then|also|and)\s+(?=(?:change|set|rename|name|call|add|create|remove|clear|delete|hide|make|show|include|put|move)\b)/i)
    .map((part) => part.trim())
    .filter(Boolean);

  const readValue = (clause: string, patterns: RegExp[]) => {
    for (const pattern of patterns) {
      const match = clause.match(pattern);
      if (match?.[1]?.trim()) return clean(match[1]);
    }
    return undefined;
  };

  const applyClause = (clause: string) => {
    const name = readValue(clause, [
      /(?:rename|name|call) (?:the )?(?:site|website) (?:to|as)\s+["“']?(.+?)["”']?$/i,
      /(?:site|website) name\s*(?:to|=)\s*["“']?(.+?)["”']?$/i,
    ]);
    if (name) {
      patch.brandName = name.slice(0, 80);
      changes.push(`Changed the site name to "${patch.brandName}".`);
      return;
    }

    // A welcome card WITH a description.
    let card = clause.match(/(?:add|create)\s+(?:a\s+)?(?:welcome\s+)?(?:card|section)\s+(?:called|titled)\s+["“']?(.+?)["”']?\s+(?:with|saying)\s+["“']?(.+?)["”']?[.!]?$/i);
    if (card?.[1] && card?.[2]) {
      const title = clean(card[1]), body = clean(card[2]);
      patch.welcomeCards = [...currentCards, { title, text: body }].slice(0, 6);
      changes.push(`Added a welcome card called "${title}".`);
      return;
    }
    // "Add a section explaining the games" — real, accurate content about the actual games.
    if (/(?:add|create)\s+(?:a\s+)?section\s+(?:that\s+)?explain(?:ing|s)?\s+(?:the\s+)?games?/i.test(clause)) {
      patch.welcomeCards = [...currentCards, {
        title: "Games",
        text: "Play built-in games without leaving the site — Tic Tac Toe, Connect Four, Chess, Chicken Defender, Highway, Breakout, a sliding puzzle, Word Search, Grow a Plant, Stargazing, and Whispering Trail.",
      }].slice(0, 6);
      changes.push("Added a welcome card explaining the games.");
      return;
    }
    // A welcome card with no description given — still add it, with editable placeholder text,
    // rather than silently doing nothing because the request was incomplete.
    card = clause.match(/(?:add|create)\s+(?:a\s+)?(?:welcome\s+)?card\s+(?:called|titled)\s+["“']?(.+?)["”']?[.!]?$/i);
    if (card?.[1]) {
      const title = clean(card[1]);
      patch.welcomeCards = [...currentCards, { title, text: "Tell people more about this here." }].slice(0, 6);
      changes.push(`Added a welcome card called "${title}" (add a description any time).`);
      return;
    }

    const tagline = readValue(clause, [
      /(?:welcome message|tagline|description|subtitle)\s*(?:to|as|into|=|:)\s*["“']?(.+?)["”']?$/i,
      /(?:change|set) (?:the )?(?:welcome message|tagline|description)\s*(?:to|=)\s*["“']?(.+?)["”']?$/i,
    ]);
    if (tagline) {
      patch.tagline = tagline.slice(0, 240);
      changes.push("Changed the welcome message/tagline.");
      return;
    }
    if (/^change\s+the\s+welcome\s+message\.?$/i.test(clause.trim())) {
      clarifications.push("I can change the welcome message — what would you like it to say?");
      return;
    }

    let button = readValue(clause, [
      /(?:button|button text|start button)\s*(?:to|as|=|:)\s*["“']?(.+?)["”']?$/i,
      /(?:change|set) (?:the )?button\s*(?:to|=)\s*["“']?(.+?)["”']?$/i,
    ]);
    if (!button) button = readValue(clause, [/button\s+(?:called|named)\s+["“']?(.+?)["”']?[.!]?$/i]);
    if (button) {
      patch.welcomeButton = button.slice(0, 80);
      changes.push("Changed the welcome button text.");
      return;
    }
    if (/^change\s+the\s+button\s+text\.?$/i.test(clause.trim())) {
      clarifications.push("I can change the button text — what would you like it to say?");
      return;
    }

    // "Add a new announcement." with no content — add an obvious placeholder rather than fail.
    if (/^(?:add|show|create)\s+(?:a\s+)?(?:new\s+)?announcement\.?$/i.test(clause.trim())) {
      patch.announcement = "New announcement — update this text.";
      changes.push("Added a placeholder announcement — update its text any time.");
      return;
    }
    const announcement = readValue(clause, [
      /(?:announcement|banner)\s*(?:to|as|into|saying|=|:)\s*["“']?(.+?)["”']?$/i,
      /(?:show|add|set) (?:an )?(?:announcement|banner)\s*(?:to|as|saying|=|:)\s*["“']?(.+?)["”']?$/i,
    ]);
    if (announcement) {
      patch.announcement = announcement.slice(0, 240);
      changes.push("Updated the site announcement.");
      return;
    }

    const color = clause.match(
      /(?:accent|brand|primary)?\s*colou?r\s*(?:to|as|=|:)\s*(#[0-9a-fA-F]{6}|red|pink|purple|violet|blue|sky|teal|green|mint|yellow|orange|peach|brown|black|white|gray|grey|lavender|navy)\b/i,
    )?.[1];
    if (color) {
      const named: Record<string, string> = {
        red: "#ef4444", pink: "#ec4899", purple: "#8b5cf6", violet: "#7c3aed",
        blue: "#3b82f6", sky: "#0ea5e9", teal: "#14b8a6", green: "#22c55e",
        mint: "#34d399", yellow: "#eab308", orange: "#f97316", peach: "#fb923c",
        brown: "#92400e", black: "#111827", white: "#ffffff", gray: "#6b7280",
        grey: "#6b7280", lavender: "#a78bfa", navy: "#1e3a8a",
      };
      patch.accentColor = color.startsWith("#") ? color : named[color.toLowerCase()];
      changes.push(`Changed the accent color to ${patch.accentColor}.`);
      return;
    }

    // Multiple quoted badges in one request ("add 'A' and 'B' to the welcome badges") —
    // add each separately instead of merging them into one garbled string.
    const multiBadge = clause.match(/(?:add|include)\s+(.+?)\s+(?:to|in)\s+(?:the )?welcome badges?/i);
    if (multiBadge?.[1]) {
      const quoted = [...multiBadge[1].matchAll(/['"“]([^'"”]+)['"”]/g)].map((m) => m[1].trim()).filter(Boolean);
      const values = quoted.length >= 2 ? quoted : [clean(multiBadge[1])];
      patch.welcomeBadges = [...new Set([...currentBadges, ...values])].slice(0, 8);
      changes.push(`Added ${values.map((v) => `"${v}"`).join(" and ")} to the welcome badges.`);
      return;
    }
    let badge = clause.match(/(?:add|include)\s+(?:a\s+)?(?:welcome\s+)?badge\s+(?:saying|called|that says|with text)\s+["“']?(.+?)["”']?[.!]?$/i);
    if (badge?.[1]) {
      const value = clean(badge[1]);
      patch.welcomeBadges = [...new Set([...currentBadges, value])].slice(0, 8);
      changes.push(`Added "${value}" to the welcome badges.`);
      return;
    }
    if (!badge) {
      const alt = readValue(clause, [/(?:welcome badge|badge)\s*(?:to|=|:)\s*["“']?(.+?)["”']?$/i]);
      if (alt) {
        patch.welcomeBadges = [...new Set([...currentBadges, alt])].slice(0, 8);
        changes.push(`Added "${alt}" to the welcome badges.`);
        return;
      }
    }

    // Rename a room-picker section's heading text (chat/vent/games/quiet space).
    const rename = clause.match(/rename\s+(?:the\s+)?(prompt|rooms?|games?|quiet(?:\s+space)?|chat|vent)\s+section\s+(?:to|as)\s+["“']?(.+?)["”']?[.!]?$/i);
    if (rename) {
      const word = rename[1] ?? "";
      const key: RoomKey | null = /games?/i.test(word) ? "games" : /chat/i.test(word) ? "chat" : /vent/i.test(word) ? "vent" : /quiet/i.test(word) ? "quiet" : null;
      if (key && rename[2]) {
        const value = clean(rename[2]);
        patch.sectionLabels = { ...currentLabels, [key]: value };
        changes.push(`Renamed the ${key} section to "${value}".`);
        return;
      }
    }
    const bareRename = clause.match(/^rename\s+the\s+(games?|chat|vent|quiet(?:\s+space)?)\s+section\.?$/i);
    if (bareRename?.[1]) {
      clarifications.push(`I can rename the ${clean(bareRename[1])} section — what would you like it to say?`);
      return;
    }

    // Resize the welcome cards.
    const sizeMatch = clause.match(/make\s+(?:the\s+)?welcome\s+cards?\s+(smaller|bigger|larger)/i);
    if (sizeMatch?.[1]) {
      const dir = sizeMatch[1].toLowerCase();
      patch.welcomeCardSize = dir === "smaller" ? "sm" : "lg";
      changes.push(`Made the welcome cards ${dir}.`);
      return;
    }
  };

  clauses.forEach(applyClause);

  // Remove a specific, named card or badge — not just "clear all of them".
  let namedRemoval = text.match(/(?:remove|delete|hide)\s+the\s+["“']?(.+?)["”']?\s+card\.?$/i);
  if (namedRemoval?.[1]) {
    const needle = clean(namedRemoval[1]).toLowerCase();
    const found = currentCards.find((c) => c.title.toLowerCase().includes(needle));
    if (found) {
      patch.welcomeCards = currentCards.filter((c) => c !== found);
      changes.push(`Removed the "${found.title}" welcome card.`);
    }
  }
  namedRemoval = text.match(/(?:remove|delete|hide)\s+the\s+["“']?(.+?)["”']?\s+badge\.?$/i);
  if (namedRemoval?.[1]) {
    const needle = clean(namedRemoval[1]).toLowerCase();
    const found = currentBadges.find((b) => b.toLowerCase().includes(needle));
    if (found) {
      patch.welcomeBadges = currentBadges.filter((b) => b !== found);
      changes.push(`Removed "${found}" from the welcome badges.`);
    }
  }

  if (/\b(clear|remove|delete|hide)\b.*\b(announcement|banner)\b/i.test(text) && !changes.some((c) => c.toLowerCase().includes("announcement"))) {
    patch.announcement = "";
    changes.push("Removed the site announcement.");
  }
  if (/\b(clear|remove|delete)\b.*\bbadges?\b/i.test(text) && !changes.some((c) => c.toLowerCase().includes("badge"))) {
    patch.welcomeBadges = [];
    changes.push("Cleared the welcome badges.");
  }
  if (/\b(clear|remove|delete)\b.*\b(?:welcome\s+)?(?:cards|sections)\b/i.test(text) && !changes.some((c) => c.toLowerCase().includes("card"))) {
    patch.welcomeCards = [];
    changes.push("Cleared the welcome cards.");
  }
  if (/\b(hide|remove|disable|turn off)\b.*\bgames?\s+section\b/i.test(text)) {
    patch.gamesVisible = false;
    changes.push("Hid the games section.");
  }
  if (/\b(show|enable|unhide|bring back|turn on)\b.*\bgames?\s+section\b/i.test(text)) {
    patch.gamesVisible = true;
    changes.push("Showed the games section.");
  }
  if (/\b(hide|remove|disable|turn off)\b.*\b(?:dms?|direct messages?|messages? section|messaging)\b/i.test(text)) {
    patch.dmsVisible = false;
    changes.push("Hid DMs from the site.");
  }
  if (/\b(show|enable|unhide|bring back|turn on)\b.*\b(?:dms?|direct messages?|messages? section|messaging)\b/i.test(text)) {
    patch.dmsVisible = true;
    changes.push("Turned DMs back on.");
  }
  if (/\b(hide|remove|disable|turn off)\b.*\b(?:announcements(?:\s+(?:feature|section|place))?|announcement\s+(?:feature|section|place))\b/i.test(text)) {
    patch.announcementsVisible = false;
    changes.push("Hid the announcements feature from the site.");
  }
  if (/\b(show|enable|unhide|bring back|turn on)\b.*\b(?:announcements(?:\s+(?:feature|section|place))?|announcement\s+(?:feature|section|place))\b/i.test(text)) {
    patch.announcementsVisible = true;
    changes.push("Showed the announcements feature again.");
  }
  if (/\b(hide|remove|disable|turn off)\b.*\bsocial\s*(?:media\s*)?(?:links?|section|icons?)\b/i.test(text)) {
    patch.socialLinksVisible = false;
    changes.push("Hid the social media links.");
  }
  if (/\b(show|enable|unhide|bring back|turn on)\b.*\bsocial\s*(?:media\s*)?(?:links?|section|icons?)\b/i.test(text)) {
    patch.socialLinksVisible = true;
    changes.push("Showed the social media links again.");
  }
  const addSocialMatch = text.match(
    /(?:add|set|link)\s+(?:an?\s+|our\s+)?(instagram|tiktok|twitter|x|youtube|discord|facebook|snapchat|reddit|threads)\s*(?:account|link|page|profile)?\s*(?:to|as|:|=)?\s*(https?:\/\/\S+)/i,
  );
  if (addSocialMatch?.[1] && addSocialMatch?.[2]) {
    const KNOWN_LABELS: Record<string, string> = { tiktok: "TikTok", youtube: "YouTube", x: "X" };
    const key = addSocialMatch[1].toLowerCase();
    const label = KNOWN_LABELS[key] ?? (addSocialMatch[1].charAt(0).toUpperCase() + addSocialMatch[1].slice(1).toLowerCase());
    const currentLinks = Array.isArray(current.socialLinks)
      ? current.socialLinks.filter((v): v is SocialLink => !!v && typeof v === "object" && typeof (v as any).label === "string" && typeof (v as any).url === "string")
      : [];
    const withoutSameLabel = currentLinks.filter((l) => l.label.toLowerCase() !== label.toLowerCase());
    patch.socialLinks = [...withoutSameLabel, { label, url: addSocialMatch[2] }].slice(0, 10);
    changes.push(`Added your ${label} link.`);
  }
  const removeSocialMatch = text.match(/\b(?:remove|delete)\b.*\b(instagram|tiktok|twitter|x|youtube|discord|facebook|snapchat|reddit|threads)\b/i);
  if (removeSocialMatch?.[1]) {
    const label = removeSocialMatch[1].toLowerCase();
    const currentLinks = Array.isArray(current.socialLinks)
      ? current.socialLinks.filter((v): v is SocialLink => !!v && typeof v === "object" && typeof (v as any).label === "string" && typeof (v as any).url === "string")
      : [];
    const kept = currentLinks.filter((l) => l.label.toLowerCase() !== label);
    if (kept.length !== currentLinks.length) {
      patch.socialLinks = kept;
      changes.push(`Removed your ${removeSocialMatch[1]} link.`);
    }
  }

  const sectionWord = (s: string): "prompt" | "rooms" | "games" | undefined => {
    if (/daily prompt|today.?s prompt|\bprompt\b/i.test(s)) return "prompt";
    if (/\brooms?\b|\bchat\b|\bvent\b/i.test(s)) return "rooms";
    if (/\bgames?\b/i.test(s)) return "games";
    return undefined;
  };
  const moveMatch = text.match(/(?:move|put)\s+(?:the\s+)?(.+?)\s+(?:section\s+)?(above|below|before|after)\s+(?:the\s+)?(.+?)(?:\s+section)?[.!]?$/i);
  if (moveMatch) {
    const subject = sectionWord(moveMatch[1] ?? "");
    const direction = (moveMatch[2] ?? "").toLowerCase();
    const target = sectionWord(moveMatch[3] ?? "");
    if (subject && target && subject !== target) {
      const known: ("prompt" | "rooms" | "games")[] = ["prompt", "rooms", "games"];
      const base = Array.isArray(current.sectionOrder)
        ? [...current.sectionOrder.filter((v): v is "prompt" | "rooms" | "games" => typeof v === "string" && known.includes(v as any))]
        : [...known];
      const withoutSubject = base.filter((s) => s !== subject);
      const targetIdx = withoutSubject.indexOf(target);
      const insertAt = direction === "above" || direction === "before" ? targetIdx : targetIdx + 1;
      const next = [...withoutSubject.slice(0, insertAt), subject, ...withoutSubject.slice(insertAt)];
      patch.sectionOrder = next;
      changes.push(`Moved the ${subject} section ${direction} the ${target} section.`);
    }
  }

  if (!changes.length) {
    if (clarifications.length) {
      return { patch: {}, changes: [], clarify: clarifications.join(" ") };
    }
    const topic = BUG_KB.find((t) => t.match.test(text));
    const soundsLikeBug = /\b(fix|bug|broken|doesn'?t work|not working|isn'?t working|error|crash|glitch|stuck|freeze|frozen)\b/i.test(text);
    if (topic || soundsLikeBug) {
      return {
        patch: {},
        changes: [],
        diagnosis: topic
          ? `This is a code-level issue in ${topic.area}, not a content change I can publish live from here. ${topic.diagnosis}`
          : "This sounds like a code-level bug rather than a content change I can publish live from here. I can't rewrite and redeploy source files from this chat — only content like text, colors, badges, cards, announcements, section labels, and the games section's visibility/order. Tell me exactly what's broken and where (which page, game, or button), and hand that to your developer or your AI coding assistant to patch the actual source.",
      };
    }
    throw new Error(
      "I couldn't identify a supported website edit. You can now combine several requests in one command, for example: \"rename the site to CalmCorner and change the button to Join, then make the accent purple.\"",
    );
  }

  return { patch: cleanPatch(patch), changes };
}

const siteEditSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    patch: {
      type: "object",
      additionalProperties: false,
      properties: {
        brandName: { type: "string" },
        tagline: { type: "string" },
        announcement: { type: "string" },
        welcomeBadges: { type: "array", items: { type: "string" }, maxItems: 8 },
        welcomeButton: { type: "string" },
        accentColor: { type: "string" },
        welcomeCards: {
          type: "array", maxItems: 6,
          items: { type: "object", additionalProperties: false, properties: { title: { type: "string" }, text: { type: "string" } }, required: ["title", "text"] },
        },
        gamesVisible: { type: "boolean" },
        sectionOrder: { type: "array", maxItems: 3, items: { type: "string", enum: ["prompt", "rooms", "games"] } },
        sectionLabels: {
          type: "object", additionalProperties: false,
          properties: { chat: { type: "string" }, vent: { type: "string" }, games: { type: "string" }, quiet: { type: "string" } },
        },
        welcomeCardSize: { type: "string", enum: ["sm", "md", "lg"] },
        dmsVisible: { type: "boolean" },
        announcementsVisible: { type: "boolean" },
        socialLinksVisible: { type: "boolean" },
        socialLinks: {
          type: "array", maxItems: 10,
          items: { type: "object", additionalProperties: false, properties: { label: { type: "string" }, url: { type: "string" } }, required: ["label", "url"] },
        },
        partners: {
          type: "array", maxItems: 12,
          items: {
            type: "object", additionalProperties: false,
            properties: { name: { type: "string" }, url: { type: "string" }, blurb: { type: "string" }, logoUrl: { type: "string" } },
            required: ["name", "url", "blurb", "logoUrl"],
          },
        },
      },
      required: [],
    },
    changes: { type: "array", items: { type: "string" }, maxItems: 8 },
  },
  required: ["patch", "changes"],
};

export const Route = createFileRoute("/api/creator/site-agent")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const body = await request.json() as {
            callerCode?: string;
            instruction?: string;
            currentConfig?: Record<string, unknown>;
            referenceImage?: string | null;
          };
          const callerCode = String(body.callerCode ?? "").trim();
          const instruction = String(body.instruction ?? "").trim();

          if (!callerCode || !instruction || instruction.length > 2000) {
            return Response.json({ ok: false, error: "Invalid instruction." }, { status: 400 });
          }

          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { data: accounts, error: accountError } = await supabaseAdmin
            .from("accounts")
            .select("is_creator")
            .eq("account_number", callerCode)
            .limit(1);

          if (accountError || !accounts?.[0]?.is_creator) {
            return Response.json({ ok: false, error: "Only the creator can use the website editor." }, { status: 403 });
          }

          // Adding a word to the slur filter is an immediate moderation action, not a
          // previewable content change — apply it directly rather than routing it through
          // the patch/preview flow, which is for site content only.
          const slurMatch = instruction.match(/(?:add|ban|block|blacklist)\s+the\s+word\s+["“']?([a-zA-Z0-9']{1,40})["”']?/i)
            ?? instruction.match(/(?:add|ban|block|blacklist)\s+["“']?([a-zA-Z0-9']{1,40})["”']?\s+(?:to|from|as)\s+(?:the\s+)?(?:slur|banned\s+word|blocked\s+word)s?\s*(?:list|filter)?/i);
          if (slurMatch?.[1]) {
            const word = slurMatch[1].trim().toLowerCase();
            const { error: slurError } = await supabaseAdmin
              .from("slur_words")
              .upsert({ word }, { onConflict: "word" });
            if (slurError) {
              return Response.json({ ok: false, error: "Could not add that word to the filter." }, { status: 400 });
            }
            return Response.json({ ok: true, ai: false, immediate: true, patch: {}, changes: [`Added "${word}" to the automatic slur filter — it takes effect for new page loads.`] });
          }

          // Adding, hiding, or showing a chatroom is also an immediate, real database action —
          // not a previewable content patch.
          const cleanRoomName = (v: string) => v.trim().replace(/^the\s+/i, "").trim().replace(/^['"“]+|['"”]+$/g, "");
          const addRoomMatch = instruction.match(
            /(?:add|create)\s+(?:a\s+)?(?:new\s+)?(?:chat\s*room|room)\s+(?:called|named|titled)\s+["“']?(.+?)["”']?(?:\s+(?:about|for|where)\s+(.+?))?[.!]?$/i,
          );
          if (addRoomMatch?.[1]) {
            const name = cleanRoomName(addRoomMatch[1]);
            const description = addRoomMatch[2] ? cleanRoomName(addRoomMatch[2]) : null;
            const { error: roomError } = await supabaseAdmin.rpc("add_custom_room", {
              _caller_code: callerCode, _slug: name, _name: name, _emoji: "💬", _description: description,
            });
            if (roomError) {
              return Response.json({ ok: false, error: roomError.message || "Could not add that chatroom." }, { status: 400 });
            }
            return Response.json({ ok: true, ai: false, immediate: true, patch: {}, changes: [`Added a new chatroom called "${name}" — it's live now.`] });
          }
          const hideRoomMatch = instruction.match(/\b(?:hide|remove|disable|close|delete)\b.*?["“']?(.+?)["”']?\s+(?:chat\s*room|room)\b/i);
          if (hideRoomMatch?.[1]) {
            const name = cleanRoomName(hideRoomMatch[1]);
            const { error: roomError } = await supabaseAdmin.rpc("set_custom_room_visible", { _caller_code: callerCode, _slug: name, _visible: false });
            if (roomError) {
              return Response.json({ ok: false, error: "Could not find a chatroom called that." }, { status: 400 });
            }
            return Response.json({ ok: true, ai: false, immediate: true, patch: {}, changes: [`Hid the "${name}" chatroom.`] });
          }
          const showRoomMatch = instruction.match(/\b(?:show|enable|unhide|bring back|reopen)\b.*?["“']?(.+?)["”']?\s+(?:chat\s*room|room)\b/i);
          if (showRoomMatch?.[1]) {
            const name = cleanRoomName(showRoomMatch[1]);
            const { error: roomError } = await supabaseAdmin.rpc("set_custom_room_visible", { _caller_code: callerCode, _slug: name, _visible: true });
            if (roomError) {
              return Response.json({ ok: false, error: "Could not find a chatroom called that." }, { status: 400 });
            }
            return Response.json({ ok: true, ai: false, immediate: true, patch: {}, changes: [`Showed the "${name}" chatroom again.`] });
          }

          const current = body.currentConfig ?? {};
          const referenceImage = typeof body.referenceImage === "string" ? body.referenceImage : null;

          if (referenceImage && (!/^data:image\/(png|jpe?g|webp|gif);base64,/i.test(referenceImage) || referenceImage.length > 6_000_000)) {
            return Response.json({ ok: false, error: "Reference image must be a PNG, JPG, WEBP, or GIF under about 4 MB." }, { status: 400 });
          }

          const apiKey = process.env.OPENAI_API_KEY;
          if (!apiKey) {
            const result = fallback(instruction, current);
            return Response.json({ ok: true, ai: false, ...result });
          }

          const prompt = `You are the creator's Sidethoughts website editor.
Interpret the user's entire request, including multiple actions in one message, into a single safe edit plan.
Supported fields only: ${allowedKeys.join(", ")}.
- welcomeCards: return the complete array, preserving existing cards, unless asked to remove a specific one (drop just that one) or clear them all.
- welcomeBadges: same pattern — preserve existing badges, add/remove individual ones by name as requested.
- sectionLabels: an object with optional chat/vent/games/quiet string keys — renames that room-picker section's heading text. Only include keys being changed.
- sectionOrder: an array of "prompt", "rooms", "games" in the order they should appear on the room picker.
- gamesVisible: boolean — whether the games section shows on the room picker at all.
- dmsVisible: boolean — whether direct messages (DMs) are available on the site at all.
- announcementsVisible: boolean — whether the announcements feature/place is shown on the site at all.
- socialLinksVisible: boolean — whether the social media links section is shown at all.
- socialLinks: an array of {label, url} pairs — return the complete array, preserving existing links, unless asked to remove one (drop just that one) or clear them all. Only accept url values starting with http:// or https://.
- partners: an array of {name, url, blurb, logoUrl} objects for the Partners panel — return the complete array, preserving existing partners, unless asked to remove a specific one (drop just that one) or clear them all. url and logoUrl (if given) must start with http:// or https://; if the user doesn't give a logo image URL, return logoUrl as an empty string.
- welcomeCardSize: "sm" | "md" | "lg" — controls how large welcome cards render.
If the user gives an incomplete instruction (e.g. "change the welcome message" with no replacement text, or "rename the games section" with no new name), return an empty patch and empty changes array rather than guessing content — the app will ask a clarifying question.
You may change several supported fields at once. Preserve the current values for fields the user did not request.
Do not invent technical/code/database/authentication/moderation changes — a bug report or code request is out of scope, return an empty patch and empty changes for it.
Return only the JSON schema response.
Current config: ${JSON.stringify(current)}
User request: ${instruction}`;

          const input = referenceImage
            ? [{
                role: "user",
                content: [
                  { type: "input_text", text: prompt },
                  { type: "input_image", image_url: referenceImage },
                ],
              }]
            : prompt;

          const aiResponse = await fetch("https://api.openai.com/v1/responses", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${apiKey}`,
              "content-type": "application/json",
            },
            body: JSON.stringify({
              model: process.env.OPENAI_MODEL || "gpt-4.1-mini",
              input,
              text: {
                format: {
                  type: "json_schema",
                  name: "site_edit",
                  strict: false,
                  schema: siteEditSchema,
                },
              },
              max_output_tokens: 700,
            }),
          });

          if (!aiResponse.ok) {
            // A failed AI call should not make the whole editor unusable.
            return Response.json({ ok: true, ai: false, ...fallback(instruction, current) });
          }

          const payload = await aiResponse.json() as { output_text?: string };
          const rawText = String(payload.output_text || "").trim();
          let parsed: { patch?: unknown; changes?: unknown[] };
          try {
            parsed = JSON.parse(rawText);
          } catch {
            return Response.json({ ok: true, ai: false, ...fallback(instruction, current) });
          }

          const patch = cleanPatch(parsed.patch);
          const changes = Array.isArray(parsed.changes)
            ? parsed.changes.filter((value): value is string => typeof value === "string").slice(0, 8)
            : [];

          if (!Object.keys(patch).length) {
            return Response.json({ ok: true, ai: false, ...fallback(instruction, current) });
          }

          return Response.json({ ok: true, ai: true, patch, changes });
        } catch (error) {
          return Response.json({
            ok: false,
            error: error instanceof Error ? error.message : "Website agent failed.",
          }, { status: 400 });
        }
      },
    },
  },
});
