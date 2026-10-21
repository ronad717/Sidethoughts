import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { Bot, Check, Eye, ImagePlus, Loader2, RotateCcw, Sparkles, Stethoscope, Upload, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/lib/session";
import { defaultSiteConfig, loadSiteConfig, mergeSiteConfig, SiteConfig } from "@/lib/site-config";

const examples = [
  "Change the welcome message to 'A calmer place to talk.'",
  "Rename the site to SafeSpace and change the button to Join now",
  "Add 'No judgment' and 'Open anytime' to the welcome badges",
  "Change the accent color to #8b7cf6",
  "Show an announcement saying 'New rooms are open!'",
  "Add a welcome card called 'Quiet space' with 'Take a break, play a calm game, or just breathe.'",
  "Move the games section below the rooms",
  "Hide the games section",
  "Fix the Word Search because dragging letters doesn't work",
  "Hide DMs from the site",
  "Add the word xyz123 to the slur list",
  "Add a chatroom called Study Hall for homework help",
  "Hide the Study Hall room",
];


function localEdit(instruction: string, current: Required<SiteConfig>): { patch: SiteConfig; changes: string[]; clarify?: string } {
  const text = instruction.trim();
  const patch: SiteConfig = {};
  const changes: string[] = [];
  const clarifications: string[] = [];
  const cards = [...(current.welcomeCards ?? [])];
  const badges = [...(current.welcomeBadges ?? [])];
  const labels = { ...(current.sectionLabels ?? {}) };
  const clean = (value: string) => value.trim().replace(/^["“”'`]+|["“”'`]+$/g, "").trim();
  const addChange = (message: string) => { if (!changes.includes(message)) changes.push(message); };

  // First handle the common multi-action separators without destroying quoted text.
  const clauses = text
    .replace(/\s*;\s*/g, " and ")
    .split(/\s+(?:and then|then|also|and)\s+(?=(?:change|set|rename|name|call|add|create|remove|clear|delete|hide|make|show|include|put|move)\b)/i)
    .map(v => v.trim())
    .filter(Boolean);

  const extract = (clause: string, patterns: RegExp[]) => {
    for (const pattern of patterns) {
      const match = clause.match(pattern);
      if (match?.[1]?.trim()) return clean(match[1]);
    }
    return undefined;
  };

  for (const clause of clauses) {
    const name = extract(clause, [
      /(?:rename|name|call)\s+(?:the\s+)?(?:site|website)\s+(?:to|as)\s+(.+)$/i,
      /(?:site|website)\s+name\s*(?:to|as|=|:)\s*(.+)$/i,
    ]);
    if (name) { patch.brandName = name.slice(0, 80); addChange(`Changed the site name to “${patch.brandName}”.`); continue; }

    // Card WITH a description (several natural phrasings).
    let card = clause.match(/(?:add|create|make)\s+(?:a\s+)?(?:welcome\s+)?(?:card|section|box|block)\s+(?:called|named|titled)\s+["“']?(.+?)["”']?\s+(?:with|saying|that\s+says|containing)\s+["“']?(.+?)["”']?[.!]?$/i)
      ?? clause.match(/(?:add|create)\s+(?:a\s+)?(?:welcome\s+)?(?:card|section|box|block)\s+["“']?(.+?)["”']?\s*[:\-]\s*["“']?(.+?)["”']?$/i);
    if (card?.[1] && card?.[2]) {
      const title = clean(card[1]).slice(0, 100), body = clean(card[2]).slice(0, 240);
      cards.push({ title, text: body });
      patch.welcomeCards = [...cards].slice(0, 6);
      addChange(`Added a welcome card called “${title}”.`);
      continue;
    }
    // "Add a section explaining the games" — real, accurate content about the actual games.
    if (/(?:add|create)\s+(?:a\s+)?section\s+(?:that\s+)?explain(?:ing|s)?\s+(?:the\s+)?games?/i.test(clause)) {
      cards.push({ title: "Games", text: "Play built-in games without leaving the site — Tic Tac Toe, Connect Four, Chess, Chicken Defender, Highway, Breakout, a sliding puzzle, Word Search, Grow a Plant, Stargazing, and Whispering Trail." });
      patch.welcomeCards = [...cards].slice(0, 6);
      addChange("Added a welcome card explaining the games.");
      continue;
    }
    // Card with no description given — add it anyway with editable placeholder text.
    card = clause.match(/(?:add|create|make)\s+(?:a\s+)?(?:welcome\s+)?(?:card|section|box|block)\s+(?:called|named|titled)\s+["“']?(.+?)["”']?[.!]?$/i);
    if (card?.[1]) {
      const title = clean(card[1]).slice(0, 100);
      cards.push({ title, text: "Tell people more about this here." });
      patch.welcomeCards = [...cards].slice(0, 6);
      addChange(`Added a welcome card called “${title}” (add a description any time).`);
      continue;
    }

    const tagline = extract(clause, [
      /(?:change|set)?\s*(?:the\s+)?(?:welcome\s+message|tagline|description|subtitle)\s*(?:to|as|into|=|:)\s*(.+)$/i,
      /(?:make|set)\s+(?:the\s+)?(?:welcome\s+message|tagline)\s+(.+)$/i,
    ]);
    if (tagline) { patch.tagline = tagline.slice(0, 240); addChange("Changed the welcome message/tagline."); continue; }
    if (/^change\s+the\s+welcome\s+message\.?$/i.test(clause.trim())) {
      clarifications.push("I can change the welcome message — what would you like it to say?");
      continue;
    }

    let button = extract(clause, [
      /(?:change|set|make|add)\s+(?:the\s+)?(?:welcome\s+)?button(?:\s+text|\s+label)?\s*(?:to|as|say|says|=|:)\s*(.+)$/i,
      /button\s*(?:text|label)?\s*(?:to|as|=|:)\s*(.+)$/i,
    ]);
    if (!button) button = extract(clause, [/button\s+(?:called|named)\s+["“']?(.+?)["”']?[.!]?$/i]);
    if (button) { patch.welcomeButton = button.slice(0, 80); addChange("Changed the welcome button text."); continue; }
    if (/^change\s+the\s+button\s+text\.?$/i.test(clause.trim())) {
      clarifications.push("I can change the button text — what would you like it to say?");
      continue;
    }

    // "Add a new announcement." with no content — add an obvious placeholder rather than fail.
    if (/^(?:add|show|create)\s+(?:a\s+)?(?:new\s+)?announcement\.?$/i.test(clause.trim())) {
      patch.announcement = "New announcement — update this text.";
      addChange("Added a placeholder announcement — update its text any time.");
      continue;
    }
    const announcement = extract(clause, [
      /(?:add|show|set|change|create)\s+(?:an?\s+)?(?:announcement|banner)\s*(?:saying|with|to|as|=|:)\s*(.+)$/i,
      /(?:announcement|banner)\s*(?:to|as|=|:)\s*(.+)$/i,
    ]);
    if (announcement) { patch.announcement = announcement.slice(0, 240); addChange("Updated the site announcement."); continue; }

    const color = clause.match(/(?:accent|brand|primary)?\s*colou?r\s*(?:to|as|=|:)\s*(#[0-9a-fA-F]{6}|red|pink|purple|violet|blue|sky|teal|green|mint|yellow|orange|peach|brown|black|white|gray|grey|lavender|navy)\b/i)?.[1];
    if (color) {
      const named: Record<string,string> = { red:"#ef4444",pink:"#ec4899",purple:"#8b5cf6",violet:"#7c3aed",blue:"#3b82f6",sky:"#0ea5e9",teal:"#14b8a6",green:"#22c55e",mint:"#34d399",yellow:"#eab308",orange:"#f97316",peach:"#fb923c",brown:"#92400e",black:"#111827",white:"#ffffff",gray:"#6b7280",grey:"#6b7280",lavender:"#a78bfa",navy:"#1e3a8a" };
      patch.accentColor = color.startsWith("#") ? color : named[color.toLowerCase()];
      addChange(`Changed the accent color to ${patch.accentColor}.`);
      continue;
    }

    let badge = clause.match(/(?:add|include)\s+(?:a\s+)?(?:welcome\s+)?badge\s+(?:saying|called|named|that says|with text)\s+["“']?(.+?)["”']?[.!]?$/i);
    if (badge?.[1]) {
      const value = clean(badge[1]).slice(0, 80);
      if (!badges.includes(value)) badges.push(value);
      patch.welcomeBadges = badges.slice(0, 8);
      addChange(`Added “${value}” to the welcome badges.`);
      continue;
    }
    // Multiple quoted badges in one request ("add 'A' and 'B' to the welcome badges") —
    // add each separately instead of merging them into one garbled string.
    const multiBadge = clause.match(/(?:add|include)\s+(?:a\s+)?(?:welcome\s+)?badge\s+(?:called|named|with text|saying|that says)?\s*(.+?)\s*(?:to|in)\s+(?:the\s+)?welcome\s+badges?/i)
      ?? clause.match(/(?:add|include)\s+(.+?)\s+(?:to|in)\s+(?:the\s+)?welcome\s+badges?/i);
    if (multiBadge?.[1]) {
      const quoted = [...multiBadge[1].matchAll(/['"“]([^'"”]+)['"”]/g)].map((m) => m[1].trim()).filter(Boolean);
      const values = (quoted.length >= 2 ? quoted : [clean(multiBadge[1])]).map((v) => v.slice(0, 80));
      values.forEach((v) => { if (!badges.includes(v)) badges.push(v); });
      patch.welcomeBadges = badges.slice(0, 8);
      addChange(`Added ${values.map((v) => `“${v}”`).join(" and ")} to the welcome badges.`);
      continue;
    }

    // Rename a room-picker section's heading text (chat/vent/games/quiet space).
    const rename = clause.match(/rename\s+(?:the\s+)?(prompt|rooms?|games?|quiet(?:\s+space)?|chat|vent)\s+section\s+(?:to|as)\s+["“']?(.+?)["”']?[.!]?$/i);
    if (rename) {
      const word = rename[1] ?? "";
      const key = /games?/i.test(word) ? "games" : /chat/i.test(word) ? "chat" : /vent/i.test(word) ? "vent" : /quiet/i.test(word) ? "quiet" : null;
      if (key && rename[2]) {
        const value = clean(rename[2]);
        (labels as Record<string, string>)[key] = value;
        patch.sectionLabels = { ...labels };
        addChange(`Renamed the ${key} section to “${value}”.`);
        continue;
      }
    }
    const bareRename = clause.match(/^rename\s+the\s+(games?|chat|vent|quiet(?:\s+space)?)\s+section\.?$/i);
    if (bareRename?.[1]) {
      clarifications.push(`I can rename the ${clean(bareRename[1])} section — what would you like it to say?`);
      continue;
    }

    // Resize the welcome cards.
    const sizeMatch = clause.match(/make\s+(?:the\s+)?welcome\s+cards?\s+(smaller|bigger|larger)/i);
    if (sizeMatch?.[1]) {
      const dir = sizeMatch[1].toLowerCase();
      patch.welcomeCardSize = dir === "smaller" ? "sm" : "lg";
      addChange(`Made the welcome cards ${dir}.`);
      continue;
    }
  }

  // Remove a specific, named card or badge — not just "clear all of them".
  let namedRemoval = text.match(/(?:remove|delete|hide)\s+the\s+["“']?(.+?)["”']?\s+card\.?$/i);
  if (namedRemoval?.[1]) {
    const needle = clean(namedRemoval[1]).toLowerCase();
    const found = cards.find((c) => c.title.toLowerCase().includes(needle));
    if (found) { patch.welcomeCards = cards.filter((c) => c !== found); addChange(`Removed the “${found.title}” welcome card.`); }
  }
  namedRemoval = text.match(/(?:remove|delete|hide)\s+the\s+["“']?(.+?)["”']?\s+badge\.?$/i);
  if (namedRemoval?.[1]) {
    const needle = clean(namedRemoval[1]).toLowerCase();
    const found = badges.find((b) => b.toLowerCase().includes(needle));
    if (found) { patch.welcomeBadges = badges.filter((b) => b !== found); addChange(`Removed “${found}” from the welcome badges.`); }
  }

  if (/\b(?:clear|remove|delete|hide)\b.*\b(?:the\s+)?(?:announcement|banner)\b/i.test(text) && !changes.some(c => c.toLowerCase().includes("announcement"))) { patch.announcement = ""; addChange("Removed the site announcement."); }
  if (/\b(?:clear|remove|delete)\b.*\b(?:welcome\s+)?badges?\b/i.test(text)) { patch.welcomeBadges = []; addChange("Cleared the welcome badges."); }
  if (/\b(?:clear|remove|delete)\b.*\b(?:welcome\s+)?(?:cards|sections|boxes|blocks)\b/i.test(text)) { patch.welcomeCards = []; addChange("Cleared the welcome cards."); }
  if (/\b(hide|remove|disable|turn off)\b.*\bgames?\s+section\b/i.test(text)) { patch.gamesVisible = false; addChange("Hid the games section."); }
  if (/\b(show|enable|unhide|bring back|turn on)\b.*\bgames?\s+section\b/i.test(text)) { patch.gamesVisible = true; addChange("Showed the games section."); }
  if (/\b(hide|remove|disable|turn off)\b.*\b(?:dms?|direct messages?|messages? section|messaging)\b/i.test(text)) { patch.dmsVisible = false; addChange("Hid DMs from the site."); }
  if (/\b(show|enable|unhide|bring back|turn on)\b.*\b(?:dms?|direct messages?|messages? section|messaging)\b/i.test(text)) { patch.dmsVisible = true; addChange("Turned DMs back on."); }
  if (/\b(hide|remove|disable|turn off)\b.*\b(?:announcements(?:\s+(?:feature|section|place))?|announcement\s+(?:feature|section|place))\b/i.test(text)) { patch.announcementsVisible = false; addChange("Hid the announcements feature from the site."); }
  if (/\b(show|enable|unhide|bring back|turn on)\b.*\b(?:announcements(?:\s+(?:feature|section|place))?|announcement\s+(?:feature|section|place))\b/i.test(text)) { patch.announcementsVisible = true; addChange("Showed the announcements feature again."); }
  if (/\b(hide|remove|disable|turn off)\b.*\bsocial\s*(?:media\s*)?(?:links?|section|icons?)\b/i.test(text)) { patch.socialLinksVisible = false; addChange("Hid the social media links."); }
  if (/\b(show|enable|unhide|bring back|turn on)\b.*\bsocial\s*(?:media\s*)?(?:links?|section|icons?)\b/i.test(text)) { patch.socialLinksVisible = true; addChange("Showed the social media links again."); }
  const addSocialMatch = text.match(
    /(?:add|set|link)\s+(?:an?\s+|our\s+)?(instagram|tiktok|twitter|x|youtube|discord|facebook|snapchat|reddit|threads)\s*(?:account|link|page|profile)?\s*(?:to|as|:|=)?\s*(https?:\/\/\S+)/i,
  );
  if (addSocialMatch?.[1] && addSocialMatch?.[2]) {
    const KNOWN_LABELS: Record<string, string> = { tiktok: "TikTok", youtube: "YouTube", x: "X" };
    const key = addSocialMatch[1].toLowerCase();
    const label = KNOWN_LABELS[key] ?? (addSocialMatch[1].charAt(0).toUpperCase() + addSocialMatch[1].slice(1).toLowerCase());
    const currentLinks = Array.isArray(current.socialLinks) ? current.socialLinks : [];
    const withoutSameLabel = currentLinks.filter((l) => l.label.toLowerCase() !== label.toLowerCase());
    patch.socialLinks = [...withoutSameLabel, { label, url: addSocialMatch[2] }].slice(0, 10);
    addChange(`Added your ${label} link.`);
  }
  const removeSocialMatch = text.match(/\b(?:remove|delete)\b.*\b(instagram|tiktok|twitter|x|youtube|discord|facebook|snapchat|reddit|threads)\b/i);
  if (removeSocialMatch?.[1]) {
    const label = removeSocialMatch[1].toLowerCase();
    const currentLinks = Array.isArray(current.socialLinks) ? current.socialLinks : [];
    const kept = currentLinks.filter((l) => l.label.toLowerCase() !== label);
    if (kept.length !== currentLinks.length) { patch.socialLinks = kept; addChange(`Removed your ${removeSocialMatch[1]} link.`); }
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
      const base = Array.isArray(current.sectionOrder) && current.sectionOrder.length ? [...current.sectionOrder] : [...known];
      const withoutSubject = base.filter((s) => s !== subject);
      const targetIdx = withoutSubject.indexOf(target);
      const insertAt = direction === "above" || direction === "before" ? targetIdx : targetIdx + 1;
      patch.sectionOrder = [...withoutSubject.slice(0, insertAt), subject, ...withoutSubject.slice(insertAt)];
      addChange(`Moved the ${subject} section ${direction} the ${target} section.`);
    }
  }

  if (!changes.length) {
    if (clarifications.length) return { patch: {}, changes: [], clarify: clarifications.join(" ") };
    throw new Error("No supported local edit found.");
  }
  return { patch, changes };
}

// The real default accent, read live from the actual --primary CSS variable this theme uses —
// not a guessed/hardcoded hex. The previous hardcoded "#7c5cff" (violet) didn't match either
// theme's real default primary color at all, which is exactly why the preview's accent looked
// different from the live site whenever no custom accentColor had been set.
function useDefaultAccent(): string {
  const [fallback, setFallback] = useState("#7c5cff");
  useEffect(() => {
    if (typeof window === "undefined") return;
    const raw = getComputedStyle(document.documentElement).getPropertyValue("--primary").trim();
    if (!raw) return;
    // oklch()/hsl() values can't be used directly in a hex-based style prop below, so resolve
    // them to an actual rgb hex via a throwaway element the browser will compute for us.
    const probe = document.createElement("div");
    probe.style.color = raw.startsWith("oklch") || raw.startsWith("hsl") || raw.startsWith("rgb") ? raw : `oklch(${raw})`;
    document.body.appendChild(probe);
    const rgb = getComputedStyle(probe).color;
    document.body.removeChild(probe);
    const m = rgb.match(/\d+/g);
    if (m && m.length >= 3) {
      const hex = "#" + m.slice(0, 3).map((n) => Math.max(0, Math.min(255, parseInt(n, 10))).toString(16).padStart(2, "0")).join("");
      setFallback(hex);
    }
  }, []);
  return fallback;
}

function Preview({ config, referenceImage }: { config: Required<SiteConfig>; referenceImage: string | null }) {
  const defaultAccent = useDefaultAccent();
  const accent = config.accentColor || defaultAccent;
  return (
    <div className="rounded-2xl border-2 overflow-hidden shadow-lg" style={{ borderColor: accent }}>
      <div className="px-4 py-2 border-b border-border flex items-center justify-between text-xs text-muted-foreground bg-muted/30">
        <span className="flex items-center gap-2 font-medium"><Eye className="w-3.5 h-3.5"/>LIVE-SITE PREVIEW · NOT PUBLISHED</span>
        <span>Users will see it after they reload.</span>
      </div>
      <div className="p-6 text-center" style={{ borderTop: `3px solid ${accent}`, background: `linear-gradient(180deg, ${accent}10, transparent 42%)` }}>
        {referenceImage && <img src={referenceImage} alt="Reference" className="mx-auto mb-4 max-h-28 max-w-full rounded-xl object-contain border border-border" />}
        <div className="text-3xl font-semibold">Welcome to <span style={{ color: accent }}>{config.brandName}</span></div>
        <p className="mt-3 text-muted-foreground">{config.tagline}</p>
        {config.announcement && <div className="mt-4 rounded-xl px-4 py-3 text-sm" style={{ border: `1px solid ${accent}55`, background: `${accent}12` }}>{config.announcement}</div>}
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          {config.welcomeBadges.map((b) => <span key={b} className="rounded-full border border-border bg-card px-3 py-1 text-xs">{b}</span>)}
        </div>
        {config.welcomeCards.length > 0 && (
          <div className="mt-5 grid gap-2 sm:grid-cols-2 text-left">
            {config.welcomeCards.map((card) => <div key={`${card.title}-${card.text}`} className="rounded-xl border border-border bg-card p-3"><b className="text-sm">{card.title}</b><p className="mt-1 text-xs text-muted-foreground">{card.text}</p></div>)}
          </div>
        )}
        <Button className="mt-6" style={{ backgroundColor: accent }}>{config.welcomeButton}</Button>
      </div>
    </div>
  );
}

export function WebsiteAgentTab() {
  const { account } = useSession();
  const [instruction, setInstruction] = useState("");
  const [config, setConfig] = useState(defaultSiteConfig);
  const [draft, setDraft] = useState<Required<SiteConfig> | null>(null);
  const [changes, setChanges] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [aiConnected, setAiConnected] = useState<boolean | null>(null);
  const [referenceImage, setReferenceImage] = useState<string | null>(null);
  const [diagnosis, setDiagnosis] = useState<{ kind: "bug" | "clarify"; message: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => { void loadSiteConfig().then(setConfig); }, []);

  async function runAgent() {
    if (!account || !instruction.trim()) return;
    setLoading(true); setChanges([]); setDraft(null); setDiagnosis(null);
    const command = instruction.trim();
    try {
      // Use the deterministic editor first for supported site changes. This means
      // common commands never fail just because the optional AI service is down.
      try {
        const local = localEdit(command, config);
        if (local.clarify) {
          setAiConnected(false);
          setDiagnosis({ kind: "clarify", message: local.clarify });
          toast.message("Just need one more detail.");
          return;
        }
        const next = mergeSiteConfig({ ...config, ...local.patch });
        setAiConnected(false);
        setDraft(next);
        setChanges(local.changes);
        toast.success("Preview ready — editor understood your changes.");
        return;
      } catch {
        // Fall through to the AI interpreter for requests outside the local vocabulary.
      }

      const response = await fetch("/api/creator/site-agent", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ callerCode: account.account_number, instruction: command, currentConfig: config, referenceImage }),
      });
      const result = await response.json().catch(() => ({})) as { ok?: boolean; ai?: boolean; immediate?: boolean; changes?: string[]; patch?: SiteConfig; error?: string; diagnosis?: string; clarify?: string };
      if (!response.ok || !result.ok) {
        throw new Error(result.error || "The editor could not understand that request. Try changing text, colors, badges, announcements, or adding a welcome card.");
      }
      if (result.immediate) {
        toast.success((result.changes ?? []).join(" ") || "Done.");
        return;
      }
      if (result.clarify) {
        setAiConnected(result.ai ?? false);
        setDiagnosis({ kind: "clarify", message: result.clarify });
        toast.message("Just need one more detail.");
        return;
      }
      if (result.diagnosis) {
        setAiConnected(result.ai ?? false);
        setDiagnosis({ kind: "bug", message: result.diagnosis });
        toast.message("That's a code-level fix, not a content change — see the diagnosis below.");
        return;
      }
      if (!result.patch) {
        throw new Error(result.error || "The editor could not understand that request. Try changing text, colors, badges, announcements, or adding a welcome card.");
      }
      const next = mergeSiteConfig({ ...config, ...result.patch });
      setAiConnected(result.ai ?? false);
      setDraft(next);
      setChanges(result.changes ?? []);
      toast.success("Preview ready — nothing has been published yet.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Website agent failed.");
    } finally { setLoading(false); }
  }

  async function settleChanges() {
    if (!account || !draft) return;
    setCommitting(true);
    try {
      const { error } = await supabase.rpc("update_site_agent_config", {
        _caller_code: account.account_number,
        _config: draft,
      });
      if (error) throw new Error(error.message);
      setConfig(draft);
      setDraft(null);
      setInstruction("");
      // Deliberately do not dispatch a live update: the published version appears
      // to other users after their next reload, as requested.
      toast.success("Changes settled into the live website. Reload to see them here.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not publish the changes.");
    } finally { setCommitting(false); }
  }

  function discardPreview() {
    setDraft(null); setChanges([]); toast.message("Preview discarded.");
  }

  function pickReference(file?: File) {
    if (!file) return;
    if (!file.type.startsWith("image/")) { toast.error("Please choose an image file."); return; }
    if (file.size > 4 * 1024 * 1024) { toast.error("Please keep the reference image under 4 MB."); return; }
    const reader = new FileReader();
    reader.onload = () => setReferenceImage(String(reader.result));
    reader.readAsDataURL(file);
  }

  async function reset() {
    if (!account) return;
    const { error } = await supabase.rpc("update_site_agent_config", {
      _caller_code: account.account_number,
      _config: defaultSiteConfig,
    });
    if (error) { toast.error(error.message); return; }
    setConfig(defaultSiteConfig); setDraft(null); setChanges([]);
    toast.success("Defaults restored. Reload the site to see them applied.");
  }

  const shown = draft ?? config;

  return (
    <div className="space-y-5">
      <div>
        <h3 className="text-sm font-semibold flex items-center gap-2"><Bot className="w-4 h-4"/>AI website editor</h3>
        <p className="text-xs text-muted-foreground mt-1">Describe a content change (text, colors, badges, cards, sections) to preview and publish it live. Describe a bug (e.g. "fix the Word Search dragging") and it'll diagnose the actual code instead — it can't rewrite and redeploy source files from here.</p>
      </div>

      <div className="rounded-xl border border-border bg-card p-3 text-xs text-muted-foreground flex gap-2">
        <Sparkles className="w-4 h-4 shrink-0 text-primary"/>
        <span>{aiConnected === true ? "AI mode is connected." : aiConnected === false ? "Smart fallback mode is active. Add an OPENAI_API_KEY for the full AI interpreter." : "Your changes are never published automatically."}</span>
      </div>

      <Textarea value={instruction} onChange={e => setInstruction(e.target.value)} rows={5} placeholder="Tell me what to change on the website…" />

      <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={e => pickReference(e.target.files?.[0])} />
      {referenceImage ? (
        <div className="rounded-xl border border-border p-3 flex items-center gap-3">
          <img src={referenceImage} alt="Reference preview" className="h-16 w-16 rounded-lg object-cover border border-border" />
          <div className="min-w-0 flex-1 text-xs text-muted-foreground">Image attached as a visual reference for the editor.</div>
          <Button variant="ghost" size="icon" aria-label="Remove reference image" onClick={() => { setReferenceImage(null); if (fileRef.current) fileRef.current.value = ""; }}><X className="w-4 h-4"/></Button>
        </div>
      ) : (
        <Button type="button" variant="outline" className="w-full" onClick={() => fileRef.current?.click()}>
          <ImagePlus className="w-4 h-4 mr-2"/>Add a photo for reference
        </Button>
      )}

      <div className="flex flex-wrap gap-2">
        {examples.map(example => <Button key={example} size="sm" variant="outline" onClick={() => setInstruction(example)}>{example}</Button>)}
      </div>
      <Button className="w-full" onClick={runAgent} disabled={loading || !instruction.trim()}>
        {loading ? <><Loader2 className="w-4 h-4 mr-2 animate-spin"/>Creating preview…</> : <><Sparkles className="w-4 h-4 mr-2"/>Create preview</>}
      </Button>

      {diagnosis && <div className={diagnosis.kind === "bug" ? "rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 space-y-2" : "rounded-xl border border-border bg-muted/30 p-4 space-y-2"}>
        <div className="text-sm font-medium flex items-center gap-2">
          {diagnosis.kind === "bug" ? <><Stethoscope className="w-4 h-4"/>This needs a real code change</> : <><Bot className="w-4 h-4"/>Just need one more detail</>}
        </div>
        <p className="text-xs text-muted-foreground leading-5">{diagnosis.message}</p>
        {diagnosis.kind === "bug" && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => { void navigator.clipboard.writeText(diagnosis.message); toast.success("Diagnosis copied."); }}
          >Copy for your developer</Button>
        )}
      </div>}

      {draft && <div className="space-y-3">
        <Preview config={draft} referenceImage={referenceImage} />
        <div className="rounded-xl border border-primary/30 bg-primary/5 p-3 space-y-2">
          <div className="text-sm font-medium flex items-center gap-2"><Check className="w-4 h-4"/>Proposed changes</div>
          {changes.map((change, i) => <div key={i} className="text-xs text-muted-foreground">• {change}</div>)}
          <div className="grid gap-2 sm:grid-cols-2 pt-2">
            <Button onClick={settleChanges} disabled={committing}><Upload className="w-4 h-4 mr-2"/>{committing ? "Publishing…" : "Settle changes into live website"}</Button>
            <Button variant="outline" onClick={discardPreview} disabled={committing}><RotateCcw className="w-4 h-4 mr-2"/>Discard preview</Button>
          </div>
        </div>
      </div>}

      {!draft && changes.length > 0 && <div className="rounded-xl border border-border p-3 text-xs text-muted-foreground">No pending preview.</div>}

      <div className="space-y-3">
        <div className="text-sm font-medium">Current published settings</div>
        <Input value={shown.brandName} readOnly aria-label="Site name" />
        <Input value={shown.tagline} readOnly aria-label="Tagline" />
        <Input value={shown.welcomeButton} readOnly aria-label="Welcome button" />
        <Input value={shown.announcement || "No announcement"} readOnly aria-label="Announcement" />
      </div>
      <Button variant="secondary" className="w-full" onClick={reset}><RotateCcw className="w-4 h-4 mr-2"/>Reset website content to defaults</Button>
    </div>
  );
}
