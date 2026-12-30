import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from '../ui';

// The game as the player has seen it: the one from before the latest change
// until what that change set moving has come to rest, `lasts` saying how long
// that is. So nothing tells how a throw came out before it is seen. For someone
// who has asked for less motion it is simply the game as it is.
export function useShown(g: any, lasts: (was: any, g: any) => number): any {
  const calm = useReducedMotion();
  const held = useRef<{ g: any; shown: any; until: number }>({ g: null, shown: null, until: 0 });
  const [, landed] = useState(0);
  if (g !== held.current.g) {
    const { g: was, shown, until } = held.current;
    const ms = calm || !was || !g ? 0 : lasts(was, g);
    // A change in which nothing moves leaves an earlier movement to finish,
    // unless it is the next game: that is shown at once.
    const going = !ms && Date.now() < until && !!g && was?.id === g.id && !(was.over && !g.over);
    held.current = { g, shown: going ? shown : was, until: ms ? Date.now() + ms : going ? until : 0 };
  }
  // One more drawing once the movement is over. Drawing the change can itself
  // take longer than that on a slow phone, so the time may be up already.
  useEffect(() => {
    const { until } = held.current;
    if (!until) return;
    const t = setTimeout(() => {
      held.current.until = 0; // a timer may run a hair early
      landed((n) => n + 1);
    }, Math.max(0, until - Date.now()));
    return () => clearTimeout(t);
  }, [g]);
  return Date.now() < held.current.until ? held.current.shown : g;
}
