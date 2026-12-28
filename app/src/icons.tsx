import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { ComponentProps } from 'react';
import { C } from './theme';

// One icon set for the whole app (Material Community Icons), so icons share
// a weight and style. Emoji are kept only where they are content: chat
// reactions, dice faces, game pieces.
export type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

// The icon font is asked for as the app starts: an icon drawn once the request
// is under way shows when the file arrives, however late. Without this, one
// drawn first and kept waiting past the web loader's 12 s stayed blank.
MaterialCommunityIcons.loadFont().catch(() => {});

export function Icon({ name, size = 22, color = C.text }: { name: IconName; size?: number; color?: string }) {
  return <MaterialCommunityIcons name={name} size={size} color={color} />;
}

// Keyed by the game ids the server lists at /api/games.
export const GAME_ICONS: Record<string, IconName> = {
  vibe: 'creation',
  talk: 'forum',
  tod: 'drama-masks',
  ludo: 'dice-5',
  snakes: 'snake',
  tambola: 'ticket-confirmation',
  quiz: 'head-question',
  scramble: 'alphabetical-variant',
  tictactoe: 'pound',
  connect4: 'circle-multiple',
  reversi: 'circle-half-full',
  dots: 'dots-grid',
  memory: 'cards',
  rps: 'hand-back-right',
};
export const gameIcon = (id: string): IconName => GAME_ICONS[id] ?? 'gamepad-variant';
