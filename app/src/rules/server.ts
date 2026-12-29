// What the server calls (server/internal/games/engine.go). Text goes in and
// out, so that nothing of the interpreter's is held between calls.

import { apply, botMoves, CATALOG, newGame, revive, tick, wakeAt } from './index';
import type { State } from './shared';

export * from './index';

const load = (id: string, state: string): State => {
  const g = revive(JSON.parse(state));
  g.id = id;
  return g;
};

export const server = {
  catalog: () => JSON.stringify(CATALOG),
  start: (id: string, n: number, now: number) => JSON.stringify(newGame(id, n, false, undefined, now)),
  // The game after the move, or why it was refused.
  act: (id: string, state: string, p: number, data: string, now: number) => {
    const g = load(id, state);
    let move: unknown = {};
    try {
      move = JSON.parse(data);
    } catch {
      // not a move at all: the game says so
    }
    const error = apply(g, p, move, undefined, now);
    return JSON.stringify(error ? { error } : { state: JSON.stringify(g) });
  },
  // The game after its timer, or '' when nothing was due.
  tick: (id: string, state: string, now: number) => {
    const after = tick(load(id, state), undefined, now);
    return after ? JSON.stringify(after) : '';
  },
  wake: (id: string, state: string) => wakeAt(load(id, state)),
  // Moves worth trying for a computer player, each as the app would send it.
  bot: (id: string, state: string, p: number) => JSON.stringify(botMoves(load(id, state), p).map((m) => JSON.stringify(m))),
};
