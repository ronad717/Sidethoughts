import { lazy, type ComponentType, type LazyExoticComponent } from "react";

export interface CalmActivity {
  slug: string;
  title: string;
  emoji: string;
  blurb: string;
  howTo: string;
  Component: LazyExoticComponent<ComponentType>;
}

/** Slow, low-pressure things to do when you need a break from the rooms. */
export const CALM_ACTIVITIES: CalmActivity[] = [
  {
    slug: "plant",
    title: "Grow a plant",
    emoji: "🌱",
    blurb: "Choose a plant and a place for it, then grow it slowly over days.",
    howTo: "Your pot sits in the place you picked — tap it to zoom in and water. One in-game day is two real hours.",
    Component: lazy(() => import("./impl/Plant")),
  },
  {
    slug: "stars",
    title: "Stargazing",
    emoji: "✨",
    blurb: "A still night sky you can join into your own constellations.",
    howTo: "The sky stays still. Tap a star, then tap another one to draw a line between them. Nothing can be lost or failed.",
    Component: lazy(() => import("./impl/Stars")),
  },
  {
    slug: "breathe",
    title: "Breathe",
    emoji: "🌬️",
    blurb: "A guided 4-4-6 breathing circle to slow things down.",
    howTo: "Press start and follow the circle: in for 4, hold for 4, out for 6.",
    Component: lazy(() => import("./impl/Breathe")),
  },
  {
    slug: "bubbles",
    title: "Bubbles",
    emoji: "🫧",
    blurb: "Drifting bubbles that slowly speed up. Missing them costs nothing.",
    howTo: "Tap a bubble to pop it. They get quicker over time, but there is no losing.",
    Component: lazy(() => import("./impl/Bubbles")),
  },
  {
    slug: "chess",
    title: "Chess",
    emoji: "♟️",
    blurb: "Play the computer, someone beside you, or invite a friend online.",
    howTo: "Pick a level, tap a piece, then tap a highlighted square. Or play a friend online with invites.",
    Component: lazy(() => import("./impl/Chess")),
  },
  {
    slug: "trail-quest",
    title: "Whispering Trail",
    emoji: "🗺️",
    blurb: "A calm first-person story with chapters, places, animated fireflies, and choices.",
    howTo: "Choose where you want to go, explore each place, then make choices that shape the story. There is no losing.",
    Component: lazy(() => import("./impl/TrailQuest")),
  },
  {
    slug: "flap",
    title: "Flap",
    emoji: "🐤",
    blurb: "One tap keeps you in the air. Simple and oddly soothing.",
    howTo: "Tap, click, or press Space to flap through the gaps.",
    Component: lazy(() => import("./impl/Flap")),
  },
];

export function getActivity(slug: string) {
  return CALM_ACTIVITIES.find((a) => a.slug === slug) ?? null;
}