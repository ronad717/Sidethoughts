import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Hint } from "../kit";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

type Piece = string; // e.g. "wP", "bK"
type Board = (Piece | null)[];

const GLYPH: Record<string, string> = {
  wK: "♔", wQ: "♕", wR: "♖", wB: "♗", wN: "♘", wP: "♙",
  bK: "♚", bQ: "♛", bR: "♜", bB: "♝", bN: "♞", bP: "♟",
};
const VALUE: Record<string, number> = { P: 100, N: 300, B: 320, R: 500, Q: 900, K: 20000 };

function initial(): Board {
  const back = ["R", "N", "B", "Q", "K", "B", "N", "R"];
  const b: Board = Array(64).fill(null);
  for (let i = 0; i < 8; i++) {
    b[i] = "b" + back[i]!;
    b[8 + i] = "bP";
    b[48 + i] = "wP";
    b[56 + i] = "w" + back[i]!;
  }
  return b;
}

const onBoard = (r: number, c: number) => r >= 0 && r < 8 && c >= 0 && c < 8;

function pseudoMoves(b: Board, from: number): number[] {
  const p = b[from];
  if (!p) return [];
  const side = p[0]!;
  const kind = p[1]!;
  const r = Math.floor(from / 8);
  const c = from % 8;
  const out: number[] = [];
  const push = (rr: number, cc: number) => {
    if (!onBoard(rr, cc)) return false;
    const t = b[rr * 8 + cc];
    if (t && t[0] === side) return false;
    out.push(rr * 8 + cc);
    return !t;
  };
  const ray = (dr: number, dc: number) => {
    let rr = r + dr, cc = c + dc;
    while (push(rr, cc)) { rr += dr; cc += dc; }
  };

  if (kind === "P") {
    const dir = side === "w" ? -1 : 1;
    const start = side === "w" ? 6 : 1;
    if (onBoard(r + dir, c) && !b[(r + dir) * 8 + c]) {
      out.push((r + dir) * 8 + c);
      if (r === start && !b[(r + 2 * dir) * 8 + c]) out.push((r + 2 * dir) * 8 + c);
    }
    for (const dc of [-1, 1]) {
      const rr = r + dir, cc = c + dc;
      if (!onBoard(rr, cc)) continue;
      const t = b[rr * 8 + cc];
      if (t && t[0] !== side) out.push(rr * 8 + cc);
    }
  } else if (kind === "N") {
    for (const [dr, dc] of [[1,2],[2,1],[-1,2],[-2,1],[1,-2],[2,-1],[-1,-2],[-2,-1]]) push(r + dr!, c + dc!);
  } else if (kind === "K") {
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) if (dr || dc) push(r + dr, c + dc);
  } else {
    if (kind === "R" || kind === "Q") { ray(1,0); ray(-1,0); ray(0,1); ray(0,-1); }
    if (kind === "B" || kind === "Q") { ray(1,1); ray(1,-1); ray(-1,1); ray(-1,-1); }
  }
  return out;
}

function apply(b: Board, from: number, to: number): Board {
  const nb = [...b];
  let p = nb[from]!;
  // Castling: the king moving two squares sideways also relocates the matching rook.
  if (p[1] === "K" && Math.floor(from / 8) === Math.floor(to / 8) && Math.abs((to % 8) - (from % 8)) === 2) {
    const row = Math.floor(from / 8);
    if (to % 8 === 6) { nb[row * 8 + 5] = nb[row * 8 + 7]; nb[row * 8 + 7] = null; }
    else if (to % 8 === 2) { nb[row * 8 + 3] = nb[row * 8 + 0]; nb[row * 8 + 0] = null; }
  }
  if (p[1] === "P" && (to < 8 || to >= 56)) p = p[0]! + "Q";
  nb[to] = p;
  nb[from] = null;
  return nb;
}

function squareAttacked(b: Board, sq: number, side: string): boolean {
  for (let i = 0; i < 64; i++) {
    const p = b[i];
    if (p && p[0] !== side && pseudoMoves(b, i).includes(sq)) return true;
  }
  return false;
}

// Castling moves for `side`, inferred from board position (king and rook still on their home
// squares — this board has no move-history tracking, so "never moved" is approximated as
// "currently on the starting square", which is right for the vast majority of casual games).
function castleMoves(b: Board, side: string): number[] {
  const row = side === "w" ? 7 : 0;
  const kingStart = row * 8 + 4;
  if (b[kingStart] !== side + "K") return [];
  if (inCheck(b, side)) return [];
  const out: number[] = [];
  if (b[row * 8 + 7] === side + "R" && !b[row * 8 + 5] && !b[row * 8 + 6]) {
    if (!squareAttacked(b, row * 8 + 5, side) && !squareAttacked(b, row * 8 + 6, side)) out.push(row * 8 + 6);
  }
  if (b[row * 8 + 0] === side + "R" && !b[row * 8 + 1] && !b[row * 8 + 2] && !b[row * 8 + 3]) {
    if (!squareAttacked(b, row * 8 + 3, side) && !squareAttacked(b, row * 8 + 2, side)) out.push(row * 8 + 2);
  }
  return out;
}

function inCheck(b: Board, side: string) {
  const king = b.findIndex((p) => p === side + "K");
  if (king < 0) return true;
  for (let i = 0; i < 64; i++) {
    const p = b[i];
    if (p && p[0] !== side && pseudoMoves(b, i).includes(king)) return true;
  }
  return false;
}

function legalMoves(b: Board, from: number): number[] {
  const p = b[from];
  if (!p) return [];
  const moves = pseudoMoves(b, from).filter((to) => !inCheck(apply(b, from, to), p[0]!));
  if (p[1] === "K") moves.push(...castleMoves(b, p[0]!));
  return moves;
}

function allMoves(b: Board, side: string): [number, number][] {
  const res: [number, number][] = [];
  for (let i = 0; i < 64; i++) {
    if (b[i]?.[0] === side) for (const to of legalMoves(b, i)) res.push([i, to]);
  }
  return res;
}

function evaluate(b: Board) {
  let s = 0;
  for (const p of b) if (p) s += (p[0] === "b" ? 1 : -1) * (VALUE[p[1]!] ?? 0);
  return s;
}

const LEVELS = [
  { id: "beginner", name: "Beginner", depth: 1, blunder: 0.35 },
  { id: "advanced", name: "Advanced", depth: 2, blunder: 0.08 },
  { id: "professional", name: "Professional", depth: 3, blunder: 0 },
] as const;
type LevelId = (typeof LEVELS)[number]["id"];

/** Negamax with alpha-beta. Depth (and a little sloppiness) sets the level. */
function search(b: Board, side: string, depth: number, alpha: number, beta: number): number {
  if (depth === 0) return evaluate(b) * (side === "b" ? 1 : -1);
  const moves = allMoves(b, side);
  if (!moves.length) return inCheck(b, side) ? -99999 - depth : 0;
  let best = -Infinity;
  for (const [f, t] of moves) {
    const score = -search(apply(b, f, t), side === "b" ? "w" : "b", depth - 1, -beta, -alpha);
    if (score > best) best = score;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return best;
}

function aiMove(b: Board, level: LevelId): [number, number] | null {
  const cfg = LEVELS.find((l) => l.id === level) ?? LEVELS[1];
  const moves = allMoves(b, "b");
  if (!moves.length) return null;
  if (cfg.blunder && Math.random() < cfg.blunder) return moves[Math.floor(Math.random() * moves.length)]!;
  let best = -Infinity;
  let pick: [number, number] = moves[0]!;
  for (const [f, t] of moves) {
    const score = -search(apply(b, f, t), "w", cfg.depth - 1, -Infinity, Infinity) + Math.random() * 4;
    if (score > best) { best = score; pick = [f, t]; }
  }
  return pick;
}

function OfflineChess() {
  const [board, setBoard] = useState<Board>(initial);
  const [turn, setTurn] = useState<"w" | "b">("w");
  const [sel, setSel] = useState<number | null>(null);
  const [vsAI, setVsAI] = useState(true);
  const [thinking, setThinking] = useState(false);
  const [level, setLevel] = useState<LevelId>("advanced");

  const targets = useMemo(() => (sel === null ? [] : legalMoves(board, sel)), [board, sel]);

  const status = useMemo(() => {
    const moves = allMoves(board, turn);
    if (moves.length === 0) return inCheck(board, turn) ? (turn === "w" ? "Checkmate — black wins" : "Checkmate — white wins") : "Stalemate — it's a draw";
    if (inCheck(board, turn)) return turn === "w" ? "White is in check" : "Black is in check";
    return turn === "w" ? "White to move" : "Black to move";
  }, [board, turn]);

  const over = status.startsWith("Checkmate") || status.startsWith("Stalemate");

  useEffect(() => {
    if (!vsAI || turn !== "b" || over) return;
    setThinking(true);
    const id = setTimeout(() => {
      const mv = aiMove(board, level);
      if (mv) { setBoard((b) => apply(b, mv[0], mv[1])); setTurn("w"); }
      setThinking(false);
    }, 350);
    return () => clearTimeout(id);
  }, [vsAI, turn, board, over, level]);

  const click = useCallback((i: number) => {
    if (over || thinking || (vsAI && turn === "b")) return;
    if (sel !== null && targets.includes(i)) {
      setBoard((b) => apply(b, sel, i));
      setTurn((t) => (t === "w" ? "b" : "w"));
      setSel(null);
      return;
    }
    setSel(board[i]?.[0] === turn ? i : null);
  }, [over, thinking, vsAI, turn, sel, targets, board]);

  const reset = () => { setBoard(initial()); setTurn("w"); setSel(null); };

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 pb-3">
        <span className="rounded-full bg-secondary px-3 py-1 text-sm text-secondary-foreground">{status}</span>
        <div className="ml-auto flex gap-2">
          <Button size="sm" variant={vsAI ? "default" : "secondary"} onClick={() => { setVsAI(true); reset(); }}>vs computer</Button>
          <Button size="sm" variant={!vsAI ? "default" : "secondary"} onClick={() => { setVsAI(false); reset(); }}>2 players</Button>
          <Button size="sm" variant="secondary" onClick={reset}>Restart</Button>
        </div>
      </div>

      {vsAI && (
        <div className="flex flex-wrap items-center gap-2 pb-3">
          <span className="text-sm text-muted-foreground">Level</span>
          {LEVELS.map((l) => (
            <Button
              key={l.id}
              size="sm"
              variant={level === l.id ? "default" : "secondary"}
              onClick={() => { setLevel(l.id); reset(); }}
            >
              {l.name}
            </Button>
          ))}
        </div>
      )}

      <div className="mx-auto w-full max-w-[520px] overflow-hidden rounded-2xl border border-border">
        <div className="grid grid-cols-8">
          {board.map((p, i) => {
            const dark = (Math.floor(i / 8) + i) % 2 === 1;
            const isSel = sel === i;
            const isTarget = targets.includes(i);
            return (
              <button
                key={i}
                onClick={() => click(i)}
                aria-label={`square ${i}`}
                className={`relative aspect-square grid place-items-center text-[clamp(1.4rem,7vw,2.4rem)] leading-none ${
                  dark ? "bg-secondary" : "bg-card"
                } ${isSel ? "ring-2 ring-inset ring-primary" : ""}`}
              >
                <span className={p?.[0] === "w" ? "text-foreground" : "text-foreground/70"}>{p ? GLYPH[p] : ""}</span>
                {isTarget && <span className="absolute h-2.5 w-2.5 rounded-full bg-primary/70" />}
              </button>
            );
          })}
        </div>
      </div>

      <Hint>Tap a piece, then tap where it should go. Take your time — nothing here is timed.</Hint>
    </div>
  );
}
/* ---------------- online play with invites ---------------- */

const LS_ACCT = "anon-account-number";
const myCode = () => (typeof window === "undefined" ? null : localStorage.getItem(LS_ACCT));

interface Match {
  id: string;
  host_username: string;
  guest_username: string;
  status: string;
  board: unknown;
  turn: string;
  i_am_host: boolean;
}

interface Friend { id: string; username: string }

function OnlineChess() {
  const [matches, setMatches] = useState<Match[]>([]);
  const [friends, setFriends] = useState<Friend[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [sel, setSel] = useState<number | null>(null);
  const code = myCode();

  const load = useCallback(async () => {
    if (!code) return;
    const [{ data: ms }, { data: fs }] = await Promise.all([
      supabase.rpc("list_chess_matches", { _caller_code: code }),
      supabase.rpc("list_my_friends", { _caller_code: code }),
    ]);
    setMatches((ms as Match[] | null) ?? []);
    setFriends(((fs as Friend[] | null) ?? []).map((f) => ({ id: f.id, username: f.username })));
  }, [code]);

  useEffect(() => {
    void load();
    const t = setInterval(() => { void load(); }, 3000);
    return () => clearInterval(t);
  }, [load]);

  const invite = async (to: Friend) => {
    if (!code) return;
    const { error } = await supabase.rpc("send_chess_invite", { _caller_code: code, _to_id: to.id });
    if (error) { toast.error(error.message); return; }
    toast.success(`Chess invite sent to ${to.username}.`);
    void load();
  };

  const respond = async (id: string, accept: boolean) => {
    if (!code) return;
    const { error } = await supabase.rpc("respond_chess_invite", { _caller_code: code, _match_id: id, _accept: accept });
    if (error) { toast.error(error.message); return; }
    void load();
    if (accept) setOpenId(id);
  };

  const match = matches.find((m) => m.id === openId) ?? null;

  if (!code) {
    return <p className="text-base text-muted-foreground">You need an account code to play someone online.</p>;
  }

  if (match && match.status === "active") {
    const raw = Array.isArray(match.board) ? (match.board as (string | null)[]) : [];
    const board: Board = raw.length === 64 ? raw : initial();
    const myColor = match.i_am_host ? "w" : "b";
    const myTurn = match.turn === myColor;
    const opponent = match.i_am_host ? match.guest_username : match.host_username;
    const moves = allMoves(board, match.turn as "w" | "b");
    const targets = sel === null ? [] : legalMoves(board, sel);
    const finished = moves.length === 0;

    const click = async (i: number) => {
      if (!myTurn || finished) return;
      if (sel !== null && targets.includes(i)) {
        const next = apply(board, sel, i);
        setSel(null);
        const over = allMoves(next, myColor === "w" ? "b" : "w").length === 0;
        setMatches((ms) => ms.map((m) => (m.id === match.id ? { ...m, board: next, turn: myColor === "w" ? "b" : "w" } : m)));
        const { error } = await supabase.rpc("play_chess_move", {
          _caller_code: code,
          _match_id: match.id,
          _board: next as never,
          _turn: myColor === "w" ? "b" : "w",
          _status: over ? "done" : "active",
        });
        if (error) { toast.error(error.message); void load(); }
        return;
      }
      setSel(board[i]?.[0] === myColor ? i : null);
    };

    return (
      <div>
        <div className="flex flex-wrap items-center gap-2 pb-3">
          <Button size="sm" variant="ghost" onClick={() => { setOpenId(null); setSel(null); }}>← games</Button>
          <span className="rounded-full bg-secondary px-3 py-1 text-sm text-secondary-foreground">
            vs {opponent} · you are {myColor === "w" ? "white" : "black"}
          </span>
          <span className="text-sm text-muted-foreground">
            {finished ? (inCheck(board, match.turn) ? "Checkmate" : "Stalemate") : myTurn ? "your move" : "waiting for them..."}
          </span>
          <Button
            size="sm"
            variant="secondary"
            className="ml-auto"
            onClick={async () => { await supabase.rpc("end_chess_match", { _caller_code: code, _match_id: match.id }); setOpenId(null); void load(); }}
          >
            Leave
          </Button>
        </div>

        <div className="mx-auto w-full max-w-[520px] overflow-hidden rounded-2xl border border-border">
          <div className="grid grid-cols-8">
            {board.map((p, i) => {
              const dark = (Math.floor(i / 8) + i) % 2 === 1;
              const isTarget = targets.includes(i);
              return (
                <button
                  key={i}
                  onClick={() => void click(i)}
                  aria-label={`square ${i}`}
                  className={`relative aspect-square grid place-items-center text-[clamp(1.4rem,7vw,2.4rem)] leading-none ${
                    dark ? "bg-secondary" : "bg-card"
                  } ${sel === i ? "ring-2 ring-inset ring-primary" : ""}`}
                >
                  <span className={p?.[0] === "w" ? "text-foreground" : "text-foreground/70"}>{p ? GLYPH[p] : ""}</span>
                  {isTarget && <span className="absolute h-2.5 w-2.5 rounded-full bg-primary/70" />}
                </button>
              );
            })}
          </div>
        </div>

        <Hint>Moves sync every few seconds. You can close this and come back — the game waits for you.</Hint>
      </div>
    );
  }

  const incoming = matches.filter((m) => m.status === "pending" && !m.i_am_host);
  const outgoing = matches.filter((m) => m.status === "pending" && m.i_am_host);
  const active = matches.filter((m) => m.status === "active");

  return (
    <div className="space-y-5">
      {incoming.length > 0 && (
        <section>
          <p className="mb-2 text-sm font-medium text-muted-foreground">Invites for you</p>
          <div className="space-y-2">
            {incoming.map((m) => (
              <div key={m.id} className="flex items-center gap-2 rounded-2xl border border-border surface-card p-3">
                <span className="text-base text-foreground">{m.host_username} wants to play</span>
                <Button size="sm" className="ml-auto" onClick={() => void respond(m.id, true)}>Accept</Button>
                <Button size="sm" variant="secondary" onClick={() => void respond(m.id, false)}>Decline</Button>
              </div>
            ))}
          </div>
        </section>
      )}

      {active.length > 0 && (
        <section>
          <p className="mb-2 text-sm font-medium text-muted-foreground">Your games</p>
          <div className="space-y-2">
            {active.map((m) => {
              const mine = (m.i_am_host ? "w" : "b") === m.turn;
              return (
                <button
                  key={m.id}
                  onClick={() => setOpenId(m.id)}
                  className="flex w-full items-center gap-2 rounded-2xl border border-border surface-card hover:surface-card-hover p-3 text-left"
                >
                  <span className="text-base text-foreground">vs {m.i_am_host ? m.guest_username : m.host_username}</span>
                  <span className={`ml-auto text-sm ${mine ? "text-primary" : "text-muted-foreground"}`}>
                    {mine ? "your move" : "their move"}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      <section>
        <p className="mb-2 text-sm font-medium text-muted-foreground">Invite a friend</p>
        {friends.length === 0 ? (
          <p className="text-base text-muted-foreground">
            No friends yet. Friend someone in chat or vent first, or invite them straight from their message menu.
          </p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {friends.map((f) => {
              const pending = outgoing.some((m) => m.guest_username === f.username);
              return (
                <div key={f.id} className="flex items-center gap-2 rounded-2xl border border-border surface-card p-3">
                  <span className="text-base text-foreground">{f.username}</span>
                  <Button size="sm" variant={pending ? "secondary" : "default"} className="ml-auto" disabled={pending} onClick={() => void invite(f)}>
                    {pending ? "invited" : "Invite"}
                  </Button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <Hint>You can also invite anyone in chat or vent from the menu on their message.</Hint>
    </div>
  );
}

export default function Chess() {
  const [online, setOnline] = useState(false);
  const [pending, setPending] = useState(0);

  useEffect(() => {
    const code = myCode();
    if (!code) return;
    let alive = true;
    const check = async () => {
      const { data } = await supabase.rpc("list_chess_matches", { _caller_code: code });
      if (!alive) return;
      const rows = (data as Match[] | null) ?? [];
      const waiting = rows.filter((m) => (m.status === "pending" && !m.i_am_host) || m.status === "active").length;
      setPending(waiting);
      if (waiting > 0) setOnline(true);
    };
    void check();
    const t = setInterval(() => { void check(); }, 8000);
    return () => { alive = false; clearInterval(t); };
  }, []);

  return (
    <div>
      <div className="flex gap-2 pb-3">
        <Button size="sm" variant={online ? "secondary" : "default"} onClick={() => setOnline(false)}>Offline</Button>
        <Button size="sm" variant={online ? "default" : "secondary"} onClick={() => setOnline(true)}>
          Play a friend online{pending > 0 ? ` (${pending})` : ""}
        </Button>
      </div>
      {online ? <OnlineChess /> : <OfflineChess />}
    </div>
  );
}
