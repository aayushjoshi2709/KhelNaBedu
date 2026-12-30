import type { ComponentType } from 'react';
import { Connect4, Memory, Reversi, TicTacToe } from './boards';
import { Dots } from './dots';
import { Ludo, Snakes } from './dice';
import { Quiz, RPS, Scramble, Tambola } from './live';
import { Talk, ToD, Vibe } from './social';
import type { GameProps } from './shared';

export { statusLine } from './shared';
export type { GameProps } from './shared';

// Keyed by the game ids the server lists at /api/games.
export const GAME_VIEWS: Record<string, ComponentType<GameProps>> = {
  vibe: Vibe,
  talk: Talk,
  tod: ToD,
  ludo: Ludo,
  snakes: Snakes,
  tambola: Tambola,
  quiz: Quiz,
  scramble: Scramble,
  tictactoe: TicTacToe,
  connect4: Connect4,
  reversi: Reversi,
  dots: Dots,
  memory: Memory,
  rps: RPS,
};

export { GAME_ICONS, gameIcon } from '../icons';

// Games on a board that takes the side it is given: it is fitted to the screen.
export const BOARD_GAMES = ['snakes', 'ludo', 'tictactoe', 'connect4', 'reversi', 'dots', 'memory'];

// Games about getting to know each other, listed first in the lobby.
export { SOCIAL } from '../rules';
