import { useEffect, useRef } from 'react';
import { useReducedMotion } from '../ui';
import { cues, lasts } from './cues';
import { quiet, sfx } from './sound';
import { useShown } from './useShown';

// Plays what each change in a game sounds like (see cues), and gives the game as
// the player has seen it (see useShown).
export function useCues(id: string, g: any, me: number, together = false) {
  const before = useRef<any>(null);
  const calm = useReducedMotion();
  useEffect(() => {
    // The next game drops what the last one had still to sound.
    if (before.current?.over && g && !g.over) quiet();
    if (g) for (const c of cues(id, before.current, g, me, together, calm)) sfx(c.sound, c.at);
    before.current = g;
  }, [g]);
  useEffect(() => quiet, []);
  return useShown(g, (was, now) => lasts(id, was, now));
}
