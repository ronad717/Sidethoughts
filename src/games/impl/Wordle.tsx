import { useCallback, useEffect, useMemo, useState } from "react";
import { useCloudSave } from "../save";
import { Hint } from "../kit";

// A curated pool of common, guessable 5-letter words. Guesses themselves are accepted as any
// 5-letter alphabetic entry rather than checked against a full dictionary — a deliberate,
// honest simplification rather than a half-built word-validity checker.
const WORDS = [
  "about","above","actor","adopt","after","again","agent","agree","ahead","alarm",
  "alert","alike","alive","allow","alone","along","angel","anger","angle","angry",
  "apple","apply","argue","arise","arrow","aside","asset","avoid","awake","award",
  "basic","beach","begin","being","below","bench","birth","black","blame","blank",
  "blend","bless","blind","block","blood","board","boost","bound","brain","brand",
  "brave","bread","break","brief","bring","broad","broke","brown","build","built",
  "cabin","cable","candy","carry","catch","cause","chain","chair","chalk","charm",
  "chase","cheap","check","cheer","chest","chief","child","chill","civil","claim",
  "class","clean","clear","climb","clock","close","cloth","cloud","coach","coast",
  "count","court","cover","craft","crash","crazy","cream","crime","cross","crowd",
  "crown","curve","cycle","dance","dealt","death","dozen","draft","drama","dream",
  "dress","drink","drive","drove","eager","early","earth","elder","elect","empty",
  "enemy","enjoy","enter","entry","equal","error","event","every","exact","exist",
  "extra","faith","false","fault","favor","fence","fever","field","fifth","fifty",
  "fight","final","first","fixed","flame","flash","fleet","float","flock","floor",
  "flour","focus","force","forge","forth","forty","forum","found","frame","fresh",
  "front","frost","fruit","fully","funny","giant","given","glory","goose","grace",
  "grade","grain","grand","grant","grass","great","green","greet","grief","grill",
  "gross","group","grown","guard","guess","guest","guide","habit","happy","harsh",
  "haste","hasty","heart","heavy","hello","hence","honey","honor","horse","hotel",
  "house","human","humor","hurry","ideal","image","imply","index","inner","input",
  "issue","joint","judge","juice","known","label","labor","large","laser","later",
  "laugh","layer","learn","least","leave","legal","level","light","limit","lucky",
  "lunch","magic","major","maker","march","match","maybe","mayor","medal","media",
  "mercy","merge","merit","metal","meter","midst","might","minor","minus","mixed",
  "model","month","moral","motor","mount","mouse","mouth","music","never","newly",
  "noble","noise","north","novel","nurse","ocean","offer","often","olive","order",
  "other","outer","owner","panel","paper","party","pause","peace","phase","phone",
  "photo","piano","piece","pilot","pitch","place","plain","plane","plant","plate",
  "point","porch","power","press","price","pride","prime","print","prior","prize",
  "proof","proud","prove","queen","quick","quiet","quite","radio","raise","range",
  "rapid","reach","ready","realm","rebel","refer","relax","reply","rider","ridge",
  "rifle","right","rival","river","robot","rocky","round","route","royal","rural",
  "sadly","safer","salad","salon","sauce","scale","scare","scene","scope","score",
  "scout","sense","serve","seven","shade","shake","shall","shape","share","shark",
  "sharp","sheep","sheet","shelf","shell","shift","shine","shirt","shock","shoot",
  "shore","short","shown","sight","silly","since","sixth","skill","sleep","slide",
  "slope","small","smart","smell","smile","smoke","snack","solar","solid","solve",
  "sorry","sound","south","space","spare","speak","speed","spend","spent","spine",
  "spite","split","spoke","sport","spray","staff","stage","stake","stand","start",
  "state","steam","steel","stick","still","stock","stone","store","storm","story",
  "strip","stuck","study","stuff","style","sugar","suite","sunny","super","sweet",
  "swift","table","taken","taste","teach","thank","their","theme","there","thick",
  "thing","think","third","those","three","threw","throw","tight","timer","tired",
  "title","today","topic","total","touch","tough","tower","toxic","trace","track",
  "trade","trail","train","treat","trend","trial","tribe","trick","tried","trust",
  "truth","tunes","twice","under","union","unity","until","upper","upset","urban",
  "usage","usual","value","vapor","venue","video","virus","visit","vital","vivid",
  "vocal","voice","waste","watch","water","weigh","weird","whale","wheat","wheel",
  "where","which","while","white","whole","whose","woman","world","worry","worse",
  "worst","worth","would","wound","write","wrong","yield","young","youth","mango",
  "lemon","melon","peach","grape","berry","pearl","amber","coral","azure","beige",
  "ivory","khaki","mocha","rusty","scent","aroma","spark","blaze","flare","glint",
  "gleam","bloom","petal","thorn","roots","vines","shrub","ranch","straw","acorn",
  "maple","birch","cedar","shady","grove","marsh","swamp","brook","creek","cliff",
  "dunes","rocks","brick","glass","brass","topaz","flint","paint","brush","stamp",
  "carve","patio","attic","hedge","toast","bacon","syrup","spice","onion","thyme",
  "basil","chili","broth","roast","whisk","knead","slice","chunk","crumb","crust",
  "flake","churn","froth","weary","messy","noisy","moved","shook","waved","swung",
  "leapt","raced","freed","saved","baked","fried","sowed","chart","graph","grasp",
].filter((w) => w.length === 5);

type Letter = "correct" | "present" | "absent";

function mulberry32(seed: number) {
  return function () {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffledForCycle(cycle: number): string[] {
  const rng = mulberry32(cycle + 7919);
  const arr = [...WORDS];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j]!, arr[i]!];
  }
  return arr;
}
function dayKey(): string {
  const d = new Date();
  return `${d.getUTCFullYear()}-${d.getUTCMonth()}-${d.getUTCDate()}`;
}
function dayNumber(): number {
  const d = new Date();
  const start = Date.UTC(d.getUTCFullYear(), 0, 0);
  const now = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  return Math.floor((now - start) / 86_400_000);
}
function todaysWord(): string {
  const n = dayNumber();
  const cycle = Math.floor(n / WORDS.length);
  const index = n % WORDS.length;
  return shuffledForCycle(cycle)[index]!;
}

/** Correct Wordle-style scoring, handling duplicate letters properly (no over-marking yellow). */
function scoreGuess(guess: string, answer: string): Letter[] {
  const result: Letter[] = new Array(5).fill("absent");
  const answerLetters = answer.split("");
  const used = new Array(5).fill(false);
  for (let i = 0; i < 5; i++) {
    if (guess[i] === answerLetters[i]) { result[i] = "correct"; used[i] = true; }
  }
  for (let i = 0; i < 5; i++) {
    if (result[i] === "correct") continue;
    const idx = answerLetters.findIndex((c, j) => !used[j] && c === guess[i]);
    if (idx !== -1) { result[i] = "present"; used[idx] = true; }
  }
  return result;
}

interface Save { date: string; guesses: string[]; status: "playing" | "won" | "lost"; winStreak: number; }
const INITIAL: Save = { date: "", guesses: [], status: "playing", winStreak: 0 };

const KEY_ROWS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];
const TILE_STYLE: Record<Letter, string> = {
  correct: "bg-[#4ade80] border-[#4ade80] text-black",
  present: "bg-[#facc15] border-[#facc15] text-black",
  absent: "bg-muted border-border text-muted-foreground",
};

export default function Wordle() {
  const [s, setS] = useCloudSave<Save>("wordle-v1", INITIAL);
  const [current, setCurrent] = useState("");
  const [shakeRow, setShakeRow] = useState(false);
  const answer = useMemo(() => todaysWord(), []);
  const today = dayKey();

  useEffect(() => {
    if (s.date !== today) {
      setS({ date: today, guesses: [], status: "playing", winStreak: s.winStreak });
      setCurrent("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [today]);

  const submit = useCallback(() => {
    if (s.status !== "playing") return;
    if (current.length !== 5) { setShakeRow(true); setTimeout(() => setShakeRow(false), 400); return; }
    const guess = current.toLowerCase();
    const guesses = [...s.guesses, guess];
    const won = guess === answer;
    const lost = !won && guesses.length >= 6;
    setS({
      date: today,
      guesses,
      status: won ? "won" : lost ? "lost" : "playing",
      winStreak: won ? s.winStreak + 1 : lost ? 0 : s.winStreak,
    });
    setCurrent("");
  }, [current, s, answer, today, setS]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (s.status !== "playing") return;
      if (e.key === "Enter") { submit(); return; }
      if (e.key === "Backspace") { setCurrent((c) => c.slice(0, -1)); return; }
      if (/^[a-zA-Z]$/.test(e.key) && current.length < 5) setCurrent((c) => (c + e.key).toLowerCase());
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [current, s.status, submit]);

  const keyStatus = useMemo(() => {
    const map: Record<string, Letter> = {};
    const priority: Record<Letter, number> = { absent: 0, present: 1, correct: 2 };
    s.guesses.forEach((g) => {
      scoreGuess(g, answer).forEach((status, i) => {
        const letter = g[i]!;
        if (!map[letter] || priority[status] > priority[map[letter]]) map[letter] = status;
      });
    });
    return map;
  }, [s.guesses, answer]);

  const rows = Array.from({ length: 6 }, (_, i) => {
    if (i < s.guesses.length) return { letters: s.guesses[i]!.split(""), scores: scoreGuess(s.guesses[i]!, answer) };
    if (i === s.guesses.length && s.status === "playing") return { letters: current.split(""), scores: null };
    return { letters: [], scores: null };
  });

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex items-center justify-between w-full max-w-xs text-sm">
        <span className="text-muted-foreground">Guess {Math.min(s.guesses.length + 1, 6)}/6</span>
        <span className="text-muted-foreground">🔥 Win streak: <b className="text-foreground">{s.winStreak}</b></span>
      </div>

      <div className={`grid grid-rows-6 gap-1.5 ${shakeRow ? "animate-pulse" : ""}`}>
        {rows.map((row, ri) => (
          <div key={ri} className="grid grid-cols-5 gap-1.5">
            {Array.from({ length: 5 }, (_, ci) => {
              const letter = row.letters[ci];
              const score = row.scores?.[ci];
              return (
                <div
                  key={ci}
                  className={`w-11 h-11 sm:w-12 sm:h-12 grid place-items-center rounded-md border-2 text-lg font-bold uppercase transition-colors ${
                    score ? TILE_STYLE[score] : letter ? "border-foreground/50 text-foreground" : "border-border text-foreground"
                  }`}
                >{letter ?? ""}</div>
              );
            })}
          </div>
        ))}
      </div>

      {s.status !== "playing" && (
        <div className="text-center rounded-xl border border-border bg-card p-4 max-w-xs">
          <div className="text-lg font-semibold text-foreground">{s.status === "won" ? "You got it! 🎉" : "Not today"}</div>
          <div className="text-sm text-muted-foreground mt-1">
            {s.status === "lost" && <>The word was <b className="uppercase">{answer}</b>. </>}
            A new word arrives tomorrow.
          </div>
        </div>
      )}

      <div className="w-full max-w-md space-y-1.5">
        {KEY_ROWS.map((row, ri) => (
          <div key={ri} className="flex justify-center gap-1">
            {ri === 2 && (
              <button onClick={submit} className="px-2 h-10 rounded-md bg-secondary text-secondary-foreground text-xs font-semibold">ENTER</button>
            )}
            {row.split("").map((k) => (
              <button
                key={k}
                onClick={() => s.status === "playing" && current.length < 5 && setCurrent((c) => c + k)}
                className={`h-10 w-7 sm:w-9 rounded-md text-sm font-semibold uppercase transition-colors ${
                  keyStatus[k] ? TILE_STYLE[keyStatus[k]] : "bg-secondary text-secondary-foreground"
                }`}
              >{k}</button>
            ))}
            {ri === 2 && (
              <button onClick={() => setCurrent((c) => c.slice(0, -1))} className="px-2 h-10 rounded-md bg-secondary text-secondary-foreground text-xs font-semibold">⌫</button>
            )}
          </div>
        ))}
      </div>

      <Hint>Guess the 5-letter word in 6 tries. Green = right spot, yellow = wrong spot, gray = not in the word. A new word every day, same for everyone.</Hint>
    </div>
  );
}
