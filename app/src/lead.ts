// Who Home's main card names, and what its one button does.
import type { Friend } from './types';

export type Lead = { f: Friend; how: 'invite' | 'join' | 'ring' };

// The one way to reach a friend right now, if there is one: their table when
// they sit at one with a place for me, an invite when they are here, a ring when
// they are away and can get one. One at a table with no place is out of reach
// until they leave it.
const reach = (f: Friend): Lead['how'] | undefined =>
  f.room ? (f.shut ? undefined : 'join') : f.online ? 'invite' : f.reach ? 'ring' : undefined;

// A friend who asked to play and has had no answer comes first, the latest
// first, however they can be reached. Without one it is a friend who is online
// and free: a favourite first, then whoever was played with most recently (the
// server lists friends by name, which settles ties). That one stays named while
// still free, so that the card does not hop between people.
export function homeLead(friends: Friend[], named: number): Lead | undefined {
  const asked = friends
    .filter((f) => f.askedMe && reach(f))
    .sort((a, b) => b.askedMe! - a.askedMe!)[0];
  if (asked) return { f: asked, how: reach(asked)! };
  const free = friends
    .filter((f) => f.online && !f.room)
    .sort((a, b) => Number(!!b.fav) - Number(!!a.fav) || (b.lastPlay ?? '').localeCompare(a.lastPlay ?? ''));
  const f = free.find((x) => x.id === named) ?? free[0];
  return f && { f, how: 'invite' };
}
