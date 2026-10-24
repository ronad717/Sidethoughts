import { useState } from "react";
import { BookOpen, Coins, Heart, Package, Sparkles, Store, Sunrise, Hammer, Trophy, Gift } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCloudSave } from "../save";
import ShopScene from "./ShopScene";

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

const chapterStories: Record<string,string[]> = {
  mira:["Mira has started taking evening walks again.","Mira returns with a notebook of wishes she finally let herself write down.","Mira invites you to the hilltop observatory."],
  theo:["Theo built a listening machine.","Theo brings a tiny device that records rain inside a shell.","Theo asks you to help open a workshop for curious people."],
  ada:["Ada planted flowers, leaving one space empty.","A tiny green shoot appears in Ada's empty space.","Ada gives you a flower petal to keep for a stranger."],
  noor:["Noor has a list of books she wants to read for fun.","Noor tells you about a book she has been writing.","Noor leaves a handwritten story for whoever needs it."],
  pax:["Pax started delivering letters by hand.","Pax finds a letter addressed to the shop, with a map inside.","Pax asks you to deliver the map's last letter."],
  jun:["Jun made a bright yellow scarf.","Jun brings a half-finished coat and asks you to choose a button.","Jun opens a tiny repair corner beside your shop."],
  ellie:["Ellie pinned a new map above her desk.","Ellie marks every place that felt like home.","Ellie invites you to add the shop to her map."],
  sol:["Sol brought a friend in to debate sunsets.","Sol returns with sea glass and a story about almost staying at sea.","Sol gives you a compass that points toward someone you should call."],
  bea:["Bea writes letters, then chooses whether to send them.","Bea sends one letter and feels lighter, even without an answer.","Bea leaves blank postcards for visitors who don't know how to begin."],
  kit:["Kit played in the square for the first time.","Kit returns with a recording of the square.","Kit holds a tiny concert in the shop."]
};
const milestoneList = [
  {id:"first",title:"The first little kindness",desc:"Complete your first order.",reward:15,done:(s:Save)=>s.orders>=1},
  {id:"busy",title:"A busy little shop",desc:"Complete five orders.",reward:25,done:(s:Save)=>s.orders>=5},
  {id:"regulars",title:"The regulars club",desc:"Meet all ten visitors.",reward:40,done:(s:Save)=>s.completed.length>=10},
  {id:"stories",title:"A familiar face",desc:"Discover three character stories.",reward:25,done:(s:Save)=>s.stories.length>=3},
  {id:"upgrade",title:"Making it yours",desc:"Buy your first upgrade.",reward:20,done:(s:Save)=>s.room>=1},
  {id:"chapters",title:"More than a customer",desc:"Reach chapter two with any visitor.",reward:30,done:(s:Save)=>Object.values(s.chapters??{}).some(n=>n>=2)},
  {id:"restore",title:"Careful hands",desc:"Restore three objects.",reward:25,done:(s:Save)=>(s.restored??[]).length>=3},
  {id:"craft",title:"Made with care",desc:"Craft your first keepsake.",reward:20,done:(s:Save)=>(s.crafted??[]).length>=1}
];
const dailyEvents = [
  {title:"Rainy-day visitors",desc:"Every correct order earns 5 extra coins.",bonus:5},
  {title:"A little kindness",desc:"A small kindness bonus is waiting for you.",bonus:12},
  {title:"Market day",desc:"Visitors are feeling generous; correct orders earn 3 extra coins.",bonus:3},
  {title:"A mysterious parcel",desc:"Complete an order to reveal a small reward.",bonus:10},
  {title:"Quiet afternoon",desc:"Take your time. There is no penalty for browsing.",bonus:0}
];


export default function ShopOfAlmosts() {
  const [s,setS] = useCloudSave<Save>("shop-of-almosts-v1",initial);
  const [tab,setTab] = useState<"counter"|"objects"|"stories"|"workshop"|"goals">("counter");
  const [reply,setReply] = useState<string|null>(null);
  const [offering,setOffering] = useState(false);
  const [leaving,setLeaving] = useState(false);
  const person = people.find(p=>p.id===s.current);
  const selected = objects.find(o=>o.id===s.selected);
  const chapter = person ? (s.chapters?.[person.id] ?? 0) : 0;
  const event = dailyEvents[(s.day-1)%dailyEvents.length];
  const welcome = () => {
    const pool=people.filter(p=>!s.completed.includes(p.id)||s.day>1);
    const next=pool[(s.day*3+s.orders*7+s.completed.length)%pool.length];
    setReply(null); setLeaving(false); setOffering(false);
    setS(v=>({...v,current:next.id,selected:null,message:next.name+" has arrived."}));
    setTab("counter");
  };
  const offer = () => {
    if(!person||!selected||offering) return;
    setOffering(true);
    window.setTimeout(() => {
      setOffering(false);
      if(selected.id!==person.object) {
        setS(v=>({...v,coins:Math.max(0,v.coins-2),message:"Not quite what "+person.name+" had in mind. Listen closely and try another object."}));
        return;
      }
      const visitorId=person.id;
      const visitorName=person.name;
      const newStories=s.stories.includes(visitorId)?s.stories:[...s.stories,visitorId];
      const kindness=s.kindness+12;
      const nextChapter=Math.min(3,(s.chapters?.[visitorId]??0)+1);
      const base={...s,coins:s.coins+person.reward+(s.room>=2?3:0)+event.bonus,kindness,level:Math.floor(kindness/60)+1,completed:[...new Set([...s.completed,visitorId])],stories:newStories,chapters:{...(s.chapters??{}),[visitorId]:nextChapter},current:null,selected:null,orders:s.orders+1,message:(chapterStories[visitorId]?.[Math.min(chapter,2)]??person.story)};
      const earned=milestoneList.filter(m=>m.done(base)&&!(s.milestones??[]).includes(m.id));
      setS({...base,coins:base.coins+earned.reduce((total,m)=>total+m.reward,0),milestones:[...(s.milestones??[]),...earned.map(m=>m.id)]});
      setLeaving(true);
      window.setTimeout(() => {
        setLeaving(false);
        setS(v=>{
          const pool=people.filter(p=>!v.completed.includes(p.id));
          if(!pool.length) return {...v,current:null,selected:null,message:"Every regular has shared a little story with you. The shop is full of memories."};
          const next=pool[(v.day*3+v.orders*7+v.completed.length)%pool.length];
          setReply(null);
          return {...v,current:next.id,selected:null,message:next.name+" has arrived."};
        });
      }, 850);
    }, 780);
  };
  return <div className="space-y-4">
    <section className="rounded-2xl border-2 border-[#b88d67] bg-[#fff6e5] p-3 text-center text-[#60432f] shadow-sm"><p className="text-sm">{person ? "Your shop is open. Welcome someone new whenever you are ready." : "Your little shop is quiet. Let’s meet the first visitor."}</p><Button className="mt-2 min-h-12 w-full text-base" onClick={welcome}><Sunrise className="mr-2 h-5 w-5"/>{person ? "Bring in a visitor" : "Start the game · Welcome your first visitor"}</Button></section>
    <ShopScene visitor={person?.name} visitorEmoji={person?.emoji} selected={selected?.id} quote={reply ?? person?.line} selectedEmoji={selected?.emoji} offering={offering} leaving={leaving} />
    <section className="relative overflow-hidden rounded-2xl border border-amber-900/15 bg-[#f5e8d2] p-4 text-[#4e382d] sm:p-5">
      <div className="absolute -right-3 -top-5 text-8xl opacity-10" aria-hidden="true">🪟</div>
      <div className="relative flex items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-[.18em] text-[#8c6249]">A tiny life, in little things</p><h2 className="mt-1 text-2xl font-semibold">The Little Shop of Almosts</h2><p className="mt-1 text-sm text-[#765844]">No timer, no rush. There is always another little story to find.</p></div><div className="rounded-xl bg-[#fff8ec] px-3 py-2 text-center"><div className="text-xs">DAY</div><div className="text-2xl font-bold">{s.day}</div></div></div>
      <div className="mt-4 grid grid-cols-3 gap-2">{[{label:"coins",value:s.coins,Icon:Coins},{label:"kindness",value:s.kindness,Icon:Heart},{label:"shop level",value:s.level,Icon:Store}].map(x=><div key={x.label} className="rounded-xl bg-[#fff8ec]/90 p-3"><x.Icon className="mb-1 h-4 w-4"/><div className="text-lg font-bold">{x.value}</div><div className="text-[11px] text-[#8c6249]">{x.label}</div></div>)}</div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-[#dfc9af]"><div className="h-full rounded-full bg-[#9b7252]" style={{width:(s.kindness%60/60*100)+"%"}}/></div><p className="mt-1 text-right text-[11px] text-[#8c6249]">{s.kindness%60}/60 kindness to next shop level</p>
    </section>
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">{[{id:"counter",label:"Counter",Icon:Store},{id:"objects",label:"Objects",Icon:Package},{id:"stories",label:"Stories",Icon:BookOpen},{id:"workshop",label:"Workshop",Icon:Hammer},{id:"goals",label:"Goals",Icon:Trophy}].map(t=><Button key={t.id} variant={tab===t.id?"default":"secondary"} onClick={()=>setTab(t.id as "counter"|"objects"|"stories"|"workshop"|"goals")}><t.Icon className="mr-1 h-4 w-4"/>{t.label}{t.id==="stories"?" ("+s.stories.length+")":t.id==="goals"?" ("+(s.milestones??[]).length+"/"+milestoneList.length+")":""}</Button>)}</div>
    {tab==="counter"&&<div className="space-y-3">
      <section className="rounded-2xl border bg-card p-4"><div className="mb-3 flex items-center justify-between"><h3 className="font-semibold">The counter</h3><span className="text-xs text-muted-foreground">{s.orders} orders completed</span></div>
      {person?<div className="space-y-3"><div className="flex gap-3"><div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-muted text-3xl">{person.emoji}</div><div><div className="font-semibold">{person.name}</div><div className="text-xs text-muted-foreground">{person.mood}</div><p className="mt-2 text-sm italic">“{person.line}”</p></div></div><div className="rounded-xl border bg-muted/30 p-3"><div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Their request</div><p className="mt-1 text-sm">{person.request}</p></div><div className="rounded-xl border border-amber-900/15 bg-[#fff6e5] p-3 text-[#60432f]"><p className="mb-2 text-xs font-semibold uppercase tracking-wide">What will you say?</p><div className="grid gap-2 sm:grid-cols-3">{[ "That sounds like it means a lot to you.", "Tell me a little more about that.", "I hope this brings you a small bit of comfort." ].map((line,i)=><button key={line} onClick={()=>setReply([line, "I’m listening. You don’t have to explain everything at once.", "I’m glad you came in today."][i])} className={"rounded-xl border px-3 py-2 text-left text-sm transition hover:-translate-y-0.5 hover:bg-white "+(reply===["That sounds like it means a lot to you.","I’m listening. You don’t have to explain everything at once.","I’m glad you came in today."][i]?"border-[#a77752] bg-white shadow-sm":"border-[#e0c7a8] bg-[#fffaf0]")}>{line}</button>)}</div></div><div className="rounded-xl border-2 border-[#c99e76] bg-[#ead2ad] p-3"><div className="mb-2 flex items-center justify-between"><p className="text-xs font-semibold uppercase tracking-wide text-[#76523e]">Little things on the counter</p><span className="text-xs text-[#76523e]">tap to pick up</span></div><div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{objects.map(o=><button key={o.id} onClick={()=>setS(v=>({...v,selected:o.id}))} className={"rounded-xl border p-3 text-left "+(s.selected===o.id?"border-primary bg-primary/10":"bg-background hover:bg-muted")}><span className="text-2xl">{o.emoji}</span><div className="mt-1 text-sm font-medium">{o.name}</div><div className="mt-1 text-[11px] text-muted-foreground">{o.clue}</div></button>)}</div>{selected&&<div className="rounded-xl border border-primary/30 bg-primary/5 p-3"><div className="font-medium">{selected.emoji} {selected.name}</div><p className="mt-1 text-sm text-muted-foreground">{selected.clue}</p><Button className="mt-3 w-full" disabled={offering} onClick={offer}>{offering?"Sending it over…":"Offer this object ✨"}</Button></div>}<Button variant="ghost" className="w-full" onClick={()=>{setLeaving(true);window.setTimeout(()=>{setLeaving(false);setReply(null);setS(v=>({...v,current:null,selected:null,message:person.name+" waves goodbye. The bell rings softly behind them."}));},650)}}>Let them browse for now</Button></div></div>:<div className="py-5 text-center"><div className="text-5xl">🔔</div><p className="mt-3 font-medium">The shop is waiting</p><p className="mx-auto mt-1 max-w-xs text-sm text-muted-foreground">{s.message}</p><Button className="mt-4" onClick={welcome}><Sunrise className="mr-2 h-4 w-4"/>Welcome a visitor</Button></div>}
      {!person&&<Button variant="secondary" className="mt-3 w-full" onClick={()=>setS(v=>({...v,day:v.day+1,current:null,selected:null,message:"Day "+(v.day+1)+". A fresh page, a freshly swept floor, and someone new to meet."}))}>Close day & start tomorrow</Button>}</section>
      <section className="rounded-2xl border bg-card p-4"><div className="flex items-center gap-2"><Sparkles className="h-5 w-5"/><h3 className="font-semibold">Make the shop yours</h3></div><p className="mt-1 text-sm text-muted-foreground">Spend your earnings on upgrades. Each one changes your shop and gives you a little more to work toward.</p><div className="mt-3 space-y-2">{upgrades.map((u,i)=><div key={u.name} className="flex items-center gap-3 rounded-xl border p-3"><div className="text-2xl">{u.emoji}</div><div className="min-w-0 flex-1"><div className="text-sm font-medium">{u.name} {s.room>i&&<span className="text-xs text-emerald-600">· owned</span>}</div><div className="text-xs text-muted-foreground">{["More room for unusual finds.","A new corner to restore rare objects.","A sunlit home for special discoveries."][i]}</div></div><Button size="sm" disabled={s.room!==i||s.coins<u.cost} onClick={()=>setS(v=>({...v,coins:v.coins-u.cost,room:i+1,message:u.name+" is ready! The shop feels more like yours."}))}>{s.room>i?"Owned":u.cost+" 🪙"}</Button></div>)}</div></section>
      <div className="rounded-xl border border-amber-900/10 bg-[#fbf0dd] p-3 text-[#60432f]"><div className="flex items-center gap-2 font-semibold"><Gift className="h-4 w-4"/>{event.title}</div><p className="mt-1 text-sm">{event.desc}</p><p className="mt-2 text-xs opacity-75">Daily event · Changes when you start a new day</p></div><div className="rounded-xl border bg-muted/30 p-3 text-sm"><div className="font-medium">A note from the shop</div><p className="mt-1 text-muted-foreground">{s.message}</p></div>
    </div>}
    {tab==="objects"&&<section className="rounded-2xl border bg-card p-4"><h3 className="font-semibold">Objects with almost-stories</h3><p className="mt-1 text-sm text-muted-foreground">Every object hints at a life that took a different turn.</p><div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">{objects.map(o=><div key={o.id} className="rounded-xl border p-3"><div className="text-2xl">{o.emoji}</div><div className="mt-1 text-sm font-medium">{o.name}</div><p className="mt-1 text-xs text-muted-foreground">{o.clue}</p></div>)}</div><p className="mt-3 text-xs text-muted-foreground">Collection: {objects.length} unusual objects · Shop room {s.room+1}</p></section>}
    {tab==="stories"&&<section className="rounded-2xl border bg-card p-4"><h3 className="font-semibold">The people who pass through</h3><p className="mt-1 text-sm text-muted-foreground">Every regular has three chapters. Serve them again to reveal how their story develops.</p><div className="mt-3 space-y-3">{people.map(p=>{const found=s.stories.includes(p.id);const n=s.chapters?.[p.id]??0;return <div key={p.id} className="rounded-xl border p-3"><div className="flex gap-3"><div className="text-2xl">{found?p.emoji:"❔"}</div><div className="min-w-0 flex-1"><div className="font-medium">{found?p.name:"A story not yet discovered"}</div><p className="mt-1 text-sm text-muted-foreground">{found?(chapterStories[p.id]?.[Math.max(0,Math.min(n-1,2))]??p.story):"Welcome visitors and find the right object to begin a story."}</p><div className="mt-2 flex gap-1">{[0,1,2].map(i=><span key={i} className={"h-1.5 flex-1 rounded-full "+(i<n?"bg-primary":"bg-muted")}/>)}</div><p className="mt-1 text-xs text-muted-foreground">Chapter {Math.min(n,3)} of 3</p></div></div></div>})}</div></section>}
    {tab==="workshop"&&<section className="space-y-3"><div className="rounded-2xl border bg-card p-4"><div className="flex items-center gap-2"><Hammer className="h-5 w-5"/><h3 className="font-semibold">Restoration workshop</h3></div><p className="mt-1 text-sm text-muted-foreground">Spend a few coins to restore unusual objects. Restored keepsakes count toward goals and give you kindness back.</p><div className="mt-3 space-y-2">{objects.map((o,i)=>{const done=(s.restored??[]).includes(o.id);const available=i<Math.min(3+s.room*2+s.level,objects.length);return <div key={o.id} className="flex items-center gap-3 rounded-xl border p-3"><div className="text-2xl">{available?o.emoji:"🔒"}</div><div className="min-w-0 flex-1"><div className="text-sm font-medium">{available?o.name:"A hidden keepsake"}</div><p className="mt-1 text-xs text-muted-foreground">{available?o.clue:"Reach a higher shop level or upgrade your space to discover this object."}</p></div>{available?<Button size="sm" variant={done?"secondary":"default"} disabled={done||s.coins<5} onClick={()=>{const restored=[...(s.restored??[]),o.id];const base={...s,coins:s.coins-5,kindness:s.kindness+3,restored,message:"You carefully restored "+o.name+". A little more of its story shines through."};const earned=milestoneList.filter(m=>m.done(base)&&!(s.milestones??[]).includes(m.id));setS({...base,coins:base.coins+earned.reduce((a,m)=>a+m.reward,0),milestones:[...(s.milestones??[]),...earned.map(m=>m.id)]})}}>{done?"Restored":"Restore · 5 🪙"}</Button>:<span className="text-xs text-muted-foreground">Locked</span>}</div>})}</div><p className="mt-3 text-xs text-muted-foreground">Restored {(s.restored??[]).length}/10 keepsakes.</p></div><div className="rounded-2xl border bg-card p-4"><div className="flex items-center gap-2"><Gift className="h-5 w-5"/><h3 className="font-semibold">Craft a keepsake</h3></div><p className="mt-1 text-sm text-muted-foreground">Small projects for your shop collection.</p>{[{id:"memory-box",name:"Memory Box",emoji:"📦",cost:35,desc:"A home for objects with stories."},{id:"night-lantern",name:"Night Lantern",emoji:"🏮",cost:50,desc:"A warm glow for the shop window."},{id:"wish-mobile",name:"Wish Mobile",emoji:"🎐",cost:75,desc:"A hanging collection of almost-wishes."}].map(item=>{const made=(s.crafted??[]).includes(item.id);return <div key={item.id} className="mt-2 flex items-center gap-3 rounded-xl border p-3"><span className="text-2xl">{item.emoji}</span><div className="min-w-0 flex-1"><div className="text-sm font-medium">{item.name}</div><p className="text-xs text-muted-foreground">{item.desc}</p></div><Button size="sm" disabled={made||s.coins<item.cost} variant={made?"secondary":"default"} onClick={()=>setS(v=>({...v,coins:v.coins-item.cost,crafted:[...(v.crafted??[]),item.id],message:"You made the "+item.name+". The shop feels more like home."}))}>{made?"Made":item.cost+" 🪙"}</Button></div>})}</div></section>}
    {tab==="goals"&&<section className="rounded-2xl border bg-card p-4"><div className="flex items-center gap-2"><Trophy className="h-5 w-5"/><h3 className="font-semibold">Long-term goals</h3></div><p className="mt-1 text-sm text-muted-foreground">Little goals give your visits a direction. No timer, no pressure.</p><div className="mt-3 space-y-2">{milestoneList.map(m=>{const done=m.done(s);const claimed=(s.milestones??[]).includes(m.id);return <div key={m.id} className="flex items-center gap-3 rounded-xl border p-3"><div className="text-xl">{claimed?"🏆":done?"🎁":"🌱"}</div><div className="min-w-0 flex-1"><div className="text-sm font-medium">{m.title}</div><p className="mt-1 text-xs text-muted-foreground">{m.desc}</p></div><div className="text-right text-xs">{claimed?<span className="text-emerald-600">Earned</span>:done?<span className="font-semibold">+{m.reward} 🪙</span>:<span className="text-muted-foreground">In progress</span>}</div></div>})}</div><div className="mt-4 grid grid-cols-2 gap-2"><div className="rounded-xl bg-muted/50 p-3"><div className="text-xs text-muted-foreground">Story chapters</div><div className="text-2xl font-bold">{Object.values(s.chapters??{}).reduce((a,n)=>a+n,0)}/30</div></div><div className="rounded-xl bg-muted/50 p-3"><div className="text-xs text-muted-foreground">Keepsakes restored</div><div className="text-2xl font-bold">{(s.restored??[]).length}/10</div></div></div></section>}
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-dashed p-3 text-xs text-muted-foreground"><span>Day {s.day} · {s.orders} orders · {s.stories.length}/10 stories found</span><span className="ml-auto">Progress saves automatically when available.</span></div>
  </div>;
}
