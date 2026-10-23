import { useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Hint, Stage, useGameCanvas } from "../kit";

type Place = "cabin" | "creek" | "grove" | "greenhouse" | "ridge" | "cove" | "lighthouse" | "village" | "ruins" | "bridge" | "marsh";
type Choice = { label: string; text: string; next?: Place | "ending"; item?: string; requiresItem?: string; requiresClue?: string; requiresTrust?: number };

type Chapter = {
  title: string;
  subtitle: string;
  text: string;
  places: { id: Place; name: string; description: string }[];
  choices: Choice[];
};

const chapters: Chapter[] = [
  {
    title: "Chapter I · The First Whisper",
    subtitle: "A path appears after dusk.",
    text: "You step into the forest with a small lantern in your hand. The path is damp from an earlier shower. Somewhere ahead, a single bell sounds. You can choose where to begin.",
    places: [
      { id: "cabin", name: "Old cabin", description: "A small timber cabin sits between pines. One warm window is still lit." },
      { id: "creek", name: "Silver creek", description: "A narrow stream winds through moss and stones. You can hear the water before you see it." },
      { id: "grove", name: "Willow grove", description: "Long willow branches hang over a soft path. Tiny fireflies blink between them." },
    ],
    choices: [
      { label: "Read the journal", text: "The journal is written by someone who walked this trail years ago. Its final line says: Follow the sound, not the fear.", item: "old journal" },
      { label: "Follow the creek", text: "You leave the cabin behind. The trail narrows beside the water, and the distant bell sounds again from higher ground.", next: "ridge" },
      { label: "Follow the fireflies", text: "You duck beneath the willow branches. The lights drift ahead like tiny lanterns, leading you deeper into the grove.", next: "grove" },
    ],
  },
  {
    title: "Chapter II · Three Quiet Roads",
    subtitle: "The forest opens into somewhere wider.",
    text: "The trees thin out. Ahead are three paths: one follows the water, one climbs toward the ridge, and one disappears beneath the willows.",
    places: [
      { id: "creek", name: "Moon creek", description: "The stream is wider here. Moonlight breaks across the ripples as you walk beside it." },
      { id: "grove", name: "Willow grove", description: "The branches make a natural tunnel. The ground is covered in silver-green moss." },
      { id: "ridge", name: "Moon ridge", description: "The forest falls away behind you. Far below, a lighthouse turns its beam over the sea." },
    ],
    choices: [
      { label: "Follow the glow through the trees", text: "You leave the ridge path and follow a warm light between the trunks. It isn't the moon — it's something closer, low to the ground, and steady.", next: "greenhouse" },
      { label: "Leave a stone beside the water", text: "You place a smooth stone beside the creek. When you stand, you notice another stone already waiting beside it.", item: "moon stone" },
      { label: "Ask the grove for a direction", text: "You whisper your question. A breeze passes through the branches and bends them gently toward a light you hadn't noticed before.", next: "greenhouse" },
    ],
  },
  {
    title: "Chapter III · The Glass Greenhouse",
    subtitle: "Someone has been tending this a long time.",
    text: "Panes of old glass catch the moonlight. Inside, the air is warm and green, thick with the smell of soil. Rows of plants lean toward a single lamp left burning on a table.",
    places: [
      { id: "greenhouse", name: "Old greenhouse", description: "Glass walls, fogged at the edges. Vines have grown over most of the frame, but the door still opens." },
      { id: "grove", name: "Night grove", description: "Just outside the glass, the willows keep their own quiet watch over the clearing." },
      { id: "ridge", name: "High ridge", description: "Above the greenhouse roof, the ridge trail continues toward the sound of the sea." },
    ],
    choices: [
      { label: "Water the wilting plants", text: "You find a small watering can by the door and tend to the driest leaves. Whoever tends this place isn't here tonight, but they will notice.", item: "greenhouse key" },
      { label: "Head down toward the shore", text: "You leave the warm glass behind. The path slopes downward, and the sound of waves grows steadily louder.", next: "cove" },
      { label: "Take the ridge trail toward the sea", text: "You climb past the greenhouse roof. From here you can see the coastline properly for the first time — and the lighthouse, waiting.", next: "cove" },
    ],
  },
  {
    title: "Chapter IV · The Lantern Cove",
    subtitle: "A forgotten place remembers you.",
    text: "The trail ends at a quiet cove beneath an old lighthouse. Waves roll onto the sand, and a wooden box rests just above the tide line.",
    places: [
      { id: "cove", name: "Lantern cove", description: "A sheltered beach beneath the lighthouse. The water reflects the slow sweep of its lamp." },
      { id: "ridge", name: "High ridge", description: "From the ridge, the forest looks almost unreal — a dark sea of trees beneath the moon." },
      { id: "grove", name: "Night grove", description: "The fireflies have followed you. They hover quietly between the trees as if waiting." },
    ],
    choices: [
      { label: "Open the wooden box", text: "Inside is a tiny brass bell and a note: You were never lost. You were choosing your way.", item: "brass bell" },
      { label: "Ring the bell", text: "The bell makes one soft note. The lighthouse beam passes over the cove, and every firefly lights at once, drifting up toward the tower.", next: "lighthouse", item: "bell light" },
      { label: "Climb to the lighthouse door", text: "You leave the sand behind and cross to the tower. The door is unlocked, and the stairs spiral upward into the dark.", next: "lighthouse" },
    ],
  },
  {
    title: "Chapter V · The Lighthouse",
    subtitle: "The top of the trail.",
    text: "The stairs wind up past dusty windows. At the top, the lamp room is small and warm, glass on every side. From here you can see the whole trail you walked to get here.",
    places: [
      { id: "lighthouse", name: "Lamp room", description: "A round room at the very top of the tower, walled in glass. The lamp turns slowly beside you." },
      { id: "cove", name: "Tideline", description: "Far below, the cove looks small and dark, waves still rolling in exactly as they were." },
      { id: "ridge", name: "Cliff path", description: "The ridge trail is a thin line in the moonlight, winding all the way back to the trees." },
    ],
    choices: [
      { label: "Read the keeper's hidden log", text: "Behind the lamp housing, you find a log sealed with wax. The keeper writes that the lighthouse was not broken: its light was deliberately hidden to protect something beneath the old village.", item: "keeper's log" },
      { label: "Descend toward the drowned village", text: "A narrow stair behind the lamp room leads to a cliff path you could not see from below. Far out in the mist, rooftops glimmer beneath the tide.", next: "village" },
      { label: "Turn the lamp toward the ruined arch", text: "You rotate the great lens. Its beam catches an arch on the far ridge, and symbols shine across the stone like writing under water.", next: "ruins", item: "light sigil" },
    ],
  },
  {
    title: "Chapter VI · The Village Beneath the Mist",
    subtitle: "Some places are lost. Some are waiting.",
    text: "The cliff path descends to a village half swallowed by the sea. Lanterns glow behind warped windows though no one should live here. A bell rings below the water, answering the lighthouse above.",
    places: [
      { id: "village", name: "Drowned village", description: "Old rooftops poke through silver mist. Warm lights blink in windows where the tide should be." },
      { id: "bridge", name: "Rope bridge", description: "A swaying bridge crosses a black ravine. Small bells are tied along its ropes." },
      { id: "marsh", name: "Glass marsh", description: "Still pools mirror the stars. Every ripple briefly shows a different sky." },
    ],
    choices: [
      { label: "Knock on the lit cottage door", text: "The door opens before your knuckles touch it. Inside, a woman with a copper lantern studies your face as if she has been expecting you for years.", next: "bridge", item: "cottage token" },
      { label: "Follow the underwater bell", text: "You kneel beside the tide pool and listen. The bell's rhythm matches the little brass bell in your pocket; the water parts into a narrow path.", next: "marsh" },
      { label: "Search the old notice board", text: "Beneath layers of salt and paper, you find a map of the trail with one place crossed out: the Memory Vault.", item: "vault map" },
    ],
  },
  {
    title: "Chapter VII · The Bridge of Small Promises",
    subtitle: "The trail remembers what you carry.",
    text: "The bridge creaks above a ravine filled with drifting blue lights. Every bell tied to the ropes holds a tiny memory. The bridge will only settle when you choose which memory to carry forward.",
    places: [
      { id: "bridge", name: "Bell bridge", description: "Hundreds of little bells tremble in the wind, each one ringing a different note." },
      { id: "marsh", name: "Glass marsh", description: "A path of flat stones crosses the marsh, but the reflections show steps that are not there." },
      { id: "ruins", name: "Ruined arch", description: "A stone arch stands in the hillside, its carvings faintly lit by the lighthouse beam." },
    ],
    choices: [
      { label: "Ring the bell that sounds like home", text: "The note is warm and familiar. The bridge stops swaying, and a line of blue lights forms a safe path to the far side.", item: "homeward note", next: "ruins" },
      { label: "Leave a keepsake for someone you miss", text: "You leave one small thing on the rope. The wind carries a whisper across the ravine: 'A memory shared is not a memory lost.' Your step grows steadier.", item: "shared memory" },
      { label: "Cross quietly and watch the reflections", text: "You move slowly, watching each reflected step until you notice the one that stays solid even when the water ripples.", next: "marsh" },
    ],
  },
  {
    title: "Chapter VIII · The Memory Vault",
    subtitle: "At last, the mystery has a shape.",
    text: "Behind the ruined arch is a round chamber full of floating glass lights. Each contains a memory from someone who once walked the Whispering Trail. At the center is an empty lantern-shaped space. The missing keeper has been gathering these memories to keep one promise alive.",
    places: [
      { id: "ruins", name: "Ruined arch", description: "Weathered stones carry carvings of a lantern, a bell, and a winding path." },
      { id: "marsh", name: "Mirror marsh", description: "The still water reflects memories instead of faces. Look closely and the past looks back." },
      { id: "lighthouse", name: "Keeper's lamp room", description: "The great lens turns overhead, casting a slow circle of light across the chamber entrance." },
    ],
    choices: [
      { label: "Place the brass bell in the empty lantern", requiresItem: "brass bell", text: "The bell fits perfectly. A figure appears in the glass light: Keeper Elian, younger and smiling, standing beside a girl who looks like Mara. The mystery was never a monster; it was a promise to return the village's lost memories.", item: "restored bell", next: "ending" },
      { label: "Use the light sigil to open every memory", requiresItem: "light sigil", text: "The sigil flares. Hundreds of memories rise like fireflies, and voices fill the vault with laughter, songs, and names. You have found a way to return what the tide took.", item: "memory constellation", next: "ending" },
      { label: "Keep the vault sealed and ask the keeper why", requiresTrust: 2, text: "A quiet voice answers from behind the arch: 'Because some memories hurt before they heal.' You choose to let the keeper explain, rather than decide for everyone.", item: "keeper's truth", next: "ending" },
    ],
  },
];

const endings = [
  "You walk home beneath a sky full of quiet stars. The little bell stays warm in your pocket.",
  "The lighthouse fades behind you. The path feels familiar now, even though you know you have never walked it before.",
  "At the forest edge, the fireflies disappear one by one. You turn toward home feeling lighter than when you arrived.",
];

type TrailCharacter = { name: string; role: string; emoji: string; greeting: string; secret: string; gift: string };
const encounters: Partial<Record<Place, TrailCharacter>> = {
  cabin: { name: "Mara", role: "the keeper's sister", emoji: "🧭", greeting: "You made it. I was beginning to think the trail had forgotten how to bring people here. My brother Elian went to the lighthouse three nights ago and never came back.", secret: "Elian used to ring the brass bell whenever the village was safe. The night he vanished, the bell rang from beneath the sea.", gift: "Mara gives you a torn page from Elian's notebook." },
  creek: { name: "Pip", role: "a fox who collects lost things", emoji: "🦊", greeting: "Oh! A person. A real person. I thought tonight would be all fish and bad weather. Are you looking for something, or did something lose you?", secret: "Pip found a brass button near the water. It smells faintly of lamp oil and sea salt.", gift: "Pip nudges a brass button into your hand." },
  grove: { name: "Nim", role: "a tiny lantern spirit", emoji: "✨", greeting: "Please don't chase the lights. I am the light. Well, one of them. The others are my cousins, and they are terrible at directions.", secret: "The fireflies are gathering around places where memories have gone missing. They are trying to show you the safest way.", gift: "Nim teaches you a firefly call that can reveal hidden paths." },
  greenhouse: { name: "Rowan", role: "the night gardener", emoji: "🌿", greeting: "Mind the blue leaves; they bite when startled. I'm Rowan. I keep this greenhouse alive, though lately the flowers have been blooming with memories that aren't mine.", secret: "One flower repeats a phrase from the keeper's log: 'The light was hidden, not broken.'", gift: "Rowan gives you a moonseed that glows near hidden doors." },
  ridge: { name: "Tamsin", role: "a wandering mapmaker", emoji: "🗺️", greeting: "Don't trust any map that claims this trail is straight. It bends around what people are not ready to find. I'm Tamsin, and I draw the bends.", secret: "The lighthouse beam reveals a second trail only when it passes over the ruined arch.", gift: "Tamsin marks the Memory Vault on your map." },
  cove: { name: "Neri", role: "the last ferry keeper", emoji: "🛶", greeting: "Ferry's not running tonight. The tide has been carrying voices instead of boats. If you hear your name from the water, make sure you know who is saying it.", secret: "The underwater bell is not a warning. It is a signal that someone is waiting to be remembered.", gift: "Neri gives you a tideglass that shows footprints in wet sand." },
  lighthouse: { name: "Keeper Elian", role: "the missing lighthouse keeper", emoji: "🕯️", greeting: "You followed the light all this way. I'm sorry I made the trail so difficult. I thought I could keep the village's memories safe by hiding them from the tide.", secret: "Elian hid the Memory Vault after a storm threatened to wash away the village's shared memories. The lighthouse went dark because he feared the vault would be found by someone who wanted to own those memories.", gift: "Elian entrusts you with the keeper's final key." },
  village: { name: "Mara", role: "the keeper's sister", emoji: "🧭", greeting: "This is where we grew up. The tide took the streets, but not the sound of my brother laughing. I can still hear it when the fog is kind.", secret: "The cottage lights are memories trying to find their way home.", gift: "Mara gives you a cottage token that opens the bridge gate." },
  bridge: { name: "Bellwright Odo", role: "a gentle bridge keeper", emoji: "🔔", greeting: "Every bell here was hung for someone. Some for a person who left, some for a person who returned, and a few for people who never got the chance.", secret: "The bell that sounds like home will calm the bridge. You will know it by the way it makes you feel, not by its pitch.", gift: "Odo gives you a little felt mallet so you can ring a bell without hurting it." },
  marsh: { name: "Luma", role: "a memory-moth", emoji: "🦋", greeting: "I live in reflections. People think that means I live backwards. It only means I see the things they leave behind.", secret: "The marsh shows a true path when you stop trying to force the reflection to match the world.", gift: "Luma gives you a silver thread that can tie two memories together." },
  ruins: { name: "Keeper Elian", role: "the keeper, at last", emoji: "🕯️", greeting: "I hoped someone kind would find the vault. I was wrong to decide that the village could not bear its own memories. I was frightened, and I called it protection.", secret: "The vault can be opened three ways: with the bell, with the lighthouse's light sigil, or by listening to the keeper's truth.", gift: "Elian gives you the final key and lets you choose what happens next." }
};

type ItemInteraction = { action: string; result: string; reward?: string; clue?: string };

function getItemInteraction(item: string, place: Place): ItemInteraction | null {
  const name = item.toLowerCase();
  if (place === "lighthouse" && (name.includes("journal") || name.includes("notebook") || name.includes("keeper's log"))) {
    return { action: "Compare notes with the keeper's log", result: "The torn notes fit the keeper's log. Together they reveal a hidden stair beneath the ruined arch, and a pencilled warning: the vault opens for a choice, not a key.", reward: "keeper's route", clue: "Elian planned a hidden route from the lighthouse to the Memory Vault." };
  }
  if (place === "greenhouse" && name.includes("moonseed")) {
    return { action: "Plant the moonseed", result: "The seed takes root immediately. Silver vines curl around a forgotten floor tile and lift it, revealing a small glass key.", reward: "glass key", clue: "The greenhouse was built over an older passage." };
  }
  if (place === "village" && name.includes("greenhouse key")) {
    return { action: "Unlock the cottage cellar", result: "The key turns with a soft click. The cellar is dry despite the tide, and a map on the wall marks the bell bridge as the safest crossing.", reward: "cellar map", clue: "The cottage cellar contains a safe route to the bell bridge." };
  }
  if (place === "cove" && name.includes("tideglass")) {
    return { action: "Look through the tideglass", result: "Footprints appear in the wet sand, leading from the water to a half-buried ferry post. Under it, you find a token stamped with the lighthouse symbol.", reward: "ferry token", clue: "Someone walked out of the sea and toward the village recently." };
  }
  if (place === "cove" && name.includes("brass bell")) {
    return { action: "Ring the brass bell", result: "Its note travels beneath the waves. A line of pale lights rises from the water, showing a safe path toward the lighthouse stairs.", reward: "undertow charm", clue: "The underwater bell is a signal, not a warning." };
  }
  if (place === "bridge" && (name.includes("mallet") || name.includes("homeward note"))) {
    return { action: name.includes("mallet") ? "Ring the bridge bells gently" : "Play the homeward note", result: "The bells answer one by one until the bridge settles. A hidden latch opens on the far post, revealing a small silver thread.", reward: "silver thread", clue: "The bridge responds to memories offered freely." };
  }
  if (place === "ruins" && (name.includes("light sigil") || name.includes("vault map") || name.includes("keeper's route") || name.includes("cellar map"))) {
    return { action: "Match your clue to the ruined arch", result: "The marks line up. The arch glows, and a seam appears in the stone: the Memory Vault is real, and the keeper left the final decision to whoever found it.", reward: "vault seal", clue: "The vault can be opened, but its memories must be returned by choice." };
  }
  if (place === "marsh" && (name.includes("silver thread") || name.includes("moon stone"))) {
    return { action: "Use the keepsake on the still water", result: "The reflection stops moving even as the wind stirs the marsh. A line of stepping stones appears, pointing toward the ruined arch.", reward: "mirror path", clue: "The marsh reveals a path when you stop forcing the reflection." };
  }
  if (place === "creek" && name.includes("brass button")) {
    return { action: "Fit the button into the carved tree", result: "The button fits a tiny hollow in an old tree. A panel clicks open, holding a small iron key wrapped in oilcloth.", reward: "iron key", clue: "Someone marked this trail long before the lighthouse went dark." };
  }
  if (place === "grove" && (name.includes("firefly") || name.includes("moonseed"))) {
    return { action: "Call to the fireflies", result: "The fireflies gather into an arrow above a narrow path you had missed. They leave one glowing mote in your palm.", reward: "firefly mote", clue: "The lights gather around places where memories are missing." };
  }
  return null;
}

function drawTree(ctx: CanvasRenderingContext2D, x: number, baseY: number, scale: number, sway: number) {
  ctx.save();
  ctx.translate(x + sway, baseY);
  ctx.fillStyle = "#3b302b";
  ctx.fillRect(-5 * scale, -72 * scale, 10 * scale, 72 * scale);
  ctx.fillStyle = "#172820";
  [[-22, -78, 24], [10, -92, 28], [-3, -120, 24], [-28, -108, 20]].forEach(([cx, cy, r]) => {
    ctx.beginPath(); ctx.arc(cx * scale, cy * scale, r * scale, 0, Math.PI * 2); ctx.fill();
  });
  ctx.restore();
}

export default function TrailQuest() {
  const [chapter, setChapter] = useState(0);
  const [place, setPlace] = useState<Place>("cabin");
  const [story, setStory] = useState(chapters[0].text);
  const [inventory, setInventory] = useState<string[]>([]);
  const [usedItems, setUsedItems] = useState<string[]>([]);
  const [exploredPlaces, setExploredPlaces] = useState<Place[]>([]);
  const [puzzle, setPuzzle] = useState<{ title: string; prompt: string; options: string[]; answer: number; reward: string; clue: string; success: string } | null>(null);
  const [puzzleFeedback, setPuzzleFeedback] = useState<string | null>(null);
  const [solvedPuzzles, setSolvedPuzzles] = useState<Place[]>([]);
  const [ending, setEnding] = useState<string | null>(null);
  const [choiceCount, setChoiceCount] = useState(0);
  const [metCharacters, setMetCharacters] = useState<string[]>([]);
  const [characterDialogue, setCharacterDialogue] = useState<string | null>(null);
  const [dialogueLines, setDialogueLines] = useState<string[]>([]);
  const [dialogueIndex, setDialogueIndex] = useState(0);
  const [clues, setClues] = useState<string[]>([]);
  const [trust, setTrust] = useState(0);
  const transition = useRef(1);

  const current = chapters[chapter];
  const placeData = current.places.find((item) => item.id === place) ?? current.places[0];
  const locationText = useMemo(() => placeData.description, [placeData]);
  const character = encounters[place];
  const nextObjective = useMemo(() => {
    if (ending) return "Adventure complete — replay the trail to discover another ending.";
    if (chapter === chapters.length - 1) {
      if (inventory.includes("brass bell")) return "Final goal: place the brass bell in the empty lantern to restore the village memories.";
      if (inventory.includes("light sigil")) return "Final goal: use the light sigil to open the memories in the vault.";
      if (trust >= 2) return "Final goal: ask the keeper why the vault was sealed. Choose the trust option in the Memory Vault.";
      return "Final goal: open the Memory Vault. Explore places and talk to people to find the brass bell, light sigil, or build trust (" + trust + "/2).";
    }
    if (character && !metCharacters.includes(character.name)) return "Talk to " + character.name + " first — conversations reveal clues and give you keepsakes.";
    if (!exploredPlaces.includes(place)) return "Explore " + placeData.name + " to uncover a useful item and a clue.";
    if ((["bridge", "marsh", "lighthouse", "grove"] as Place[]).includes(place) && !solvedPuzzles.includes(place)) {
      return place === "bridge" ? "Try the Bridge Bell Pattern challenge for another clue." : place === "marsh" ? "Solve the Mirror Marsh challenge to reveal a safe route." : place === "lighthouse" ? "Align the lighthouse lens challenge to uncover the light sigil." : "Call the fireflies in the grove to reveal a hidden path.";
    }
    return "Choose one of the story options below to travel onward. If you're unsure, talk to the local character and explore first.";
  }, [ending, chapter, inventory, trust, character, metCharacters, exploredPlaces, place, placeData.name, solvedPuzzles]);

  const ref = useGameCanvas(({ ctx, onFrame }) => {
    let t = 0;
    let lastPlace = place;

    onFrame((dt, w, h) => {
      t += dt;
      if (place !== lastPlace) { transition.current = 0; lastPlace = place; }
      transition.current = Math.min(1, transition.current + dt * 1.7);

      // Gentle head/camera bob gives the feeling of walking forward without making the scene dizzy.
      const bob = Math.sin(t * 2.8) * 2.2;
      const walk = (t * 0.55) % 1;
      ctx.save();
      ctx.translate(0, bob);
      ctx.clearRect(0, -10, w, h + 20);

      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, place === "cove" || place === "lighthouse" ? "#111b31" : "#101a27");
      sky.addColorStop(0.55, place === "ridge" ? "#28384b" : "#20343b");
      sky.addColorStop(1, place === "cove" || place === "lighthouse" ? "#17252d" : "#17291f");
      ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);

      // Moon and subtle clouds.
      ctx.fillStyle = "rgba(235,240,228,.9)";
      ctx.beginPath(); ctx.arc(w * 0.79, h * 0.18, 34, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,.06)";
      for (let i = 0; i < 4; i++) {
        const x = ((i * 220 + t * 3) % (w + 260)) - 130;
        ctx.beginPath(); ctx.ellipse(x, h * (0.22 + i * .045), 90, 14, 0, 0, Math.PI * 2); ctx.fill();
      }

      // Far hills are layered instead of repeated boxes.
      ctx.fillStyle = "#17251f";
      ctx.beginPath();
      ctx.moveTo(0, h * .53); ctx.quadraticCurveTo(w*.18, h*.37, w*.34, h*.52);
      ctx.quadraticCurveTo(w*.56, h*.35, w*.74, h*.51); ctx.quadraticCurveTo(w*.88, h*.4, w, h*.5);
      ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.fill();

      if (place === "cove" || place === "lighthouse") {
        // Sea + moving reflections.
        ctx.fillStyle = "#244650"; ctx.fillRect(0, h*.58, w, h*.42);
        for (let i = 0; i < 12; i++) {
          const y = h*.62 + i*15;
          const shift = ((t*18 + i*43) % 80) - 40;
          ctx.strokeStyle = "rgba(205,230,224,.2)"; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(shift, y); ctx.quadraticCurveTo(w*.45, y-4, w+shift, y); ctx.stroke();
        }
        // Lighthouse with a real beam sweep.
        ctx.fillStyle = "#d7d3c7"; ctx.fillRect(w*.78, h*.28, 22, h*.34);
        ctx.fillStyle = "#9f815e"; ctx.fillRect(w*.755, h*.25, 72, 15);
        ctx.fillStyle = "#d7b25e"; ctx.beginPath(); ctx.arc(w*.79, h*.285, 9, 0, Math.PI*2); ctx.fill();
        ctx.save(); ctx.translate(w*.79, h*.285); ctx.rotate((Math.sin(t*.45)*.42)-.1);
        ctx.fillStyle = "rgba(255,230,150,.13)"; ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(-w*.7,-45); ctx.lineTo(-w*.7,45); ctx.closePath(); ctx.fill(); ctx.restore();
      } else {
        // Forest foreground: trees slide slightly outward as the player walks.
        const sway = Math.sin(t*.7) * 1.2;
        for (let i = -2; i < 9; i++) {
          const x = i * (w/6) + ((walk * w/5) % (w/5));
          const depth = .65 + ((i+2)%4)*.08;
          drawTree(ctx, x, h*.73 + (i%3)*8, depth, sway * (1/depth));
        }
      }

      // Place-specific foreground environment.
      if (place === "cabin") {
        ctx.fillStyle = "#5b4638"; ctx.fillRect(w*.58, h*.44, w*.22, h*.24);
        ctx.fillStyle = "#382b29"; ctx.beginPath(); ctx.moveTo(w*.53,h*.45); ctx.lineTo(w*.69,h*.31); ctx.lineTo(w*.85,h*.45); ctx.closePath(); ctx.fill();
        ctx.fillStyle = "#f2cf7a"; ctx.fillRect(w*.67,h*.5,34,42);
        ctx.fillStyle = "#2b2a27"; ctx.fillRect(w*.45,h*.65, w*.42, h*.06);
        ctx.fillStyle = "#9b7952"; ctx.beginPath(); ctx.arc(w*.69,h*.43,4,0,Math.PI*2); ctx.fill();
      }
      if (place === "creek") {
        ctx.fillStyle = "#3a5c5d"; ctx.beginPath(); ctx.moveTo(0,h*.68); ctx.quadraticCurveTo(w*.28,h*.55,w*.5,h*.72); ctx.quadraticCurveTo(w*.72,h*.86,w,h*.63); ctx.lineTo(w,h); ctx.lineTo(0,h); ctx.closePath(); ctx.fill();
        for (let i=0;i<18;i++) { const x=(i*71)%w, y=h*(.67+((i*17)%25)/100); ctx.fillStyle=i%2?"#697b76":"#53645f"; ctx.beginPath(); ctx.ellipse(x,y,8+(i%4)*3,4,0,0,Math.PI*2); ctx.fill(); }
      }
      if (place === "ridge") {
        ctx.fillStyle = "#30444b"; ctx.beginPath(); ctx.moveTo(0,h*.78); ctx.lineTo(w*.28,h*.49); ctx.lineTo(w*.49,h*.72); ctx.lineTo(w*.7,h*.44); ctx.lineTo(w,h*.68); ctx.lineTo(w,h); ctx.lineTo(0,h); ctx.closePath(); ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,.45)"; ctx.fillRect(w*.73,h*.31,3,40);
      }
      if (place === "grove") {
        for (let i=0;i<7;i++) {
          const x=w*(.08+i*.14); const top=h*(.42+(i%2)*.05);
          ctx.strokeStyle="#4b6557"; ctx.lineWidth=7; ctx.beginPath(); ctx.moveTo(x,h*.82); ctx.quadraticCurveTo(x-18,top+45,x,top); ctx.stroke();
          ctx.strokeStyle="#67836e"; ctx.lineWidth=3; ctx.beginPath(); ctx.moveTo(x,top+18); ctx.quadraticCurveTo(x+35,top+40,x+50,top+10); ctx.stroke();
        }
      }
      if (place === "greenhouse") {
        // Glass panes catching a warm interior glow, plants visible through the frame.
        ctx.fillStyle = "rgba(244,211,126,.14)"; ctx.fillRect(w*.22, h*.34, w*.56, h*.42);
        ctx.strokeStyle = "#4b5c4f"; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(w*.22,h*.76); ctx.lineTo(w*.22,h*.4); ctx.lineTo(w*.5,h*.3); ctx.lineTo(w*.78,h*.4); ctx.lineTo(w*.78,h*.76); ctx.stroke();
        for (let i=1;i<5;i++) { ctx.beginPath(); ctx.moveTo(w*(.22+i*.14), h*.76); ctx.lineTo(w*(.24+i*.13), h*.35); ctx.stroke(); }
        for (let i=0;i<6;i++) {
          const x = w*(.28+((i*37)%50)/100), topY = h*.74;
          ctx.strokeStyle = "#3f5a3f"; ctx.lineWidth = 5;
          ctx.beginPath(); ctx.moveTo(x, topY); ctx.quadraticCurveTo(x-6, topY-30-(i%3)*10, x, topY-52-(i%3)*10); ctx.stroke();
        }
        ctx.fillStyle = "rgba(244,211,126,.55)";
        ctx.beginPath(); ctx.arc(w*.5, h*.62, 8, 0, Math.PI*2); ctx.fill();
      }
      if (place === "lighthouse") {
        // Inside the tower: a curved wall, a round window on the sea, a hanging lantern.
        ctx.fillStyle = "#2a2f38"; ctx.beginPath(); ctx.arc(w*.5, h*1.05, w*.62, Math.PI*1.08, Math.PI*1.92); ctx.fill();
        ctx.strokeStyle = "rgba(200,210,220,.5)"; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.arc(w*.5, h*.42, w*.14, 0, Math.PI*2); ctx.stroke();
        ctx.fillStyle = "rgba(150,190,220,.18)"; ctx.beginPath(); ctx.arc(w*.5, h*.42, w*.13, 0, Math.PI*2); ctx.fill();
        for (let i=0;i<5;i++) {
          const yy = h*(.62 + i*.05);
          ctx.strokeStyle = "rgba(180,175,150,.4)"; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.moveTo(w*(.3 - i*.02), yy); ctx.lineTo(w*(.7 + i*.02), yy - 4); ctx.stroke();
        }
        ctx.strokeStyle = "#9c8a5e"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(w*.5, h*.2); ctx.lineTo(w*.5, h*.3); ctx.stroke();
        ctx.fillStyle = "#f4d37e"; ctx.beginPath(); ctx.arc(w*.5, h*.33, 9, 0, Math.PI*2); ctx.fill();
      }

      // The path is a perspective tunnel with moving texture: this makes walking visible.
      // Skipped inside the lighthouse, where you're climbing stairs rather than a ground path.
      if (place !== "lighthouse") {
        ctx.fillStyle = "#2c322d";
        ctx.beginPath(); ctx.moveTo(w*.34,h); ctx.lineTo(w*.47,h*.55); ctx.lineTo(w*.53,h*.55); ctx.lineTo(w*.68,h); ctx.closePath(); ctx.fill();
        for (let i=0;i<9;i++) {
          const p=(i/9 + walk)%1;
          const y=h*.55 + Math.pow(p,1.65)*h*.45;
          const width=4+p*18;
          ctx.fillStyle="rgba(180,168,135,.22)"; ctx.fillRect(w*.5-width/2,y,width,2+p*2);
        }
      }

      // Fireflies have paths, not random boxes.
      for (let i=0;i<16;i++) {
        const x=w*(.12+((i*29)%76)/100)+Math.sin(t*.35+i)*9;
        const y=h*(.35+((i*17)%36)/100)+Math.cos(t*.5+i)*7;
        const glow=ctx.createRadialGradient(x,y,0,x,y,12); glow.addColorStop(0,"rgba(255,235,130,.7)"); glow.addColorStop(1,"rgba(255,235,130,0)");
        ctx.fillStyle=glow; ctx.beginPath(); ctx.arc(x,y,12,0,Math.PI*2); ctx.fill();
        ctx.fillStyle="#ffe98a"; ctx.beginPath(); ctx.arc(x,y,2.1,0,Math.PI*2); ctx.fill();
      }

      // Animated mist drifts at different depths, adding movement without making the scene busy.
      for (let i = 0; i < 5; i++) {
        const drift = ((t * (7 + i * 2) + i * 173) % (w + 240)) - 120;
        const fogY = h * (0.49 + i * 0.075);
        const fog = ctx.createLinearGradient(drift - 150, fogY, drift + 150, fogY + 10);
        fog.addColorStop(0, "rgba(190,210,202,0)");
        fog.addColorStop(0.5, "rgba(190,210,202,0.075)");
        fog.addColorStop(1, "rgba(190,210,202,0)");
        ctx.fillStyle = fog;
        ctx.beginPath();
        ctx.ellipse(drift, fogY + Math.sin(t + i) * 3, 155 + i * 10, 13 + i * 2, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Draw the character for the current location directly into the world.
      // Each one has a distinct silhouette and a gentle idle animation.
      const npc = encounters[place];
      if (npc) {
        const mx = w * 0.73;
        const foot = h * 0.70;
        const breathe = Math.sin(t * 1.7) * 1.8;
        const bob = Math.sin(t * 2.1) * 2.4;
        ctx.save();
        ctx.translate(0, bob);
        const glow = ctx.createRadialGradient(mx + 17, foot - 30 + breathe, 2, mx + 17, foot - 30 + breathe, place === "grove" || place === "marsh" ? 60 : 45);
        glow.addColorStop(0, place === "grove" || place === "marsh" ? "rgba(154,225,188,0.38)" : "rgba(255,205,104,0.30)");
        glow.addColorStop(1, "rgba(255,205,104,0)");
        ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(mx + 17, foot - 30 + breathe, 58, 0, Math.PI * 2); ctx.fill();

        if (place === "creek") {
          // Pip, the fox: upright ears and a warm orange body.
          ctx.fillStyle = "#c77a42"; ctx.beginPath(); ctx.ellipse(mx, foot - 19 + breathe, 14, 18, 0, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.moveTo(mx - 10, foot - 40 + breathe); ctx.lineTo(mx - 13, foot - 58 + breathe); ctx.lineTo(mx - 2, foot - 47 + breathe); ctx.fill();
          ctx.beginPath(); ctx.moveTo(mx + 10, foot - 40 + breathe); ctx.lineTo(mx + 13, foot - 58 + breathe); ctx.lineTo(mx + 2, foot - 47 + breathe); ctx.fill();
          ctx.fillStyle = "#f3d9b8"; ctx.beginPath(); ctx.ellipse(mx, foot - 36 + breathe, 10, 9, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = "#25232a"; ctx.beginPath(); ctx.arc(mx - 4, foot - 38 + breathe, 1.5, 0, Math.PI * 2); ctx.arc(mx + 4, foot - 38 + breathe, 1.5, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = "#c77a42"; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(mx + 10, foot - 16); ctx.quadraticCurveTo(mx + 28, foot - 10, mx + 24, foot - 25); ctx.stroke();
        } else if (place === "grove" || place === "marsh") {
          // Nim and Luma are small magical creatures, not human silhouettes.
          ctx.fillStyle = place === "grove" ? "rgba(174,244,185,0.95)" : "rgba(182,211,255,0.92)";
          ctx.beginPath(); ctx.ellipse(mx, foot - 31 + breathe, place === "grove" ? 11 : 9, place === "grove" ? 14 : 11, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = "rgba(255,246,198,0.9)"; ctx.beginPath(); ctx.arc(mx - 4, foot - 34 + breathe, 2, 0, Math.PI * 2); ctx.arc(mx + 4, foot - 34 + breathe, 2, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = place === "grove" ? "rgba(174,244,185,0.72)" : "rgba(182,211,255,0.72)"; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.ellipse(mx - 11, foot - 31 + breathe, 10, 5, -0.55 + Math.sin(t) * .12, 0, Math.PI * 2); ctx.ellipse(mx + 11, foot - 31 + breathe, 10, 5, 0.55 - Math.sin(t) * .12, 0, Math.PI * 2); ctx.stroke();
        } else {
          // Travellers and keepers share a readable, hand-drawn adventure-game silhouette.
          const coat = place === "greenhouse" ? "#526c4f" : place === "ridge" ? "#6a667a" : place === "cove" ? "#456a79" : place === "bridge" ? "#7c6c59" : "#53616a";
          ctx.fillStyle = "#211f29";
          ctx.beginPath(); ctx.ellipse(mx - 7, foot - 3, 7, 4, -.12, 0, Math.PI * 2); ctx.ellipse(mx + 7, foot - 3, 7, 4, .12, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = coat;
          ctx.beginPath(); ctx.moveTo(mx - 12, foot - 38 + breathe); ctx.quadraticCurveTo(mx - 20, foot - 14, mx - 15, foot - 5); ctx.lineTo(mx + 15, foot - 5); ctx.quadraticCurveTo(mx + 20, foot - 14, mx + 12, foot - 38 + breathe); ctx.closePath(); ctx.fill();
          ctx.fillStyle = place === "lighthouse" || place === "ruins" ? "#d0b58a" : "#b66f49";
          ctx.beginPath(); ctx.arc(mx, foot - 47 + breathe, 11, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = place === "ridge" ? "#343342" : place === "greenhouse" ? "#324b34" : "#49352f";
          ctx.beginPath(); ctx.arc(mx, foot - 51 + breathe, 12, Math.PI, Math.PI * 2); ctx.lineTo(mx + 11, foot - 43 + breathe); ctx.quadraticCurveTo(mx + 3, foot - 49 + breathe, mx - 10, foot - 41 + breathe); ctx.closePath(); ctx.fill();
          // Expressive face: occasional blinks and a warm, changing smile.
          const blink = Math.abs(Math.sin(t * 1.65 + (place.length * 0.7))) > 0.985;
          ctx.fillStyle = "#29252a";
          ctx.beginPath();
          ctx.ellipse(mx - 4, foot - 45 + breathe, 1.35, blink ? 0.45 : 1.5, 0, 0, Math.PI * 2);
          ctx.ellipse(mx + 4, foot - 45 + breathe, 1.35, blink ? 0.45 : 1.5, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "#6b3d37"; ctx.lineWidth = 1.2; ctx.beginPath();
          ctx.moveTo(mx - 3, foot - 40 + breathe); ctx.quadraticCurveTo(mx, foot - 37 + breathe, mx + 3, foot - 40 + breathe); ctx.stroke();
          // The free hand sways like a greeting while the lantern hand stays steady.
          const wave = Math.sin(t * 4.2) * 5;
          ctx.strokeStyle = "#b66f49"; ctx.lineWidth = 5; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(mx - 7, foot - 32 + breathe); ctx.lineTo(mx - 18, foot - 26 + breathe + wave); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(mx + 7, foot - 32 + breathe); ctx.lineTo(mx + 18, foot - 29 + breathe); ctx.stroke();
          ctx.fillStyle = place === "bridge" ? "#c6c4b8" : "#f4d37e"; ctx.fillRect(mx + 14, foot - 37 + breathe, 10, 13);
          ctx.strokeStyle = "#b99558"; ctx.lineWidth = 1.5; ctx.strokeRect(mx + 14, foot - 37 + breathe, 10, 13);
          if (place === "ridge") {
            ctx.fillStyle = "#2b2938"; ctx.beginPath(); ctx.moveTo(mx - 15, foot - 52 + breathe); ctx.lineTo(mx, foot - 66 + breathe); ctx.lineTo(mx + 15, foot - 52 + breathe); ctx.closePath(); ctx.fill();
          }
        }

        ctx.font = "600 12px system-ui, sans-serif"; ctx.textAlign = "center";
        const labelWidth = Math.max(56, npc.name.length * 7 + 16);
        ctx.fillStyle = "rgba(9,14,18,0.82)"; ctx.beginPath(); ctx.roundRect(mx - labelWidth / 2, foot - 78 + breathe, labelWidth, 19, 8); ctx.fill();
        ctx.fillStyle = "#f6e8c7"; ctx.fillText(npc.name, mx, foot - 65 + breathe);
        ctx.restore();
      }

      // A few leaves float past the camera, moving at different speeds for depth.
      for (let i = 0; i < 7; i++) {
        const x = ((i * 137 + t * (12 + i * 1.7)) % (w + 40)) - 20;
        const y = h * (0.28 + ((i * 19) % 52) / 100) + Math.sin(t * 1.2 + i) * 12;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(Math.sin(t + i) * 0.8);
        ctx.fillStyle = i % 2 ? "rgba(139,169,119,0.52)" : "rgba(193,164,104,0.48)";
        ctx.beginPath();
        ctx.ellipse(0, 0, 5, 2.4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // First-person lantern and hands.
      ctx.fillStyle="#9c6e4d"; ctx.beginPath(); ctx.ellipse(w*.37,h*.95,52,25,-.18,0,Math.PI*2); ctx.ellipse(w*.63,h*.95,52,25,.18,0,Math.PI*2); ctx.fill();
      ctx.fillStyle="#8a633f"; ctx.roundRect(w*.455,h*.78,w*.09,h*.15,12); ctx.fill();
      ctx.fillStyle="#f4d37e"; ctx.beginPath(); ctx.arc(w*.5,h*.81,16+Math.sin(t*3)*1.5,0,Math.PI*2); ctx.fill();
      ctx.strokeStyle="#d7b16a"; ctx.lineWidth=4; ctx.strokeRect(w*.445,h*.76,w*.11,h*.19);

      // Soft vignette keeps the game grounded in first-person perspective.
      const vignette=ctx.createRadialGradient(w*.5,h*.55,w*.18,w*.5,h*.55,w*.75); vignette.addColorStop(0,"rgba(0,0,0,0)"); vignette.addColorStop(1,"rgba(0,0,0,.42)"); ctx.fillStyle=vignette; ctx.fillRect(0,0,w,h);
      ctx.restore();

      if (transition.current < 1) {
        ctx.fillStyle = `rgba(8,12,16,${1-transition.current})`;
        ctx.fillRect(0,0,w,h);
      }
    });
  }, [chapter, place]);

  const talkToCharacter = () => {
    if (!character) return;
    const firstMeeting = !metCharacters.includes(character.name);
    const lines = firstMeeting ? [character.greeting, character.secret, character.gift] : [`${character.name} smiles when they see you again.`, character.secret];
    setMetCharacters((known) => known.includes(character.name) ? known : [...known, character.name]);
    setDialogueLines(lines);
    setDialogueIndex(0);
    setCharacterDialogue(lines[0]);
    if (firstMeeting) {
      setClues((known) => known.includes(character.gift) ? known : [...known, character.gift]);
      setInventory((known) => known.includes(character.gift) ? known : [...known, character.gift]);
    }
    setTrust((value) => value + 1);
  };

  const advanceDialogue = () => {
    if (dialogueIndex < dialogueLines.length - 1) {
      const next = dialogueIndex + 1;
      setDialogueIndex(next);
      setCharacterDialogue(dialogueLines[next]);
      return;
    }
    setCharacterDialogue(null);
    setDialogueLines([]);
    setDialogueIndex(0);
    setStory(`You finish talking with ${character?.name ?? "your companion"}. The trail feels a little less lonely now.`);
  };

  const choose = (choice: Choice) => {
    setCharacterDialogue(null);
    setChoiceCount((value) => value + 1);
    setStory(choice.text);
    let nextInventory = inventory;
    if (choice.item) {
      nextInventory = inventory.includes(choice.item) ? inventory : [...inventory, choice.item];
      setInventory(nextInventory);
    }
    if (choice.next === "ending") {
      // A small but real "game" goal: gathering several keepsakes along the way earns a
      // distinct bonus ending instead of just the usual rotation — something to play toward,
      // not just click through.
      const hasBell = nextInventory.some((item) => item.toLowerCase().includes("bell"));
      const hasTruth = nextInventory.some((item) => item.toLowerCase().includes("truth") || item.toLowerCase().includes("memory"));
      const endingTitle = trust >= 4 && metCharacters.length >= 4 ? "The Trail Remembers You" : hasBell && hasTruth ? "A Promise Returned" : nextInventory.length >= 3 ? "Keeper of Small Things" : "A Quiet Return";
      const endingText = trust >= 4 && metCharacters.length >= 4
        ? `You return the village’s memories with help from ${metCharacters.join(", ")}. No one person owns the past anymore. The lighthouse shines again, not to warn people away, but to guide them home. You earned the ending: ${endingTitle}.`
        : hasBell && hasTruth
          ? `The bell rings, and the keeper finally tells the truth. Together, you return the memories to the people they belong to. The light comes back gently, one window at a time. You earned the ending: ${endingTitle}.`
          : nextInventory.length >= 3
            ? `You walk home carrying ${nextInventory.length} keepsakes — ${nextInventory.slice(0, 5).join(", ")}. You could not solve every mystery, but you left the trail kinder than you found it. You earned the ending: ${endingTitle}.`
            : `${endings[choiceCount % endings.length]} The lighthouse still holds a few secrets, but the path has given you enough to begin again. You earned the ending: ${endingTitle}.`;
      setEnding(endingText);
      return;
    }
    if (choice.next) {
      // If a place appears in several chapters, prefer the next chapter ahead of the
      // player. This keeps routes moving forward instead of accidentally looping back.
      const forwardTarget = chapters.findIndex((item, index) => index > chapter && item.places.some((p) => p.id === choice.next));
      const target = forwardTarget >= 0 ? forwardTarget : chapters.findIndex((item) => item.places.some((p) => p.id === choice.next));
      if (target >= 0) { setChapter(target); setPlace(choice.next); setStory(chapters[target].text); setPuzzle(null); setPuzzleFeedback(null); }
    }
  };

  const explorePlace = () => {
    if (exploredPlaces.includes(place)) return;
    const discoveries: Record<Place, { item: string; clue: string; story: string }> = {
      cabin: { item: "charred map fragment", clue: "The trail has a route that does not appear on ordinary maps.", story: "You search the cabin porch and find a charred map fragment tucked under a loose floorboard. The ink still points toward the coast." },
      creek: { item: "iron key", clue: "The old trail markers were made by someone with access to the lighthouse.", story: "Pip helps you sift through smooth stones. Beneath a flat one is an iron key wrapped in oilcloth." },
      grove: { item: "firefly mote", clue: "The lights gather around places where memories have gone missing.", story: "You follow the fireflies without chasing them. They gather in your cupped hands, leaving one warm mote that glows near hidden paths." },
      greenhouse: { item: "moonseed", clue: "The greenhouse plants react to the missing keeper memories.", story: "Among the blue leaves you find a moonseed pulsing like a tiny heartbeat. It seems to want to be planted somewhere." },
      ridge: { item: "light sigil", clue: "The lighthouse beam reveals marks invisible in ordinary light.", story: "From the ridge you sketch the strange symbol that appears whenever the lighthouse beam crosses the ruined arch." },
      cove: { item: "brass bell", clue: "The underwater bell is a signal that someone is waiting to be remembered.", story: "You reach into the half-buried wooden box and find a small brass bell. Its handle is warm despite the cold sea air." },
      lighthouse: { item: "keeper log", clue: "Elian hid the light to protect memories, not to keep people away.", story: "Behind the lamp housing, a loose panel hides the keeper log. One sentence remains: The vault opens for a choice, not a key." },
      village: { item: "vault map", clue: "The drowned village was built around the Memory Vault.", story: "A salt-stained notice board holds a map. Someone circled a place beneath the ruined arch and wrote: MEMORY VAULT." },
      bridge: { item: "felt mallet", clue: "The bridge bells respond to gentle, deliberate notes.", story: "A small felt mallet hangs from a hook beside the bridge. The bells quiet when you lift it." },
      marsh: { item: "silver thread", clue: "The marsh shows a true path when you stop forcing the reflection.", story: "Something shines beneath the still water. You draw out a silver thread that reflects the stars even in shadow." },
      ruins: { item: "vault seal", clue: "The vault is meant to be opened with care, never claimed as property.", story: "You brush moss from the arch and find a small seal tucked into its carving. It warms when you hold it." },
    };
    const found = discoveries[place];
    setExploredPlaces((known) => [...known, place]);
    setInventory((known) => known.includes(found.item) ? known : [...known, found.item]);
    setClues((known) => known.includes(found.clue) ? known : [...known, found.clue]);
    setStory(found.story); setTrust((value) => value + 1);
  };

  const startPuzzle = () => {
    const puzzles: Partial<Record<Place, { title: string; prompt: string; options: string[]; answer: number; reward: string; clue: string; success: string }>> = {
      bridge: { title: "The Bridge Bell Pattern", prompt: "Odo says the bridge settles when a memory is offered gently. Which pattern sounds like a welcome home?", options: ["Strike every bell loudly", "Two soft notes, then one high note", "Pull the ropes until the bells stop"], answer: 1, reward: "homeward note", clue: "The bridge settles to a gentle three-note pattern.", success: "You tap two soft notes and finish with one high note. The bridge stops swaying, and a hidden latch reveals a homeward note." },
      marsh: { title: "The Mirror Marsh", prompt: "The reflection shows a path that is not visible. What should you do?", options: ["Jump into the deepest reflection", "Throw stones until the image breaks", "Hold still and follow the slowest ripple"], answer: 2, reward: "mirror path", clue: "Stillness reveals the marsh safe stepping stones.", success: "You quiet your breathing and wait. Three real stepping stones rise beneath the surface, forming a safe path to the ruined arch." },
      lighthouse: { title: "Align the Lighthouse Lens", prompt: "The beam briefly reveals the vault marks. Where should you aim it?", options: ["Across the ruined arch on the far ridge", "Straight down into the sea", "Toward the village windows"], answer: 0, reward: "light sigil", clue: "The ruined arch is the entrance the keeper tried to hide.", success: "You turn the lens until the beam catches the ruined arch. Hidden symbols flare to life, and the lens clicks into position." },
      grove: { title: "Call the Fireflies", prompt: "Nim says the lights follow a calm rhythm. How will you call them?", options: ["Chase them through the trees", "Hum three quiet notes and hold out your hand", "Shout at the brightest light"], answer: 1, reward: "firefly mote", clue: "The fireflies answer a calm three-note call.", success: "You hum three soft notes. Fireflies gather in a spiral, lighting a narrow trail hidden behind the willows." },
    };
    const nextPuzzle = puzzles[place];
    if (!nextPuzzle) { setPuzzleFeedback("There is no puzzle here right now. Explore this place or use an item from your inventory."); return; }
    if (solvedPuzzles.includes(place)) { setPuzzleFeedback("You have already solved this challenge. Try another location."); return; }
    setPuzzle(nextPuzzle); setPuzzleFeedback(null);
  };

  const answerPuzzle = (index: number) => {
    if (!puzzle) return;
    if (index !== puzzle.answer) { setPuzzleFeedback("Not quite. Think about the clues and what the characters told you, then try again."); return; }
    setSolvedPuzzles((known) => [...known, place]);
    setInventory((known) => known.includes(puzzle.reward) ? known : [...known, puzzle.reward]);
    setClues((known) => known.includes(puzzle.clue) ? known : [...known, puzzle.clue]);
    setTrust((value) => value + 1); setStory(puzzle.success); setPuzzleFeedback("Challenge complete! You found something useful."); setPuzzle(null);
  };
  const useItem = (item: string) => {
    const interaction = getItemInteraction(item, place);
    if (!interaction) return;
    const interactionId = `${place}:${item}`;
    if (usedItems.includes(interactionId)) return;
    setUsedItems((used) => [...used, interactionId]);
    setStory(interaction.result);
    setCharacterDialogue(null);
    if (interaction.reward) {
      setInventory((known) => known.includes(interaction.reward!) ? known : [...known, interaction.reward!]);
    }
    if (interaction.clue) {
      setClues((known) => known.includes(interaction.clue!) ? known : [...known, interaction.clue!]);
    }
    setTrust((value) => value + 1);
  };

  const restart = () => { setChapter(0); setPlace("cabin"); setStory(chapters[0].text); setInventory([]); setUsedItems([]); setExploredPlaces([]); setPuzzle(null); setPuzzleFeedback(null); setSolvedPuzzles([]); setEnding(null); setChoiceCount(0); setMetCharacters([]); setCharacterDialogue(null); setDialogueLines([]); setDialogueIndex(0); setClues([]); setTrust(0); };

  return (
    <div className="space-y-3 trail-game">
      <style>{`.trail-game .trail-main{display:grid;grid-template-columns:minmax(0,1fr);gap:12px}.trail-game .trail-scene{position:relative;min-width:0}.trail-game .trail-actions{display:flex;flex-direction:column;gap:8px;min-width:0}.trail-game .trail-actions-heading{font-size:12px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:var(--muted-foreground);padding:2px 3px}.trail-game .trail-action{height:auto;min-height:46px;justify-content:flex-start;white-space:normal;text-align:left;gap:10px;padding:10px 12px}.trail-game .trail-action-number{display:inline-flex;flex:0 0 24px;width:24px;height:24px;align-items:center;justify-content:center;border-radius:7px;background:var(--secondary);font-size:11px;font-weight:700}.trail-game .trail-inventory{display:flex;flex-direction:column;gap:5px;border:1px solid var(--border);border-radius:12px;padding:10px 12px;font-size:12px;color:hsl(var(--muted-foreground));overflow-wrap:anywhere}.trail-game .trail-dialogue{position:absolute;left:3%;right:3%;bottom:3%;z-index:3;padding:12px 14px;border:1px solid rgba(240,215,161,.45);border-radius:14px;background:rgba(12,17,22,.94);color:#f6f0df;box-shadow:0 8px 28px rgba(0,0,0,.35);backdrop-filter:blur(8px)}.trail-game .trail-dialogue-name{display:flex;align-items:center;gap:7px;font-size:12px;font-weight:700;color:#f4d37e;margin-bottom:5px}.trail-game .trail-dialogue-dot{width:7px;height:7px;border-radius:50%;background:#f4d37e;box-shadow:0 0 10px #f4d37e}.trail-game .trail-dialogue p{font-size:13px;line-height:1.5;margin-bottom:9px;max-height:28vh;overflow:auto}.trail-game .trail-dialogue button{background:#f4d37e;color:#1d1b17}.trail-game .trail-story-card{display:block}@media (orientation:landscape) and (min-width:650px){.trail-game .trail-main{grid-template-columns:minmax(0,1.65fr) minmax(220px,.8fr);align-items:start}.trail-game .trail-scene>div{aspect-ratio:16/9}.trail-game .trail-actions{max-height:72vh;overflow-y:auto;padding-right:2px}.trail-game .trail-scene canvas{max-height:72vh}.trail-game .trail-dialogue{left:2%;right:2%;bottom:2%;padding:10px 12px}.trail-game .trail-dialogue p{font-size:12px;max-height:20vh}.trail-game .trail-story-card{display:block}.trail-game .trail-story-card p{font-size:12px;line-height:1.45}}`}</style>
      <div className="flex flex-wrap gap-2 text-xs">
        <span className="rounded-full bg-secondary px-3 py-1">Chapter {chapter + 1} of {chapters.length}</span>
        <span className="rounded-full bg-secondary px-3 py-1">{current.title}</span>
        <span className="rounded-full bg-secondary px-3 py-1">{placeData.name}</span>
        {inventory.map((item) => <span key={item} className="rounded-full bg-secondary px-3 py-1">Found: {item}</span>)}
      </div>

      <div className="trail-main">
        <div className="trail-scene">
          <Stage canvasRef={ref} ratio="aspect-[4/3] lg:aspect-[16/9]">
            {characterDialogue && (
              <div className="trail-dialogue" role="dialog" aria-label={`Dialogue with ${character?.name ?? "character"}`}>
                <div className="trail-dialogue-name"><span className="trail-dialogue-dot" />{character?.name ?? "Someone"}</div>
                <p>{characterDialogue}</p>
                <Button size="sm" onClick={advanceDialogue}>{dialogueIndex < dialogueLines.length - 1 ? "Continue  ›" : "Finish conversation"}</Button>
              </div>
            )}
          </Stage>
        </div>
        <div className="trail-actions">
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="rounded-full border border-primary/20 bg-primary/5 px-3 py-1">🤝 Friends: {metCharacters.length}</span>
            <span className="rounded-full border border-primary/20 bg-primary/5 px-3 py-1">🔎 Clues: {clues.length}</span>
            <span className="rounded-full border border-primary/20 bg-primary/5 px-3 py-1">💛 Trust: {trust}</span>
          </div>
          <div className="rounded-2xl border border-primary/30 bg-primary/5 p-3" role="status" aria-live="polite">\n            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary"><span aria-hidden="true">🧭</span> Your next objective</div>\n            <p className="mt-1 text-sm leading-5">{nextObjective}</p>\n          </div>\n          <div className="trail-story-card rounded-2xl border border-border bg-card p-4">
            <div className="text-sm font-semibold">{current.subtitle}</div>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">{story}</p>
            <p className="mt-2 text-xs text-muted-foreground">{locationText}</p>
          </div>
        <div className="trail-actions-heading">{current.title}</div>
        <p className="px-1 text-xs leading-5 text-muted-foreground">{placeData.description}</p>
        {!characterDialogue && character && (
          <Button variant="secondary" className="trail-action" onClick={talkToCharacter}>
            <span className="trail-action-number">✦</span><span>Talk to {character.name}</span>
          </Button>
        )}
        {!characterDialogue && current.choices.map((choice, index) => {
          const missingItem = choice.requiresItem && !inventory.includes(choice.requiresItem);
          const missingClue = choice.requiresClue && !clues.includes(choice.requiresClue);
          const missingTrust = choice.requiresTrust !== undefined && trust < choice.requiresTrust;
          const locked = Boolean(missingItem || missingClue || missingTrust);
          const requirement = missingItem ? "Requires: " + choice.requiresItem : missingClue ? "Find the right clue first" : missingTrust ? "Build trust to " + choice.requiresTrust : null;
          return (
            <Button key={choice.label} variant="outline" className="trail-action" disabled={locked} onClick={() => choose(choice)}>
              <span className="trail-action-number">{locked ? "🔒" : index + 1}</span>
              <span className="flex flex-col gap-1"><span>{choice.label}</span>{requirement && <span className="text-[11px] text-muted-foreground">{requirement}</span>}</span>
            </Button>
          );
        })}
        <div className="rounded-xl border border-border/70 p-3">
          <div className="text-sm font-semibold">🧭 Explore & solve</div>
          <p className="mt-1 text-xs text-muted-foreground">Search this location once to find a useful item and a clue.</p>
          <Button size="sm" variant="secondary" className="mt-2 w-full" disabled={exploredPlaces.includes(place)} onClick={explorePlace}>
            {exploredPlaces.includes(place) ? "Location explored ✓" : "Explore " + placeData.name}
          </Button>
          {(["bridge", "marsh", "lighthouse", "grove"] as Place[]).includes(place) && (
            <Button size="sm" variant="outline" className="mt-2 w-full" disabled={solvedPuzzles.includes(place)} onClick={startPuzzle}>
              {solvedPuzzles.includes(place) ? "Challenge solved ✓" : place === "bridge" ? "Play the bell puzzle" : place === "marsh" ? "Solve the mirror path" : place === "lighthouse" ? "Align the lighthouse lens" : "Call the fireflies"}
            </Button>
          )}
          {puzzle && (
            <div className="mt-3 rounded-lg border border-primary/30 bg-primary/5 p-3">
              <div className="font-semibold text-sm">{puzzle.title}</div>
              <p className="mt-1 text-xs leading-5">{puzzle.prompt}</p>
              <div className="mt-2 flex flex-col gap-2">{puzzle.options.map((option, optionIndex) => <Button key={option} size="sm" variant="outline" className="h-auto min-h-9 whitespace-normal text-left justify-start" onClick={() => answerPuzzle(optionIndex)}>{option}</Button>)}</div>
            </div>
          )}
          {puzzleFeedback && <p className="mt-2 text-xs leading-5 text-muted-foreground" role="status">{puzzleFeedback}</p>}
        </div>
        <div className="trail-inventory">
          <strong>🎒 Inventory · {inventory.length}</strong>
          {inventory.length === 0 ? <span>Your bag is empty. Talk to people and explore to find useful things.</span> : (
            <div className="flex flex-col gap-2 mt-1">
              {inventory.map((item) => {
                const interaction = getItemInteraction(item, place);
                const alreadyUsed = usedItems.includes(`${place}:${item}`);
                return (
                  <div key={item} className="rounded-lg border border-border/70 p-2">
                    <div className="font-medium text-foreground">{item}</div>
                    {interaction && (
                      <Button size="sm" variant="outline" className="mt-2 h-auto min-h-9 w-full whitespace-normal text-left" disabled={alreadyUsed} onClick={() => useItem(item)}>
                        {alreadyUsed ? "Used here ✓" : `Use here: ${interaction.action}`}
                      </Button>
                    )}
                    {!interaction && <span className="mt-1 block text-[11px]">No use here — try another location.</span>}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
      </div>

      {ending && (
        <div className="rounded-2xl border border-primary/30 bg-primary/5 p-5 text-center">
          <div className="text-lg font-semibold">The trail ends here</div>
          <p className="mt-2 text-sm text-muted-foreground">{ending}</p>
          <Button className="mt-4" onClick={restart}>Walk the trail again</Button>
        </div>
      )}
      <Hint>Explore slowly, meet the people who live along the trail, collect their keepsakes, and look for the truth behind the missing lighthouse keeper. The more people you help, the more of the story you can uncover.</Hint>
    </div>
  );
}
