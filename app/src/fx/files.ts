// Only iOS plays the sounds from these files (files.ios.ts). Android has them
// inside a player of its own (modules/game-sounds) and the web makes them as it
// goes, so neither carries a second copy.
import type { SoundName } from './recipes';

export const FILES: Partial<Record<SoundName, number>> = {};
