// Copied from src/lib/anon.ts, which cannot be imported here because it loads Supabase.
const ANIMALS = ("otter panda koala fox sparrow dolphin hedgehog penguin rabbit owl lynx seal turtle badger raccoon bear deer moose kitten puppy " +
  "duckling fawn robin finch heron crane swan goose hare chipmunk squirrel koi narwhal manatee platypus axolotl quokka alpaca llama yak " +
  "gazelle antelope zebra giraffe elephant hippo tapir meerkat mongoose capybara wombat kangaroo wallaby tanuki gecko chameleon toucan parrot peacock flamingo " +
  "puffin kiwi hummingbird kingfisher pelican stingray cuttlefish seahorse jellyfish starfish octopus clam urchin crab lobster shrimp salmon trout minnow perch").split(" ");
const SLURS = ["pussy", "nigga", "retarded", "penis", "dick"];
export const REACTIONS = ["😭", "💔", "💀", "😂", "🤗", "🙁", "👍", "👎", "👀", "❤️"];

export const generateUsername = () =>
  `anonymous-${ANIMALS[Math.floor(Math.random() * ANIMALS.length)]}${Math.floor(Math.random() * 900 + 100)}`;

export function hasSlur(text, extra = []) {
  const words = new Set(text.toLowerCase().split(/[^\p{L}\p{N}_]+/u));
  return [...SLURS, ...extra].some((w) => words.has(w.toLowerCase()));
}

export const isGifUrl = (url) => {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && /^(media\d*|i)\.giphy\.com$/.test(u.hostname);
  } catch { return false; }
};
