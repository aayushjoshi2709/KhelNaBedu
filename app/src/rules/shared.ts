// What every game is built on.

export type State = {
  id: string;
  n: number;
  turn: number; // -1 when everyone plays at once
  over: boolean;
  winners: number[];
  msg: string;
  // What each game adds. `secret` is what its players must not see: the server
  // sends them everything else, and the boards never read it.
  [key: string]: any;
};

// A whole number from 0 to n-1.
export type Rnd = (n: number) => number;
export const random: Rnd = (n) => Math.floor(Math.random() * n);

export type Rules = {
  start: (g: State, rnd: Rnd, now: number) => void;
  // Plays p's move, or says why it is not allowed. p has already been checked
  // to be on turn in a game that is still running.
  act: (g: State, p: number, data: any, rnd: Rnd, now: number) => string | void;
  // Moves worth trying for a computer player p, in any order.
  moves: (g: State, p: number, rnd: Rnd) => object[];
  // When the game next does something by itself, 0 if never.
  wakeAt?: (g: State) => number;
  // What it does then.
  tick?: (g: State, rnd: Rnd, now: number) => void;
};

export const BAD = 'That move is not allowed';

// A shuffled 0..n-1.
export function perm(n: number, rnd: Rnd): number[] {
  const out = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = rnd(i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export const next = (g: State) => {
  g.turn = (g.turn + 1) % g.n;
};

export const finish = (g: State, winners: number[] = []) => {
  g.over = true;
  g.winners = winners.slice();
};

// Every player tied for the highest score, and nobody when no one scored: a
// game without a point has no winner.
export function top(scores: number[]): number[] {
  const best = Math.max(0, ...scores);
  return best === 0 ? [] : scores.map((s, i) => (s === best ? i : -1)).filter((i) => i >= 0);
}

export const whole = (v: unknown, min: number, max: number): v is number =>
  Number.isInteger(v) && (v as number) >= min && (v as number) <= max;
