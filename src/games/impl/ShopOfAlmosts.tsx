import { useState } from "react";
import { BookOpen, Coins, Heart, Package, Sparkles, Store, Sunrise, Hammer, Trophy, ScrollText, Gift } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCloudSave } from "../save";

const objects = [
  { id: "moon", name: "Paper Moon", emoji: "🌙", clue: "A moon folded from an unsent letter." },
  { id: "key", name: "Tiny Key", emoji: "🗝️", clue: "A key that fits no lock in the shop." },
  { id: "song", name: "Rain Song", emoji: "🎵", clue: "A melody trapped in a glass bead." },
  { id: "flower", name: "Pressed Flower", emoji: "🌼", clue: "A flower saved for a day that never came." },
  { id: "stone", name: "Warm Stone", emoji: "🪨", clue: "A pocket-sized reminder of home." },
  { id: "thread", name: "Silver Thread", emoji: "🧵", clue: "A thread from a sweater never finished." },
  { id: "cloud", name: "Cloud Jar", emoji: "☁️", clue: "A piece of sky someone missed." },
  { id: "postcard", name: "Blank Postcard", emoji: "💌", clue: "A postcard with a place but no message." },
  { id: "star", name: "Glass Star", emoji: "⭐", clue: "A star made for a wish kept secret." },
  { id: "button", name: "Blue Button", emoji: "🔵", clue: "A button from a coat someone never wore." },
];
const people = [
  { id:"mira", name:"Mira", emoji:"🧣", mood:"thoughtful regular", request:"Something small that reminds me to be brave.", object:"star", line:"I used to make wishes and then apologize for wanting them.", story:"Mira has started taking evening walks again. The stars look less far away lately.", reward:18 },
  { id:"theo", name:"Theo", emoji:"🧢", mood:"fidgety inventor", request:"Anything that sounds like rain, but isn't wet.", object:"song", line:"My grandmother said rain was the sky remembering the sea.", story:"Theo built a listening machine. It works only when he stops trying to fix it.", reward:20 },
  { id:"ada", name:"Ada", emoji:"🪻", mood:"quiet gardener", request:"A flower for a person I haven't met yet.", object:"flower", line:"You can miss a future before it arrives.", story:"Ada planted a row of flowers, leaving one space empty for someone new.", reward:17 },
  { id:"noor", name:"Noor", emoji:"📚", mood:"night-shift librarian", request:"A tiny bit of moonlight I can carry home.", object:"moon", line:"Books are easier to close than memories.", story:"Noor returned with a list of books she wants to read just for fun.", reward:21 },
  { id:"pax", name:"Pax", emoji:"🧤", mood:"forgetful courier", request:"Something that helps me remember where I'm going.", object:"key", line:"I remember every street. It's why I take them I forget.", story:"Pax started delivering letters by hand, just to meet the people at the doors.", reward:16 },
  { id:"jun", name:"Jun", emoji:"🧵", mood:"gentle tailor", request:"A piece of something unfinished. I want to start over.", object:"thread", line:"Starting over sounds grand until you have to pick a color.", story:"Jun made a bright yellow scarf. It doesn't match anything, which is the point.", reward:19 },
  { id:"ellie", name:"Ellie", emoji:"🎒", mood:"curious student", request:"A reminder that home can be more than one place.", object:"stone", line:"I keep a map in my bag. It has places I haven't been yet.", story:"Ellie pinned a new map above her desk, with room for places she hasn't discovered.", reward:18 },
  { id:"sol", name:"Sol", emoji:"⛵", mood:"retired sailor", request:"A little piece of a day I wish had lasted longer.", object:"cloud", line:"The best days never announce they're the best days.", story:"Sol brought a friend in. They argued for an hour about which sunset was bluer.", reward:22 },
  { id:"bea", name:"Bea", emoji:"📮", mood:"letter writer", request:"Something for a message I might never send.", object:"postcard", line:"Not sending it doesn't mean writing it was pointless.", story:"Bea writes letters, then chooses whether they need to travel.", reward:15 },
  { id:"kit", name:"Kit", emoji:"🎒", mood:"shy musician", request:"Something to remind me of a version of myself I liked.", object:"button", line:"I used to sing loudly. The neighbors survived.", story:"Kit played in the square for the first time. Three people danced, including Kit.", reward:16 },
];
type Save = { day:number; coins:number; kindness:number; level:number; room:number; current:string|null; selected:string|null; completed:string[]; stories:string[]; orders:number; message:string; chapters?:Record<string,number>; restored?:string[]; milestones?:string[]; crafted?:string[] };
const initial: Save = { day:1, coins:35, kindness:0, level:1, room:0, current:null, selected:null, completed:[], stories:[], orders:0, message:"The bell above the door is quiet. Someone will be along soon.", chapters:{}, restored:[], milestones:[], crafted:[] };
const upgrades = [{name:"Second shelf",emoji:"🪵",cost:55},{name:"Restoration table",emoji:"🪡",cost:95},{name:"Window garden",emoji:"🪴",cost:150}];

export default function ShopOfAlmosts() {
  const [s,setS] = useCloudSave<Save>("shop-of-almosts-v1",initial);
  const [tab,setTab] = useState<"counter"|"objects"|"stories">("counter");
  const person = people.find(p=>p.id===s.current);
  const selected = objects.find(o=>o.id===s.selected);
  const welcome = () => {
    const pool=people.filter(p=>!s.completed.includes(p.id)||s.day>1);
    const next=pool[(s.day*3+s.orders*7+s.completed.length)%pool.length];
    setS(v=>({...v,current:next.id,selected:null,message:next.name+" has arrived."}));
    setTab("counter");
  };
  const offer = () => {
    if(!person||!selected) return;
    if(selected.id!==person.object) {
      setS(v=>({...v,coins:Math.max(0,v.coins-2),message:"Not quite what "+person.name+" had in mind. Listen closely and try another object."}));
      return;
    }
    const newStories=s.stories.includes(person.id)?s.stories:[...s.stories,person.id];
    const kindness=s.kindness+12;
    setS(v=>({...v,coins:v.coins+person.reward+(v.room>=2?3:0),kindness,level:Math.floor(kindness/60)+1,completed:[...new Set([...v.completed,person.id])],stories:newStories,current:null,selected:null,orders:v.orders+1,message:newStories.length>v.stories.length?person.story:person.name+" smiles and carefully tucks the object away. They'll be back."}));
  };
  return <div className="space-y-4">
    <section className="relative overflow-hidden rounded-2xl border border-amber-900/15 bg-[#f5e8d2] p-4 text-[#4e382d] sm:p-5">
      <div className="absolute -right-3 -top-5 text-8xl opacity-10" aria-hidden="true">🪟</div>
      <div className="relative flex items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-[.18em] text-[#8c6249]">A tiny life, in little things</p><h2 className="mt-1 text-2xl font-semibold">The Little Shop of Almosts</h2><p className="mt-1 text-sm text-[#765844]">No timer, no rush. There is always another little story to find.</p></div><div className="rounded-xl bg-[#fff8ec] px-3 py-2 text-center"><div className="text-xs">DAY</div><div className="text-2xl font-bold">{s.day}</div></div></div>
      <div className="mt-4 grid grid-cols-3 gap-2">{[{label:"coins",value:s.coins,Icon:Coins},{label:"kindness",value:s.kindness,Icon:Heart},{label:"shop level",value:s.level,Icon:Store}].map(x=><div key={x.label} className="rounded-xl bg-[#fff8ec]/90 p-3"><x.Icon className="mb-1 h-4 w-4"/><div className="text-lg font-bold">{x.value}</div><div className="text-[11px] text-[#8c6249]">{x.label}</div></div>)}</div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-[#dfc9af]"><div className="h-full rounded-full bg-[#9b7252]" style={{width:(s.kindness%60/60*100)+"%"}}/></div><p className="mt-1 text-right text-[11px] text-[#8c6249]">{s.kindness%60}/60 kindness to next shop level</p>
    </section>
    <div className="grid grid-cols-3 gap-2">{[{id:"counter",label:"Counter",Icon:Store},{id:"objects",label:"Objects",Icon:Package},{id:"stories",label:"Stories",Icon:BookOpen}].map(t=><Button key={t.id} variant={tab===t.id?"default":"secondary"} onClick={()=>setTab(t.id as typeof tab)}><t.Icon className="mr-1 h-4 w-4"/>{t.label}{t.id==="stories"?" ("+s.stories.length+")":""}</Button>)}</div>
    {tab==="counter"&&<div className="space-y-3">
      <section className="rounded-2xl border bg-card p-4"><div className="mb-3 flex items-center justify-between"><h3 className="font-semibold">The counter</h3><span className="text-xs text-muted-foreground">{s.orders} orders completed</span></div>
      {person?<div className="space-y-3"><div className="flex gap-3"><div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-muted text-3xl">{person.emoji}</div><div><div className="font-semibold">{person.name}</div><div className="text-xs text-muted-foreground">{person.mood}</div><p className="mt-2 text-sm italic">“{person.line}”</p></div></div><div className="rounded-xl border bg-muted/30 p-3"><div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Their request</div><p className="mt-1 text-sm">{person.request}</p></div><div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{objects.map(o=><button key={o.id} onClick={()=>setS(v=>({...v,selected:o.id}))} className={"rounded-xl border p-3 text-left "+(s.selected===o.id?"border-primary bg-primary/10":"bg-background hover:bg-muted")}><span className="text-2xl">{o.emoji}</span><div className="mt-1 text-sm font-medium">{o.name}</div><div className="mt-1 text-[11px] text-muted-foreground">{o.clue}</div></button>)}</div>{selected&&<div className="rounded-xl border border-primary/30 bg-primary/5 p-3"><div className="font-medium">{selected.emoji} {selected.name}</div><p className="mt-1 text-sm text-muted-foreground">{selected.clue}</p><Button className="mt-3 w-full" onClick={offer}>Offer this object</Button></div>}<Button variant="ghost" className="w-full" onClick={()=>setS(v=>({...v,current:null,selected:null,message:person.name+" decides to browse. They may return another day."}))}>Let them browse for now</Button></div>:<div className="py-5 text-center"><div className="text-5xl">🔔</div><p className="mt-3 font-medium">The shop is waiting</p><p className="mx-auto mt-1 max-w-xs text-sm text-muted-foreground">{s.message}</p><Button className="mt-4" onClick={welcome}><Sunrise className="mr-2 h-4 w-4"/>Welcome a visitor</Button></div>}
      {!person&&<Button variant="secondary" className="mt-3 w-full" onClick={()=>setS(v=>({...v,day:v.day+1,message:"Day "+(v.day+1)+". A fresh page, a freshly swept floor, and someone new to meet."}))}>Close day & start tomorrow</Button>}</section>
      <section className="rounded-2xl border bg-card p-4"><div className="flex items-center gap-2"><Sparkles className="h-5 w-5"/><h3 className="font-semibold">Make the shop yours</h3></div><p className="mt-1 text-sm text-muted-foreground">Spend your earnings on upgrades. Each one changes your shop and gives you a little more to work toward.</p><div className="mt-3 space-y-2">{upgrades.map((u,i)=><div key={u.name} className="flex items-center gap-3 rounded-xl border p-3"><div className="text-2xl">{u.emoji}</div><div className="min-w-0 flex-1"><div className="text-sm font-medium">{u.name} {s.room>i&&<span className="text-xs text-emerald-600">· owned</span>}</div><div className="text-xs text-muted-foreground">{["More room for unusual finds.","A new corner to restore rare objects.","A sunlit home for special discoveries."][i]}</div></div><Button size="sm" disabled={s.room>i||s.coins<u.cost} onClick={()=>setS(v=>({...v,coins:v.coins-u.cost,room:i+1,message:u.name+" is ready! The shop feels more like yours."}))}>{s.room>i?"Owned":u.cost+" 🪙"}</Button></div>)}</div></section>
      <div className="rounded-xl border bg-muted/30 p-3 text-sm"><div className="font-medium">A note from the shop</div><p className="mt-1 text-muted-foreground">{s.message}</p></div>
    </div>}
    {tab==="objects"&&<section className="rounded-2xl border bg-card p-4"><h3 className="font-semibold">Objects with almost-stories</h3><p className="mt-1 text-sm text-muted-foreground">Every object hints at a life that took a different turn.</p><div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">{objects.map(o=><div key={o.id} className="rounded-xl border p-3"><div className="text-2xl">{o.emoji}</div><div className="mt-1 text-sm font-medium">{o.name}</div><p className="mt-1 text-xs text-muted-foreground">{o.clue}</p></div>)}</div><p className="mt-3 text-xs text-muted-foreground">Collection: {objects.length} unusual objects · Shop room {s.room+1}</p></section>}
    {tab==="stories"&&<section className="rounded-2xl border bg-card p-4"><h3 className="font-semibold">The people who pass through</h3><p className="mt-1 text-sm text-muted-foreground">Help visitors find the right object to reveal their story. Your discoveries are saved between visits.</p><div className="mt-3 space-y-2">{people.map(p=>{const found=s.stories.includes(p.id);return <div key={p.id} className="flex gap-3 rounded-xl border p-3"><div className="text-2xl">{found?p.emoji:"❔"}</div><div className="min-w-0 flex-1"><div className="font-medium">{found?p.name:"A story not yet discovered"}</div><p className="mt-1 text-sm text-muted-foreground">{found?p.story:"Welcome visitors and find the right object to learn more."}</p></div><span className="text-xs text-muted-foreground">{found?"Found":"Hidden"}</span></div>})}</div></section>}
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-dashed p-3 text-xs text-muted-foreground"><span>Day {s.day} · {s.orders} orders · {s.stories.length}/10 stories found</span><span className="ml-auto">Progress saves automatically when available.</span></div>
  </div>;
}
