// The dice games: Snakes & Ladders and Quick Ludo.

import { finish, next, type Rules, type State } from './shared';

// ---- Snakes & Ladders ----

const JUMPS: Record<number, number> = {
  4: 25, 13: 46, 33: 49, 42: 63, 50: 69, 62: 81, 74: 92, // ladders
  27: 5, 40: 3, 43: 18, 54: 31, 66: 45, 76: 58, 89: 53, 99: 41, // snakes
};

export const snakes: Rules = {
  start: (g) => {
    g.pos = Array(g.n).fill(0);
    g.dice = 0;
    g.rolls = 0; // counts every throw, so that two alike can be told apart
    g.jumps = JUMPS;
  },
  act: (g, p, _data, rnd) => {
    g.dice = 1 + rnd(6);
    g.rolls = (g.rolls ?? 0) + 1;
    g.msg = '';
    const to = g.pos[p] + g.dice;
    if (to <= 100) {
      g.pos[p] = to;
      const jump = JUMPS[to];
      if (jump !== undefined) {
        g.pos[p] = jump;
        g.msg = jump < to ? 'snake' : 'ladder';
      }
    } else g.msg = 'over';
    if (g.pos[p] === 100) finish(g, [p]);
    else if (g.dice !== 6) next(g);
  },
  moves: () => [{}],
};

// ---- Quick Ludo (two tokens each) ----
//
// A token's progress is -1 in the yard, 0..50 on the shared 52-square track
// (counted from its own start), 51..55 in its home column and 56 when home.

export const LUDO_HOME = 56;
export const LUDO_SAFE = [0, 8, 13, 21, 26, 34, 39, 47];
// The square of the shared track that p's token stands on.
export const square = (g: State, p: number, prog: number) => (g.seats[p] * 13 + prog) % 52;

function ludoMove(g: State, p: number, t: number) {
  let again = g.dice === 6;
  g.tok[p][t] = g.tok[p][t] === -1 ? 0 : g.tok[p][t] + g.dice;
  const prog = g.tok[p][t];
  g.phase = 'roll';
  g.movable = [];
  if (prog === LUDO_HOME) {
    again = true;
    g.msg = 'home';
    if (g.tok[p].every((v: number) => v === LUDO_HOME)) return finish(g, [p]);
  } else if (prog <= 50 && !LUDO_SAFE.includes(square(g, p, prog))) {
    g.tok.forEach((tokens: number[], q: number) => {
      tokens.forEach((v, i) => {
        if (q !== p && v >= 0 && v <= 50 && square(g, q, v) === square(g, p, prog)) {
          g.tok[q][i] = -1;
          again = true;
          g.msg = 'capture';
        }
      });
    });
  }
  if (!again) next(g);
}

export const ludo: Rules = {
  start: (g) => {
    g.tok = Array.from({ length: g.n }, () => [-1, -1]);
    g.seats = g.n === 2 ? [0, 2] : [0, 1, 2, 3].slice(0, g.n); // the board corner of each; two sit opposite
    g.dice = 0;
    g.rolls = 0;
    g.phase = 'roll';
    g.movable = [];
  },
  act: (g, p, data, rnd) => {
    if (g.phase === 'roll') {
      if (data.roll !== true) return 'Roll the dice first';
      g.dice = 1 + rnd(6);
      g.rolls = (g.rolls ?? 0) + 1;
      g.msg = '';
      g.movable = [];
      g.tok[p].forEach((prog: number, t: number) => {
        if ((prog === -1 && g.dice === 6) || (prog >= 0 && prog + g.dice <= LUDO_HOME)) g.movable.push(t);
      });
      if (g.movable.length === 0) {
        g.msg = 'nomove';
        next(g);
      } else if (g.movable.length === 1) ludoMove(g, p, g.movable[0]);
      else g.phase = 'move';
      return;
    }
    if (data.tok === undefined || data.tok === null) return 'Pick a token to move';
    if (!g.movable.includes(data.tok)) return 'That move is not allowed';
    ludoMove(g, p, data.tok);
  },
  moves: (g) => (g.phase === 'roll' ? [{ roll: true }] : g.movable.map((tok: number) => ({ tok }))),
};
