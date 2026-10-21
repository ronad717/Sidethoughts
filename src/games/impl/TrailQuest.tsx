import { useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Hint, Stage, useGameCanvas } from "../kit";

type Place = "cabin" | "creek" | "grove" | "greenhouse" | "ridge" | "cove" | "lighthouse";
type Choice = { label: string; text: string; next?: Place | "ending"; item?: string };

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
      { label: "Turn the lamp toward the forest", text: "You turn the great lamp until its beam sweeps back over the trees you came through. For a moment, the whole trail is lit at once.", item: "lamp turned" },
      { label: "Sit at the top and watch the sea", text: "You sit by the glass and let the light turn slowly around you. There is nowhere else you need to be right now.", next: "ending" },
      { label: "Start back down, one step at a time", text: "You take the stairs back down, unhurried. The lantern in your hand feels lighter than when you started.", next: "ending" },
    ],
  },
];

const endings = [
  "You walk home beneath a sky full of quiet stars. The little bell stays warm in your pocket.",
  "The lighthouse fades behind you. The path feels familiar now, even though you know you have never walked it before.",
  "At the forest edge, the fireflies disappear one by one. You turn toward home feeling lighter than when you arrived.",
];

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
  const [ending, setEnding] = useState<string | null>(null);
  const [choiceCount, setChoiceCount] = useState(0);
  const transition = useRef(1);

  const current = chapters[chapter];
  const placeData = current.places.find((item) => item.id === place) ?? current.places[0];
  const locationText = useMemo(() => placeData.description, [placeData]);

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

  const choosePlace = (nextPlace: Place) => {
    setPlace(nextPlace);
    const selected = current.places.find((item) => item.id === nextPlace);
    setStory(selected?.description ?? current.text);
  };

  const choose = (choice: Choice) => {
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
      setEnding(
        nextInventory.length >= 3
          ? `You walk home with ${nextInventory.length} small keepsakes from the trail — ${nextInventory.join(", ")} — each one a reason you stopped to look closer instead of just passing through.`
          : endings[choiceCount % endings.length],
      );
      return;
    }
    if (choice.next) {
      const target = chapters.findIndex((item, idx) => idx > chapter && item.places.some((p) => p.id === choice.next));
      if (target >= 0) { setChapter(target); setPlace(choice.next); setStory(chapters[target].text); }
    }
  };

  const restart = () => { setChapter(0); setPlace("cabin"); setStory(chapters[0].text); setInventory([]); setEnding(null); setChoiceCount(0); };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2 text-xs">
        <span className="rounded-full bg-secondary px-3 py-1">Chapter {chapter + 1} of {chapters.length}</span>
        <span className="rounded-full bg-secondary px-3 py-1">{current.title}</span>
        <span className="rounded-full bg-secondary px-3 py-1">{placeData.name}</span>
        {inventory.map((item) => <span key={item} className="rounded-full bg-secondary px-3 py-1">Found: {item}</span>)}
      </div>

      <Stage canvasRef={ref} ratio="aspect-[4/3]" />
      <div className="rounded-2xl border border-border bg-card p-4">
        <div className="text-sm font-semibold">{current.subtitle}</div>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">{story}</p>
        <p className="mt-2 text-xs text-muted-foreground">{locationText}</p>
      </div>

      <div className="grid gap-2 sm:grid-cols-3">
        {current.places.map((p) => (
          <Button key={p.id} variant={p.id === place ? "default" : "secondary"} onClick={() => choosePlace(p.id)}>
            Walk to {p.name}
          </Button>
        ))}
      </div>

      <div className="grid gap-2">
        {current.choices.map((choice) => (
          <Button key={choice.label} variant="outline" className="justify-start h-auto min-h-11 py-2 text-left whitespace-normal" onClick={() => choose(choice)}>
            {choice.label}
          </Button>
        ))}
      </div>

      {ending && (
        <div className="rounded-2xl border border-primary/30 bg-primary/5 p-5 text-center">
          <div className="text-lg font-semibold">The trail ends here</div>
          <p className="mt-2 text-sm text-muted-foreground">{ending}</p>
          <Button className="mt-4" onClick={restart}>Walk the trail again</Button>
        </div>
      )}
      <Hint>First-person, calm and interactive: choose where you walk, watch the scenery move, and let your choices shape the next chapter.</Hint>
    </div>
  );
}
