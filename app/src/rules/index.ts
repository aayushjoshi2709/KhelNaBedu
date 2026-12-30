// The rules of every game, written once. The app runs them to play with no
// network; the server runs this same code to check every move at its tables
// (scripts/build-rules.mjs turns it into server/internal/games/rules.gen.js:
// run `npm run rules` after changing anything here).
//
// No imports from outside this folder, and nothing but plain calculation: the
// server runs it in a bare JavaScript interpreter.

import { connect4, dots, memory, reversi, tictactoe } from './board';
import { ranked, type Level } from './bots';
import { ludo, snakes } from './dice';
import { quiz, rps, scramble, tambola, TAKEN_IN_TURNS } from './live';
import { BAD, perm, random, whole, type Rnd, type Rules, type State } from './shared';
import { talk, tod, vibe } from './social';

export { hasLevels, type Level } from './bots';
export { LUDO_SAFE } from './dice';
export { QUIZ, QUIZ_ANSWER_MS, TAKEN_IN_TURNS, TAMBOLA_PRIZES, WORD_ANSWER_MS, WORDS } from './live';
export type { Rnd, State } from './shared';

export type GameDef = {
  id: string;
  name: string;
  desc: string;
  min: number;
  max: number;
  social?: boolean; // about getting to know each other: only ever between people, online
  onePhone?: number; // how many fit round one phone, where that is fewer than at a table
};

// In the order the app lists them.
export const CATALOG: GameDef[] = [
  { id: 'vibe', name: 'Vibe Check', desc: 'Pick one of two, secretly. See how often you match.', min: 2, max: 2, social: true },
  { id: 'talk', name: 'Deep Talk', desc: 'Question cards that go from light to personal. Take turns.', min: 2, max: 4, social: true },
  { id: 'tod', name: 'Truth or Dare', desc: 'Take turns. Dares you can do on a call.', min: 2, max: 8, social: true },
  { id: 'ludo', name: 'Quick Ludo', desc: 'Race two tokens home. Roll a 6 to get out.', min: 2, max: 4 },
  { id: 'snakes', name: 'Snakes & Ladders', desc: 'Climb ladders, dodge snakes, reach 100.', min: 2, max: 4 },
  { id: 'tambola', name: 'Tambola', desc: 'Numbers are called live. Claim lines and the full house.', min: 2, max: 8, onePhone: 4 },
  { id: 'quiz', name: 'Quiz Rush', desc: 'Fast questions. Quicker answers score more.', min: 2, max: 8 },
  { id: 'scramble', name: 'Word Scramble', desc: 'First to unscramble the word takes the point.', min: 2, max: 8 },
  { id: 'tictactoe', name: 'Tic-Tac-Toe', desc: 'Three in a row wins.', min: 2, max: 2 },
  { id: 'connect4', name: 'Connect Four', desc: 'Drop discs and line up four.', min: 2, max: 2 },
  { id: 'reversi', name: 'Reversi', desc: "Trap and flip your opponent's discs.", min: 2, max: 2 },
  { id: 'dots', name: 'Dots & Boxes', desc: 'Draw lines, close boxes, go again.', min: 2, max: 4 },
  { id: 'memory', name: 'Memory Match', desc: 'Flip two cards and find the pairs.', min: 2, max: 4 },
  { id: 'rps', name: 'Rock Paper Scissors', desc: 'First to three wins.', min: 2, max: 2 },
];

export const SOCIAL = CATALOG.filter((g) => g.social).map((g) => g.id);
export const OFFLINE_GAMES = CATALOG.filter((g) => !g.social);

const RULES: Record<string, Rules> = { vibe, talk, tod, ludo, snakes, tambola, quiz, scramble, tictactoe, connect4, reversi, dots, memory, rps };

const copy = (g: State): State => JSON.parse(JSON.stringify(g));

// turns: the players share one phone, so a quiz question or a word goes to one
// of them at a time.
export function newGame(id: string, n: number, turns = false, rnd: Rnd = random, now = Date.now()): State {
  const info = CATALOG.find((x) => x.id === id);
  if (!info || !whole(n, info.min, info.max)) throw new Error(`no game of ${id} for ${n}`);
  const g: State = { id, n, turn: 0, over: false, winners: [], msg: '' };
  if (turns && TAKEN_IN_TURNS.includes(id)) g.turns = true;
  RULES[id].start(g, rnd, now);
  return g;
}

// apply plays p's move on g, or says why it is not allowed and leaves g as it
// was.
export function apply(g: State, p: number, data: unknown, rnd: Rnd = random, now = Date.now()): string | undefined {
  if (g.over) return 'The game is over';
  if (!whole(p, 0, g.n - 1)) return BAD;
  if (g.turn >= 0 && p !== g.turn) return 'Not your turn';
  const d = data && typeof data === 'object' && !Array.isArray(data) ? data : {};
  return RULES[g.id].act(g, p, d, rnd, now) || undefined;
}

// The game after p's move, or why it was refused.
export function play(g: State, p: number, data: unknown, rnd: Rnd = random, now = Date.now()): { state: State; error?: undefined } | { state?: undefined; error: string } {
  const after = copy(g);
  const error = apply(after, p, data, rnd, now);
  return error ? { error } : { state: after };
}

// The same, as the game or nothing.
export const move = (g: State, p: number, data: unknown, rnd: Rnd = random, now = Date.now()): State | null =>
  play(g, p, data, rnd, now).state ?? null;

// When the game next does something by itself, 0 if never.
export const wakeAt = (g: State): number => (g.over ? 0 : RULES[g.id].wakeAt?.(g) ?? 0);

// The game after its timer has run out, or null if nothing was due.
export function tick(g: State, rnd: Rnd = random, now = Date.now()): State | null {
  const at = wakeAt(g);
  if (!at || now < at) return null;
  const after = copy(g);
  RULES[g.id].tick!(after, rnd, now);
  return after;
}

// Moves for a computer player to try, best first: the first one allowed is
// played. How good "best" is depends on the level (bots.ts).
export function botMoves(g: State, p: number, rnd: Rnd = random, level: Level = 'medium'): object[] {
  const moves = RULES[g.id].moves(g, p, rnd);
  // shuffled first, so that moves as good as each other take turns
  return ranked(g, p, perm(moves.length, rnd).map((i) => moves[i]), rnd, level);
}

// The computer players in these seats have a go. In a turn game that is one
// move; where everyone plays at once, each may make one. Null if none moved.
export function computerTurn(g: State, seats: number[], rnd: Rnd = random, now = Date.now(), level: Level = 'medium'): State | null {
  let at = g;
  for (const p of seats) {
    if (g.turn >= 0 && p !== g.turn) continue;
    for (const m of botMoves(at, p, rnd, level)) {
      const after = move(at, p, m, rnd, now);
      if (after) {
        at = after;
        break;
      }
    }
  }
  return at === g ? null : at;
}

// How long the computer takes: as at the server's tables.
export const thinkMs = (g: State, rnd: Rnd = random) => (g.turn >= 0 ? 700 + rnd(900) : 1200 + rnd(800));

// Where a game keeps the times it is waiting for: in secret, and the two the
// screens count down to.
const TIMES = ['End', 'ShowEnd', 'HideAt', 'Next'];
const SHOWN_TIMES = ['ends', 'nextAt'];

// The same game with every time it is waiting for moved on by ms, for a clock
// that was stopped (offline, while a sheet is over the board).
export function later(g: State, ms: number): State {
  const after = copy(g);
  for (const k of TIMES) if (after.secret?.[k]) after.secret[k] += ms;
  for (const k of SHOWN_TIMES) if (after[k]) after[k] += ms;
  return after;
}

// A table saved before the rules moved here holds its times as text, and an
// empty list as nothing. Only matters for games running through that deploy.
export function revive(g: State): State {
  const s = g.secret;
  if (!s) return g;
  for (const k of TIMES) {
    if (typeof s[k] === 'string') s[k] = s[k].startsWith('0001') ? 0 : Date.parse(s[k].replace(/(\.\d{3})\d+/, '$1')) || 0;
  }
  if (s.Open === null) s.Open = [];
  return g;
}
