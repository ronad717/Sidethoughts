import { useCallback, useMemo, useRef, useState } from "react";
import { HUD, Hint, Overlay } from "../kit";

const N = 10;

// A large general-interest bank. Keep words short enough to fit in the 10x10 grid.
const WORD_BANK = [
  "TIGER", "PLANET", "BANANA", "CASTLE", "ROCKET", "GARDEN", "PUZZLE", "ORANGE", "ISLAND", "POCKET",
  "TURTLE", "BOTTLE", "MONKEY", "RABBIT", "PANDA", "ZEBRA", "FALCON", "OTTER", "WHALE", "SHARK",
  "EAGLE", "KOALA", "PENGUIN", "DOLPHIN", "KITTEN", "PUPPY", "HAMSTER", "BADGER", "LIZARD", "GECKO",
  "APPLE", "PEACH", "MANGO", "CHERRY", "GRAPES", "LEMON", "MELON", "PAPAYA", "PEPPER", "CARROT",
  "POTATO", "TOMATO", "CHEESE", "COOKIE", "WAFFLE", "PANCAKE", "NOODLE", "POPCORN", "PRETZEL", "MUFFIN",
  "BROWNIE", "PIZZA", "TACO", "SUSHI", "BURGER", "SALAD", "COCOA", "HONEY", "OLIVE", "PICKLE",
  "FOREST", "RIVER", "OCEAN", "DESERT", "VALLEY", "CANYON", "ISLAND", "MEADOW", "JUNGLE", "GLACIER",
  "VOLCANO", "CLOUD", "THUNDER", "BREEZE", "RAINBOW", "SUNRISE", "SUNSET", "SHADOW", "STARDUST", "COMET",
  "METEOR", "GALAXY", "NEBULA", "SATURN", "MARS", "VENUS", "JUPITER", "MOON", "ECLIPSE", "ORBIT",
  "MOUNTAIN", "FLOWER", "TULIP", "DAISY", "VIOLET", "CACTUS", "BAMBOO", "FERN", "MOSS", "ACORN",
  "MAPLE", "WILLOW", "CEDAR", "BIRCH", "PETAL", "POLLEN", "HONEYBEE", "BUTTERFLY", "FIREFLY", "BEETLE",
  "COMPASS", "TICKET", "SUITCASE", "JOURNEY", "VOYAGE", "TUNNEL", "BRIDGE", "HARBOR", "ANCHOR", "SAILOR",
  "PILOT", "CAMERA", "LANTERN", "BACKPACK", "JOURNAL", "PENCIL", "ERASER", "NOTEBOOK", "RULER", "SCISSORS",
  "BUTTON", "ZIPPER", "MIRROR", "WINDOW", "CURTAIN", "PILLOW", "BLANKET", "CANDLE", "KETTLE", "TOASTER",
  "ROBOT", "ENGINE", "WHEEL", "BICYCLE", "SCOOTER", "TRAIN", "AIRPLANE", "SUBWAY", "TRAM", "FERRY",
  "MARBLE", "DOMINO", "CHESS", "CHECKERS", "KITE", "YOYO", "JIGSAW", "DICE", "RIBBON", "BALLOON",
  "GUITAR", "PIANO", "VIOLIN", "DRUMS", "MELODY", "RHYTHM", "PAINT", "SKETCH", "CANVAS", "SCULPT",
  "SCIENCE", "ATOM", "LASER", "MAGNET", "ENERGY", "CIRCUIT", "SIGNAL", "ROCKET", "HELIUM", "CRYSTAL",
  "FOSSIL", "DINOSAUR", "AMBER", "QUARTZ", "SILVER", "COPPER", "BRONZE", "DIAMOND", "RUBY", "OPAL",
  "SILK", "COTTON", "VELVET", "LEATHER", "DENIM", "BUTTON", "POCKET", "SWEATER", "SANDAL", "SNEAKER",
  "LAUGH", "DREAM", "WONDER", "MYSTERY", "SECRET", "GIGGLE", "SPARKLE", "BUBBLE", "WHISPER", "ADVENTURE",
  "FRIEND", "FAMILY", "PICNIC", "WEEKEND", "HOLIDAY", "MARKET", "LIBRARY", "MUSEUM", "THEATER", "STADIUM",
  "PURPLE", "SCARLET", "INDIGO", "YELLOW", "SILVER", "GOLDEN", "CRIMSON", "TURQUOISE", "CORAL", "IVORY",
  "SUMMER", "WINTER", "SPRING", "AUTUMN", "MONDAY", "FRIDAY", "MIDNIGHT", "MORNING", "EVENING", "NOON",
  "CIRCLE", "SQUARE", "TRIANGLE", "SPIRAL", "ARROW", "PATTERN", "PUZZLE", "NUMBER", "LETTER", "SYMBOL",
];

// Remember recently used words so pressing "New grid" gives a genuinely fresh set.
// The bank is large enough that the recent history can roll forward naturally.
let recentlyUsedWords: string[] = [];

function shuffle<T>(items: T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j]!, result[i]!];
  }
  return result;
}

const DIRS = [[1, 0], [0, 1], [1, 1], [-1, 1], [-1, 0], [0, -1], [1, -1], [-1, -1]];

function build() {
  const uniqueBank = [...new Set(WORD_BANK)];
  let available = uniqueBank.filter((word) => !recentlyUsedWords.includes(word));
  if (available.length < 6) {
    recentlyUsedWords = [];
    available = uniqueBank;
  }
  const words = shuffle(available).slice(0, 6);
  recentlyUsedWords = [...recentlyUsedWords, ...words].slice(-60);

  const grid: string[] = Array(N * N).fill("");
  const placed: { word: string; cells: number[] }[] = [];
  words.forEach((word) => {
    for (let tries = 0; tries < 500; tries++) {
      const [dx, dy] = DIRS[Math.floor(Math.random() * DIRS.length)]!;
      const sx = Math.floor(Math.random() * N), sy = Math.floor(Math.random() * N);
      const cells: number[] = [];
      let ok = true;
      for (let i = 0; i < word.length; i++) {
        const x = sx + dx! * i, y = sy + dy! * i;
        if (x < 0 || y < 0 || x >= N || y >= N) { ok = false; break; }
        const idx = y * N + x;
        if (grid[idx] && grid[idx] !== word[i]) { ok = false; break; }
        cells.push(idx);
      }
      if (!ok) continue;
      cells.forEach((idx, i) => { grid[idx] = word[i]!; });
      placed.push({ word, cells });
      break;
    }
  });
  const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  for (let i = 0; i < grid.length; i++) if (!grid[i]) grid[i] = A[Math.floor(Math.random() * 26)]!;
  return { grid, placed };
}

function lineBetween(start: number, end: number) {
  const sx = start % N, sy = Math.floor(start / N);
  const ex = end % N, ey = Math.floor(end / N);
  const dx = Math.sign(ex - sx), dy = Math.sign(ey - sy);
  if (sx !== ex && sy !== ey && Math.abs(ex - sx) !== Math.abs(ey - sy)) return [];
  const length = Math.max(Math.abs(ex - sx), Math.abs(ey - sy));
  return Array.from({ length: length + 1 }, (_, i) => (sy + dy * i) * N + sx + dx * i);
}

export default function WordSearch() {
  const [seed, setSeed] = useState(0);
  const { grid, placed } = useMemo(() => build(), [seed]);
  const [found, setFound] = useState<string[]>([]);
  const [sel, setSel] = useState<number[]>([]);
  const dragging = useRef(false);
  const startRef = useRef<number | null>(null);
  const pathRef = useRef<number[]>([]);

  const foundCells = useMemo(
    () => new Set(placed.filter((p) => found.includes(p.word)).flatMap((p) => p.cells)),
    [placed, found],
  );
  const done = found.length === placed.length && placed.length > 0;

  const finish = useCallback((cells: number[]) => {
    const hit = placed.find((p) =>
      p.cells.length === cells.length &&
      (p.cells.every((c, i) => c === cells[i]) || p.cells.every((c, i) => c === cells[cells.length - 1 - i])),
    );
    if (hit && !found.includes(hit.word)) setFound((f) => [...f, hit.word]);
    startRef.current = null;
    pathRef.current = [];
    setSel([]);
  }, [placed, found]);

  const cellFromEvent = (event: React.PointerEvent) => {
    const target = event.target as HTMLElement;
    const cell = target.closest<HTMLButtonElement>("[data-cell-index]");
    return cell ? Number(cell.dataset.cellIndex) : null;
  };

  const begin = (event: React.PointerEvent<HTMLDivElement>) => {
    const index = cellFromEvent(event);
    if (index === null || foundCells.has(index)) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const previousStart = startRef.current;
    if (previousStart !== null && previousStart !== index && pathRef.current.length === 1) {
      const line = lineBetween(previousStart, index);
      if (line.length > 1) {
        startRef.current = previousStart;
        pathRef.current = line;
        setSel(line);
        dragging.current = true;
        return;
      }
    }
    startRef.current = index;
    pathRef.current = [index];
    setSel([index]);
    dragging.current = true;
  };

  const move = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging.current || startRef.current === null) return;
    const target = document.elementFromPoint(event.clientX, event.clientY) as HTMLElement | null;
    const cell = target?.closest<HTMLButtonElement>("[data-cell-index]");
    if (!cell) return;
    const index = Number(cell.dataset.cellIndex);
    const line = lineBetween(startRef.current, index);
    if (line.length) {
      pathRef.current = line;
      setSel(line);
    }
  };

  const end = () => {
    if (!dragging.current) return;
    dragging.current = false;
    const path = pathRef.current;
    if (path.length > 1) finish(path);
    else setSel(path);
  };

  const restart = () => {
    setSeed((s) => s + 1);
    setFound([]);
    setSel([]);
    startRef.current = null;
    pathRef.current = [];
    dragging.current = false;
  };

  return (
    <div>
      <HUD score={`${found.length}/${placed.length}`} label="Found" onRestart={restart} />
      <div className="relative">
        <div
          className="grid touch-none select-none grid-cols-10 overflow-hidden rounded-2xl border border-border bg-card"
          onPointerDown={begin}
          onPointerMove={move}
          onPointerUp={end}
          onPointerCancel={end}
        >
          {grid.map((ch, i) => (
            <button
              key={i}
              type="button"
              data-cell-index={i}
              aria-label={`Row ${Math.floor(i / N) + 1}, column ${(i % N) + 1}, letter ${ch}`}
              className={`grid aspect-square min-w-0 place-items-center text-[11px] font-semibold sm:text-sm ${foundCells.has(i) ? "bg-primary/30 text-foreground" : sel.includes(i) ? "bg-secondary text-foreground" : "text-muted-foreground"}`}
            >
              {ch}
            </button>
          ))}
        </div>
        {done && <Overlay title="All found!" action="New grid" onAction={restart} />}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {placed.map((p) => (
          <span key={p.word} className={`rounded-full px-3 py-1 text-xs ${found.includes(p.word) ? "bg-primary/25 text-foreground line-through" : "bg-secondary text-secondary-foreground"}`}>
            {p.word}
          </span>
        ))}
      </div>
      <Hint>Drag from the first letter to the last, or tap the first letter and then the last. Words can go in any straight direction.</Hint>
    </div>
  );
}
