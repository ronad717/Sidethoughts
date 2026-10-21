import { useCallback, useEffect, useState } from "react";
import { HUD, Hint, Overlay, useBest } from "../kit";

const ICONS = ["🌙", "🔥", "🌊", "🍀", "⭐", "🎧", "🍉", "🦋"];

function deal() {
  const cards = [...ICONS, ...ICONS].map((icon, i) => ({ id: i, icon, flipped: false, matched: false }));
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [cards[i], cards[j]] = [cards[j]!, cards[i]!];
  }
  return cards;
}

export default function Memory() {
  const [best, submitBest] = useBest("memory");
  const [cards, setCards] = useState(deal);
  const [moves, setMoves] = useState(0);
  const [busy, setBusy] = useState(false);
  const done = cards.every((c) => c.matched);

  useEffect(() => {
    if (done && moves > 0) {
      // lower is better, so store as an inverted "score"
      submitBest(Math.max(1, 200 - moves));
    }
  }, [done, moves, submitBest]);

  const restart = useCallback(() => { setCards(deal()); setMoves(0); setBusy(false); }, []);

  const flip = (id: number) => {
    if (busy) return;
    const card = cards.find((c) => c.id === id);
    if (!card || card.flipped || card.matched) return;
    const open = cards.filter((c) => c.flipped && !c.matched);
    const next = cards.map((c) => (c.id === id ? { ...c, flipped: true } : c));
    setCards(next);
    if (open.length === 1) {
      setMoves((m) => m + 1);
      const first = open[0]!;
      if (first.icon === card.icon) {
        setCards(next.map((c) => (c.icon === card.icon ? { ...c, matched: true } : c)));
      } else {
        setBusy(true);
        setTimeout(() => {
          setCards((cur) => cur.map((c) => (c.matched ? c : { ...c, flipped: false })));
          setBusy(false);
        }, 700);
      }
    }
  };

  return (
    <div>
      <HUD score={moves} label="Moves" best={best ? 200 - best : undefined} onRestart={restart} />
      <div className="relative">
        <div className="grid grid-cols-4 gap-2 rounded-2xl border border-border bg-card p-3">
          {cards.map((c) => (
            <button
              key={c.id}
              onClick={() => flip(c.id)}
              className={`grid aspect-square place-items-center rounded-xl border text-2xl transition-all sm:text-3xl ${
                c.flipped || c.matched
                  ? "border-primary/50 bg-secondary"
                  : "border-border bg-muted/40 hover:border-primary/40"
              } ${c.matched ? "opacity-60" : ""}`}
              aria-label={c.flipped || c.matched ? c.icon : "Hidden card"}
            >
              {c.flipped || c.matched ? c.icon : ""}
            </button>
          ))}
        </div>
        {done && <Overlay title="All matched!" sub={`Finished in ${moves} moves`} action="Play again" onAction={restart} />}
      </div>
      <Hint>Tap two cards to find a matching pair. Best score = fewest moves.</Hint>
    </div>
  );
}