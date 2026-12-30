// The computer players, at three levels. For each game they put the moves worth
// trying in order, best first, from what a player at the table can see: never
// the cards still face down, the numbers still in the bag or what another
// player has picked. Quiz Rush and Word Scramble are the exception, being
// simulated: there the level is how soon, and how often rightly, they answer.
//
// The board games look ahead over a number of positions, not for a length of
// time, so a level plays the same on a phone as in the server's interpreter,
// which is many times slower. A hard move must take under 150 ms there:
// server/internal/games checks it, so run that after raising any number here.

import { LUDO_HOME, LUDO_SAFE, square } from './dice';
import { TAMBOLA_PRIZES } from './live';
import type { Rnd, State } from './shared';

export type Level = 'easy' | 'medium' | 'hard';

type Player = (g: State, p: number, moves: any[], rnd: Rnd, level: Level) => object[];

// True `percent` times in a hundred.
const chance = (rnd: Rnd, percent: number) => rnd(100) < percent;

// The moves from the highest score down. Equals stay in the order they came in,
// which is shuffled.
function best<M>(moves: M[], score: (m: M) => number): M[] {
  return moves
    .map((m) => ({ m, s: score(m) }))
    .sort((a, b) => b.s - a.s)
    .map((x) => x.m);
}

// Easy plays anything, and only half the time sees what is right in front of it.
const easy = <M>(moves: M[], rnd: Rnd, obvious: (m: M) => unknown): M[] =>
  chance(rnd, 50) ? best(moves, (m) => (obvious(m) ? 1 : 0)) : moves;

// ---- looking ahead ----

// A score this far from even, or nearly, is a win or a loss that can be forced.
const WIN = 1e6;
let budget = 0; // the positions the search under way may still look at

// Looks one move further each time round until the budget is spent, trying the
// best so far first. `score` is what a move is worth to the player making it,
// looking `depth` moves on; it need only be exact when above `alpha`. A move
// once seen to lose goes behind the others, also when a deeper look that would
// show it again is cut short.
function deepen<M>(moves: M[], positions: number, depths: number, score: (m: M, depth: number, alpha: number) => number): M[] {
  if (moves.length < 2) return moves; // nothing to choose
  let order = moves;
  const lost = new Set<M>();
  budget = positions;
  for (let depth = 1; depth <= depths; depth++) {
    let alpha = -Infinity;
    let top = order[0];
    for (const m of order) {
      const s = score(m, depth, alpha);
      if (budget < 0) break; // cut short: that score says nothing
      if (s < -WIN / 2) lost.add(m);
      if (s > alpha) [alpha, top] = [s, m];
    }
    order = [top, ...order.filter((m) => m !== top)];
    if (budget < 0 || Math.abs(alpha) > WIN / 2) break;
  }
  return [...order.filter((m) => !lost.has(m)), ...order.filter((m) => lost.has(m))];
}

// ---- Tic-Tac-Toe: the squares each side holds, as nine bits ----

const TTT_WON = Array.from({ length: 512 }, (_, held) => [7, 56, 448, 73, 146, 292, 273, 84].some((row) => (held & row) === row));
const tttWorked = new Map<number, number>();

// The most the side to move can make of a position: above 0 it can force a win
// (the higher, the sooner), 0 is a draw. There are under 6000 positions, so each
// is worked out once and kept.
function tttValue(mine: number, theirs: number): number {
  const key = mine | (theirs << 9);
  const known = tttWorked.get(key);
  if (known !== undefined) return known;
  const free = 511 & ~(mine | theirs);
  let spare = -1; // squares left after the next move
  for (let f = free; f; f &= f - 1) spare++;
  let value = free ? -99 : 0;
  // A win now cannot be bettered, so nothing after one is looked at.
  for (let f = free; f && value <= spare; f &= f - 1) {
    const at = f & -f;
    value = Math.max(value, TTT_WON[mine | at] ? spare + 1 : -tttValue(theirs, mine | at));
  }
  tttWorked.set(key, value);
  return value;
}

const tictactoe: Player = (g, p, moves, rnd, level) => {
  const held = (side: number): number => g.board.reduce((bits: number, v: number, i: number) => (v === side ? bits | (1 << i) : bits), 0);
  const mine = held(p + 1);
  const theirs = held(2 - p);
  const open = moves.filter((m) => g.board[m.i] === 0);
  const wins = (side: number, i: number) => TTT_WON[side | (1 << i)];
  if (level === 'easy') return easy(open, rnd, (m) => wins(mine, m.i));
  if (level === 'medium') {
    // Win, else block, else the middle or a corner more often than an edge.
    return best(open, (m) => (wins(mine, m.i) ? 100 : wins(theirs, m.i) ? 50 : (m.i === 4 ? 2 : m.i % 2 === 0 ? 1 : 0) + rnd(3)));
  }
  return best(open, (m) => (wins(mine, m.i) ? 10 : -tttValue(theirs, mine | (1 << m.i))));
};

// ---- Connect Four ----

// The rows of four each square is in (there are 69). A row keeps a code: five
// for each disc of the first player in it and one for each of the second's, so
// a side is known here by what its disc adds, its step: 5 or 1.
const C4_ROWS_AT: number[][] = Array.from({ length: 42 }, () => []);
let C4_ROW_COUNT = 0;
for (let r = 0; r < 6; r++) {
  for (let c = 0; c < 7; c++) {
    for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
      if (r + 3 * dr > 5 || c + 3 * dc < 0 || c + 3 * dc > 6) continue;
      for (let k = 0; k < 4; k++) C4_ROWS_AT[(r + k * dr) * 7 + c + k * dc].push(C4_ROW_COUNT);
      C4_ROW_COUNT++;
    }
  }
}
// What a row is worth to the first player, by its code: only a row the other
// side has nothing in can still be filled.
const C4_WORTH = Array.from({ length: 25 }, (_, code) => {
  const [first, second] = [Math.floor(code / 5), code % 5];
  const worth = [0, 1, 8, 40, 0];
  return second === 0 ? worth[first] : first === 0 ? -worth[second] : 0;
});
const C4_MIDDLE_OUT = [3, 2, 4, 1, 5, 0, 6];
const C4_BUDGET = 3000;

// The board being looked ahead on: the codes, the discs in each column and the
// sum of what the rows are worth.
let c4Codes: number[] = [];
let c4Height: number[] = [];
let c4Score = 0;

const landing = (c: number) => (5 - c4Height[c]) * 7 + c;

// Whether the side would make four by playing column c.
function makesFour(step: number, c: number): boolean {
  const rows = C4_ROWS_AT[landing(c)];
  for (let i = 0; i < rows.length; i++) if (c4Codes[rows[i]] === 3 * step) return true;
  return false;
}

// Drops a disc into column c (way 1), or takes it back out (way -1).
function disc(step: number, c: number, way: 1 | -1) {
  if (way < 0) c4Height[c]--;
  const rows = C4_ROWS_AT[landing(c)];
  for (let i = 0; i < rows.length; i++) {
    const code = c4Codes[rows[i]];
    c4Codes[rows[i]] = code + step * way;
    c4Score += C4_WORTH[code + step * way] - C4_WORTH[code];
  }
  if (way > 0) c4Height[c]++;
}

// The position's worth to the side to move, looking `depth` moves on.
function c4Look(step: number, depth: number, alpha: number, beta: number): number {
  if (--budget < 0) return 0;
  const other = 6 - step;
  const height = c4Height;
  const codes = c4Codes;
  let block = -1;
  let threats = 0;
  let room = false;
  for (let c = 0; c < 7; c++) {
    if (height[c] === 6) continue;
    room = true;
    // the rows through the square a disc would land on: three of either side there
    const rows = C4_ROWS_AT[(5 - height[c]) * 7 + c];
    let theirs = false;
    for (let i = 0; i < rows.length; i++) {
      const code = codes[rows[i]];
      if (code === 3 * step) return WIN + depth; // the sooner, the better
      if (code === 3 * other) theirs = true;
    }
    if (theirs) {
      block = c;
      threats++;
    }
  }
  if (!room) return 0;
  if (threats > 1) return 1 - WIN - depth;
  if (depth <= 0) return step === 5 ? c4Score : -c4Score;
  const columns = threats ? [block] : C4_MIDDLE_OUT;
  let top = -Infinity;
  for (let i = 0; i < columns.length; i++) {
    const c = columns[i];
    if (height[c] === 6) continue;
    disc(step, c, 1);
    // A forced reply costs nothing to follow, so it does not count as a move on.
    const value = -c4Look(other, depth - 1 + threats, -beta, -alpha);
    disc(step, c, -1);
    if (value > top) top = value;
    if (value > alpha) alpha = value;
    if (alpha >= beta) break;
  }
  return top;
}

const connect4: Player = (g, p, moves, rnd, level) => {
  const [mine, theirs] = p === 0 ? [5, 1] : [1, 5];
  c4Codes = Array(C4_ROW_COUNT).fill(0);
  c4Height = Array(7).fill(0);
  c4Score = 0;
  for (let i = 41; i >= 0; i--) if (g.board[i]) disc(g.board[i] === 1 ? 5 : 1, i % 7, 1); // bottom row first
  const open = moves.filter((m) => c4Height[m.c] < 6);
  if (level === 'easy') return easy(open, rnd, (m) => makesFour(mine, m.c));
  if (level === 'medium') {
    return best(open, (m) => {
      if (makesFour(mine, m.c)) return 1000;
      if (makesFour(theirs, m.c)) return 500;
      // not a disc that the other side can win on top of
      disc(mine, m.c, 1);
      const handsOver = c4Height[m.c] < 6 && makesFour(theirs, m.c);
      disc(mine, m.c, -1);
      return (handsOver ? -100 : 0) - Math.abs(m.c - 3) + rnd(4);
    });
  }
  const empty = g.board.filter((v: number) => !v).length;
  // A column the other side would win in is tried first: where every move loses
  // to best play, the first one tried is played, and they may not see that far.
  return deepen(best(open, (m) => (makesFour(theirs, m.c) ? 10 : -Math.abs(m.c - 3))), C4_BUDGET, empty, (m, depth, alpha) => {
    if (makesFour(mine, m.c)) return 2 * WIN;
    disc(mine, m.c, 1);
    const value = -c4Look(theirs, depth - 1, -Infinity, -alpha);
    disc(mine, m.c, -1);
    return value;
  });
};

// ---- Reversi ----

// The lines out of each square that are long enough to trap something.
const RV_RAYS: number[][][] = Array.from({ length: 64 }, (_, i) => {
  const rays: number[][] = [];
  for (const [dr, dc] of [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]]) {
    const ray: number[] = [];
    for (let r = Math.floor(i / 8) + dr, c = (i % 8) + dc; r >= 0 && r < 8 && c >= 0 && c < 8; r += dr, c += dc) ray.push(r * 8 + c);
    if (ray.length > 1) rays.push(ray);
  }
  return rays;
});
// What holding a square is worth, one quarter of the board mirrored: a corner is
// never lost, and the squares beside one give it away.
const RV_QUARTER = [[100, -20, 10, 5], [-20, -50, -2, -2], [10, -2, -1, -1], [5, -2, -1, -1]];
const RV_WORTH = Array.from({ length: 64 }, (_, i) => RV_QUARTER[Math.min(i >> 3, 7 - (i >> 3))][Math.min(i & 7, 7 - (i & 7))]);
const RV_WANTED = RV_WORTH.map((_, i) => i).sort((a, b) => RV_WORTH[b] - RV_WORTH[a]);
// Each corner, the two squares along the edges from it, and the one on the diagonal.
const RV_CORNERS = [[0, 1, 8, 9], [7, 6, 15, 14], [56, 57, 48, 49], [63, 62, 55, 54]];
const RV_MOVE_WORTH = 8; // one more move to choose from
const RV_BUDGET = 500;

// The board being looked ahead on, what each square is worth on it, and the sum
// of that for the first player.
let rvBoard: number[] = [];
let rvWorth: number[] = [];
let rvScore = 0;

// The discs that turn over if `me` plays at the empty square i.
function trapped(board: number[], i: number, me: number): number[] {
  const out: number[] = [];
  const rays = RV_RAYS[i];
  for (let d = 0; d < rays.length; d++) {
    const ray = rays[d];
    let k = 0;
    while (k < ray.length && board[ray[k]] === 3 - me) k++;
    if (k && k < ray.length && board[ray[k]] === me) for (let j = 0; j < k; j++) out.push(ray[j]);
  }
  return out;
}

// The squares `me` may play on, the most wanted first. As `trapped`, but it
// stops at the first line that traps something: this is where the time goes.
function movesOn(board: number[], me: number): number[] {
  const other = 3 - me;
  const out: number[] = [];
  for (let w = 0; w < 64; w++) {
    const i = RV_WANTED[w];
    if (board[i] !== 0) continue;
    const rays = RV_RAYS[i];
    for (let d = 0; d < rays.length; d++) {
      const ray = rays[d];
      if (board[ray[0]] !== other) continue;
      let k = 1;
      while (k < ray.length && board[ray[k]] === other) k++;
      if (k < ray.length && board[ray[k]] === me) {
        out.push(i);
        break;
      }
    }
  }
  return out;
}

// Plays at i, or takes it back (way -1).
function place(me: number, i: number, turned: number[], way: 1 | -1) {
  const sign = (me === 1 ? 1 : -1) * way;
  rvBoard[i] = way > 0 ? me : 0;
  rvScore += sign * rvWorth[i];
  for (let k = 0; k < turned.length; k++) {
    rvBoard[turned[k]] = way > 0 ? me : 3 - me;
    rvScore += 2 * sign * rvWorth[turned[k]];
  }
}

function rvLook(me: number, depth: number, alpha: number, beta: number, passed: boolean): number {
  if (--budget < 0) return 0;
  const moves = movesOn(rvBoard, me);
  if (!moves.length) {
    if (!passed) return -rvLook(3 - me, depth, -beta, -alpha, true);
    let lead = 0; // neither can move: the discs are counted
    for (let i = 0; i < 64; i++) if (rvBoard[i]) lead += rvBoard[i] === me ? 1 : -1;
    return lead && (lead > 0 ? WIN : -WIN) + lead;
  }
  if (depth <= 0) return (me === 1 ? rvScore : -rvScore) + RV_MOVE_WORTH * (moves.length - movesOn(rvBoard, 3 - me).length);
  let top = -Infinity;
  for (let i = 0; i < moves.length; i++) {
    const turned = trapped(rvBoard, moves[i], me);
    place(me, moves[i], turned, 1);
    const value = -rvLook(3 - me, depth - 1, -beta, -alpha, false);
    place(me, moves[i], turned, -1);
    if (value > top) top = value;
    if (value > alpha) alpha = value;
    if (alpha >= beta) break;
  }
  return top;
}

const reversi: Player = (g, p, moves, rnd, level) => {
  const me = p + 1;
  const corner = (i: number) => RV_CORNERS.some((c) => c[0] === i);
  if (level === 'easy') return easy(moves, rnd, (m) => corner(m.i));
  if (level === 'medium') {
    // A corner first, then whatever turns over the most, but not the square that
    // opens a corner to the other side.
    const opens = (i: number) => RV_CORNERS.some((c) => c[3] === i && !g.board[c[0]]);
    return best(moves, (m) => (corner(m.i) ? 100 : 0) - (opens(m.i) ? 20 : 0) + trapped(g.board, m.i, me).length);
  }
  rvBoard = g.board.slice();
  rvWorth = RV_WORTH.slice();
  // Beside a corner already taken, a square gives nothing away.
  for (const [at, ...beside] of RV_CORNERS) if (rvBoard[at]) for (const i of beside) rvWorth[i] = 5;
  rvScore = rvBoard.reduce((sum, v, i) => sum + (v === 1 ? rvWorth[i] : v === 2 ? -rvWorth[i] : 0), 0);
  const empty = rvBoard.filter((v) => !v).length;
  // A board nearly full is quick to look ahead on, and the end is what counts.
  const positions = empty <= 10 ? 4 * RV_BUDGET : RV_BUDGET;
  return deepen(best(moves, (m) => rvWorth[m.i]), positions, empty, (m, depth, alpha) => {
    const turned = trapped(rvBoard, m.i, me);
    place(me, m.i, turned, 1);
    const value = -rvLook(3 - me, depth - 1, -Infinity, -alpha, false);
    place(me, m.i, turned, -1);
    return value;
  });
};

// ---- Dots & Boxes: the 40 lines, those across first, then those down ----

const BOX_LINES = Array.from({ length: 16 }, (_, b) => {
  const left = 20 + Math.floor(b / 4) * 5 + (b % 4);
  return [b, b + 4, left, left + 1];
});
const LINE_BOXES = Array.from({ length: 40 }, (_, line) => BOX_LINES.map((_, b) => b).filter((b) => BOX_LINES[b].includes(line)));
const DOTS_SOLVE = 14; // this few lines left are played out to the very end

const lineOf = (m: { k: string; i: number }) => (m.k === 'h' ? m.i : 20 + m.i);

// The boxes the other side can take, one after another, once `line` is drawn.
function givenAway(drawn: boolean[], sides: number[], line: number): number {
  const d = drawn.slice();
  const s = sides.slice();
  const ready: number[] = [];
  let taken = 0;
  const draw = (l: number) => {
    d[l] = true;
    for (const b of LINE_BOXES[l]) if (++s[b] === 3) ready.push(b);
  };
  draw(line);
  while (ready.length) {
    const box = ready.pop()!;
    if (s[box] !== 3) continue; // closed already, by the line it shared with its neighbour
    const last = BOX_LINES[box].find((l) => !d[l])!;
    taken += LINE_BOXES[last].filter((b) => s[b] === 3).length;
    draw(last);
  }
  return taken;
}

// With two playing and few lines left, every way the game can end is worked out:
// for each set of those lines drawn from here, the boxes the one to move can
// still win, less the other's. It knows when to leave two boxes to stay ahead.
function dotsSolve<M>(open: M[], lines: number[]): M[] {
  const n = lines.length;
  // for each line left, what each box beside it still needs, as bits
  const needs = lines.map((line) =>
    LINE_BOXES[line].map((b) => BOX_LINES[b].reduce((bits, l) => (lines.includes(l) ? bits | (1 << lines.indexOf(l)) : bits), 0)),
  );
  const one = needs.map((x) => x[0]);
  const two = needs.map((x) => x[1] ?? 1 << n); // a bit never drawn, for a line beside one box
  const value: number[] = Array(1 << n).fill(0);
  const now: number[] = Array(n).fill(0); // what each line is worth as things stand
  for (let drawn = (1 << n) - 2; drawn >= 0; drawn--) {
    let top = -99;
    for (let j = 0; j < n; j++) {
      const bit = 1 << j;
      if (drawn & bit) continue;
      const after = drawn | bit;
      const boxes = ((after & one[j]) === one[j] ? 1 : 0) + ((after & two[j]) === two[j] ? 1 : 0);
      // a box closed is another line to draw; if not, it is the other side's go
      const v = boxes ? boxes + value[after] : 0 - value[after];
      if (v > top) top = v;
      if (!drawn) now[j] = v;
    }
    value[drawn] = top;
  }
  return best(open, (m) => now[open.indexOf(m)]);
}

const dots: Player = (g, _p, moves, rnd, level) => {
  const drawn: boolean[] = [...g.h, ...g.v].map((by) => by !== 0);
  const sides = BOX_LINES.map((lines) => lines.filter((l) => drawn[l]).length);
  const open = moves.filter((m) => !drawn[lineOf(m)]);
  const closes = (m: any) => LINE_BOXES[lineOf(m)].filter((b) => sides[b] === 3).length;
  if (level === 'easy') return easy(open, rnd, closes);
  if (level === 'hard' && g.n === 2 && open.length <= DOTS_SOLVE) return dotsSolve(open, open.map(lineOf));
  return best(open, (m) => {
    const boxes = closes(m);
    if (boxes) return 100 + boxes;
    const beside = LINE_BOXES[lineOf(m)];
    if (beside.every((b) => sides[b] < 2)) return 50; // gives no box its third side
    if (level !== 'hard') return 0;
    // Forced to give: the fewest, and two boxes by the line between them, so
    // that they cannot be handed back.
    const between = beside.filter((b) => sides[b] === 2).length === 2;
    return (between ? 1 : 0) - 2 * givenAway(drawn, sides, lineOf(m));
  });
};

// ---- Memory Match ----

// Only what the whole table has been shown (secret.Seen: [square, card], the
// latest last). Hard keeps all of it in mind, medium the last six, and easy
// nothing but a glimpse now and then.
const memory: Player = (g, _p, moves, rnd, level) => {
  const shown: [number, number][] = g.secret.Seen ?? [];
  const known = new Map(level === 'hard' ? shown : level === 'medium' ? shown.slice(-6) : chance(rnd, 50) ? shown.slice(-3) : []);
  const down = moves.filter((m) => g.show[m.i] === -1);
  if (g.secret.Open.length === 1) {
    // its pair if that is in mind, else one not seen, which might be it
    const card = g.show[g.secret.Open[0]];
    return best(down, (m) => (known.get(m.i) === card ? 2 : known.has(m.i) ? 0 : 1));
  }
  // a pair that is in mind, else one not seen
  const paired = (card: number) => down.filter((m) => known.get(m.i) === card).length > 1;
  return best(down, (m) => (!known.has(m.i) ? 1 : paired(known.get(m.i)!) ? 2 : 0));
};

// ---- Quick Ludo ----

const ludo: Player = (g, p, moves, rnd, level) => {
  if (g.phase !== 'move') return moves; // there is only the throw
  const after = (t: number): number => (g.tok[p][t] === -1 ? 0 : g.tok[p][t] + g.dice);
  // the others' tokens on the shared track
  const others: { at: number; prog: number }[] = g.tok.flatMap((tokens: number[], q: number) =>
    q === p ? [] : tokens.filter((v) => v >= 0 && v <= 50).map((v) => ({ at: square(g, q, v), prog: v })),
  );
  // on the track and not on a star or a start
  const exposed = (prog: number) => prog >= 0 && prog <= 50 && !LUDO_SAFE.includes(square(g, p, prog));
  const caught = (prog: number) => (exposed(prog) ? others.filter((o) => o.at === square(g, p, prog)) : []);
  // the tokens behind that could reach it with one throw
  const chasers = (prog: number) =>
    exposed(prog)
      ? others.filter((o) => {
          const gap = (square(g, p, prog) - o.at + 52) % 52;
          return gap >= 1 && gap <= 6 && o.prog + gap <= 50;
        }).length
      : 0;
  if (level === 'easy') return easy(moves, rnd, (m) => after(m.tok) === LUDO_HOME || caught(after(m.tok)).length);
  return best(moves, (m) => {
    const from: number = g.tok[p][m.tok];
    const to = after(m.tok);
    const hits = caught(to);
    let value = to / 10; // else the one further on
    if (to === LUDO_HOME) value += 100;
    if (hits.length) value += 80 + Math.max(...hits.map((o) => o.prog)) / 10;
    if (from === -1) value += 60;
    if (from <= 50 && to > 50) value += 30; // into the home column, out of reach
    if (level === 'hard') {
      // what stands to be lost where it is, against where it would be
      value += (chasers(from) * (from + 10) - chasers(to) * (to + 10)) / 2;
      if (to <= 50 && !exposed(to)) value += 10;
    }
    return value;
  });
};

// ---- Tambola ----

// How often each level looks over its ticket when it has a go: the less often,
// the likelier someone else claims first.
const TAMBOLA_LOOKS = { easy: 15, medium: 45, hard: 100 };

const tambola: Player = (_g, _p, moves, rnd, level) => {
  if (!chance(rnd, TAMBOLA_LOOKS[level])) return [];
  return level === 'hard' ? best(moves, (m) => TAMBOLA_PRIZES[m.claim]) : moves;
};

// ---- Quiz Rush and Word Scramble ----

// Chances in a hundred, each go: of answering now, and (Quiz Rush) rightly.
const QUIZ_ANSWERS = { easy: 20, medium: 40, hard: 75 };
const QUIZ_RIGHT = { easy: 30, medium: 60, hard: 90 };
const WORD_SOLVES = { easy: 6, medium: 14, hard: 35 };

const quiz: Player = (g, _p, moves, rnd, level) => {
  if (!moves.length || !chance(rnd, QUIZ_ANSWERS[level])) return [];
  const right: number = g.secret.Correct;
  return [{ a: chance(rnd, QUIZ_RIGHT[level]) ? right : (right + 1 + rnd(3)) % 4 }];
};

const scramble: Player = (_g, _p, moves, rnd, level) => (chance(rnd, WORD_SOLVES[level]) ? moves : []);

// ----

// The games with levels. Snakes & Ladders and Rock Paper Scissors are luck, and
// the conversation games are never played against the computer.
const PLAYERS: Record<string, Player> = { ludo, tambola, quiz, scramble, tictactoe, connect4, reversi, dots, memory };

export const hasLevels = (id: string): boolean => Object.prototype.hasOwnProperty.call(PLAYERS, id);

// The moves (shuffled) in the order a computer player at this level tries them.
export function ranked(g: State, p: number, moves: object[], rnd: Rnd, level: Level): object[] {
  if (!hasLevels(g.id)) return moves;
  return PLAYERS[g.id](g, p, moves, rnd, level === 'easy' || level === 'hard' ? level : 'medium');
}
