import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export type RoomKey = "chat" | "vent" | "games" | "quiet";

export type SocialLink = { label: string; url: string };
export type Announcement = { id: string; text: string; createdAt: string };
export type Partner = { name: string; url: string; blurb: string; logoUrl: string };

export type SiteConfig = {
  brandName?: string;
  tagline?: string;
  announcement?: string;
  welcomeBadges?: string[];
  welcomeButton?: string;
  accentColor?: string;
  welcomeCards?: { title: string; text: string }[];
  gamesVisible?: boolean;
  sectionOrder?: ("prompt" | "rooms" | "games")[];
  sectionLabels?: Partial<Record<RoomKey, string>>;
  welcomeCardSize?: "sm" | "md" | "lg";
  dmsVisible?: boolean;
  announcementsVisible?: boolean;
  announcementHistory?: Announcement[];
  socialLinksVisible?: boolean;
  socialLinks?: SocialLink[];
  partners?: Partner[];
  // Master on/off switches for the newer features — the creator can hide any of these without
  // losing the underlying data (a hidden kindness wall keeps its notes, a hidden topic-room
  // rotation keeps its room pool, etc).
  seasonalReskinsVisible?: boolean;
  topicRoomsVisible?: boolean;
  kindnessWallVisible?: boolean;
  moodCheckinVisible?: boolean;
  timeCapsuleVisible?: boolean;
  achievementsVisible?: boolean;
  coopGamesVisible?: boolean;
  ambientSoundVisible?: boolean;
};

const DEFAULT_SECTION_ORDER: ("prompt" | "rooms" | "games")[] = ["prompt", "rooms", "games"];
const DEFAULT_SECTION_LABELS: Record<RoomKey, string> = { chat: "chat", vent: "vent", games: "games", quiet: "quiet space" };

const DEFAULTS: Required<SiteConfig> = {
  brandName: "Sidethoughts",
  tagline: "A place to chat, vent, play, journal, or just hang out — anonymously.",
  announcement: "",
  welcomeBadges: ["No sign-up", "100% anonymous", "Actually moderated", "Free, always"],
  welcomeButton: "Enter",
  accentColor: "",
  welcomeCards: [],
  gamesVisible: true,
  sectionOrder: DEFAULT_SECTION_ORDER,
  sectionLabels: DEFAULT_SECTION_LABELS,
  welcomeCardSize: "md",
  dmsVisible: true,
  announcementsVisible: true,
  announcementHistory: [],
  socialLinksVisible: true,
  socialLinks: [],
  partners: [{ name: "Vent.", url: "https://justvent.net/", blurb: "A simple place to let it out anonymously — no accounts, no judgement, just space to say the thing.", logoUrl: "" }],
  seasonalReskinsVisible: true,
  topicRoomsVisible: true,
  kindnessWallVisible: true,
  moodCheckinVisible: true,
  timeCapsuleVisible: true,
  achievementsVisible: true,
  coopGamesVisible: true,
  ambientSoundVisible: true,
};

const VALID_SECTIONS = new Set(["prompt", "rooms", "games"]);
const VALID_ROOM_KEYS = new Set(["chat", "vent", "games", "quiet"]);
const VALID_CARD_SIZES = new Set(["sm", "md", "lg"]);

export function mergeSiteConfig(value: unknown): Required<SiteConfig> {
  const raw = (value && typeof value === "object" ? value : {}) as Partial<SiteConfig>;
  const order = Array.isArray(raw.sectionOrder)
    ? raw.sectionOrder.filter((v): v is "prompt" | "rooms" | "games" => typeof v === "string" && VALID_SECTIONS.has(v))
    : [];
  // Any section missing from a partial/invalid order still renders — appended at the end — so nothing silently disappears.
  const completeOrder = [...order, ...DEFAULT_SECTION_ORDER.filter((s) => !order.includes(s))];
  const rawLabels = (raw.sectionLabels && typeof raw.sectionLabels === "object" ? raw.sectionLabels : {}) as Record<string, unknown>;
  const labels: Record<RoomKey, string> = { ...DEFAULT_SECTION_LABELS };
  for (const key of Object.keys(rawLabels)) {
    if (VALID_ROOM_KEYS.has(key) && typeof rawLabels[key] === "string" && (rawLabels[key] as string).trim()) {
      labels[key as RoomKey] = (rawLabels[key] as string).trim().slice(0, 60);
    }
  }
  return {
    ...DEFAULTS,
    ...raw,
    welcomeBadges: Array.isArray(raw.welcomeBadges) && raw.welcomeBadges.length
      ? raw.welcomeBadges.filter(v => typeof v === "string").slice(0, 8)
      : DEFAULTS.welcomeBadges,
    welcomeCards: Array.isArray(raw.welcomeCards)
      ? raw.welcomeCards.filter((v): v is { title: string; text: string } => !!v && typeof v === "object" && typeof (v as any).title === "string" && typeof (v as any).text === "string").slice(0, 6)
      : DEFAULTS.welcomeCards,
    gamesVisible: typeof raw.gamesVisible === "boolean" ? raw.gamesVisible : DEFAULTS.gamesVisible,
    sectionOrder: completeOrder,
    sectionLabels: labels,
    welcomeCardSize: typeof raw.welcomeCardSize === "string" && VALID_CARD_SIZES.has(raw.welcomeCardSize) ? raw.welcomeCardSize : DEFAULTS.welcomeCardSize,
    dmsVisible: typeof raw.dmsVisible === "boolean" ? raw.dmsVisible : DEFAULTS.dmsVisible,
    announcementsVisible: typeof raw.announcementsVisible === "boolean" ? raw.announcementsVisible : DEFAULTS.announcementsVisible,
    seasonalReskinsVisible: typeof raw.seasonalReskinsVisible === "boolean" ? raw.seasonalReskinsVisible : DEFAULTS.seasonalReskinsVisible,
    topicRoomsVisible: typeof raw.topicRoomsVisible === "boolean" ? raw.topicRoomsVisible : DEFAULTS.topicRoomsVisible,
    kindnessWallVisible: typeof raw.kindnessWallVisible === "boolean" ? raw.kindnessWallVisible : DEFAULTS.kindnessWallVisible,
    moodCheckinVisible: typeof raw.moodCheckinVisible === "boolean" ? raw.moodCheckinVisible : DEFAULTS.moodCheckinVisible,
    timeCapsuleVisible: typeof raw.timeCapsuleVisible === "boolean" ? raw.timeCapsuleVisible : DEFAULTS.timeCapsuleVisible,
    achievementsVisible: typeof raw.achievementsVisible === "boolean" ? raw.achievementsVisible : DEFAULTS.achievementsVisible,
    coopGamesVisible: typeof raw.coopGamesVisible === "boolean" ? raw.coopGamesVisible : DEFAULTS.coopGamesVisible,
    ambientSoundVisible: typeof raw.ambientSoundVisible === "boolean" ? raw.ambientSoundVisible : DEFAULTS.ambientSoundVisible,
    announcementHistory: Array.isArray(raw.announcementHistory)
      ? raw.announcementHistory
          .filter((v): v is Announcement => !!v && typeof v === "object" && typeof (v as any).id === "string" && typeof (v as any).text === "string" && typeof (v as any).createdAt === "string")
          .slice(-30)
      : DEFAULTS.announcementHistory,
    socialLinksVisible: typeof raw.socialLinksVisible === "boolean" ? raw.socialLinksVisible : DEFAULTS.socialLinksVisible,
    socialLinks: Array.isArray(raw.socialLinks)
      ? raw.socialLinks
          .filter((v): v is SocialLink => !!v && typeof v === "object" && typeof (v as any).label === "string" && typeof (v as any).url === "string")
          .slice(0, 10)
      : DEFAULTS.socialLinks,
    partners: Array.isArray(raw.partners)
      ? raw.partners
          .filter((v): v is Partner => !!v && typeof v === "object" && typeof (v as any).name === "string" && typeof (v as any).url === "string")
          .map((v) => ({ name: v.name, url: v.url, blurb: typeof v.blurb === "string" ? v.blurb : "", logoUrl: typeof v.logoUrl === "string" ? v.logoUrl : "" }))
          .slice(0, 12)
      : DEFAULTS.partners,
  };
}

export async function loadSiteConfig(): Promise<Required<SiteConfig>> {
  const { data, error } = await supabase.rpc("get_public_site_config");
  if (error) return DEFAULTS;
  return mergeSiteConfig(data);
}

export const defaultSiteConfig = DEFAULTS;

const ANNOUNCEMENT_SEEN_KEY = "sv-announcement-seen";

/** Tracks whether there's an announcement the person hasn't seen yet, so the announcements
 * icon can show a real notification dot instead of always/never showing one. "Seen" is
 * per-device (localStorage) — the point is just to catch someone's eye once per new
 * announcement, not to build read-receipt infrastructure for a single banner line. */
export function useAnnouncementStatus() {
  const [siteConfig, setSiteConfig] = useState(DEFAULTS);
  const [seenAt, setSeenAt] = useState<string | null>(() =>
    typeof window === "undefined" ? null : localStorage.getItem(ANNOUNCEMENT_SEEN_KEY),
  );

  useEffect(() => {
    let alive = true;
    async function load() {
      const config = await loadSiteConfig();
      if (alive) setSiteConfig(config);
    }
    void load();
    const t = setInterval(load, 30_000);
    const onUpdate = (event: Event) => {
      const detail = (event as CustomEvent<SiteConfig>).detail;
      if (detail) setSiteConfig(mergeSiteConfig(detail));
    };
    window.addEventListener("site-config-updated", onUpdate);
    return () => { alive = false; clearInterval(t); window.removeEventListener("site-config-updated", onUpdate); };
  }, []);

  const hasAnnouncement = siteConfig.announcementsVisible && siteConfig.announcement.trim().length > 0;
  // A real "+N" count (how many announcements landed since you last opened the panel), not just
  // a yes/no dot — computed from the full history, not only the latest one.
  const unreadCount = siteConfig.announcementsVisible
    ? siteConfig.announcementHistory.filter((a) => !seenAt || a.createdAt > seenAt).length
    : 0;
  const unread = unreadCount > 0;

  function markSeen() {
    const now = new Date().toISOString();
    localStorage.setItem(ANNOUNCEMENT_SEEN_KEY, now);
    setSeenAt(now);
  }

  return { visible: siteConfig.announcementsVisible, text: siteConfig.announcement, hasAnnouncement, unread, unreadCount, markSeen };
}
