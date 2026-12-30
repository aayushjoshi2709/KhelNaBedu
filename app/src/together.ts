// Games played together, as the end card tells it. The count is kept by the
// server and only goes up; a few of its numbers are worth a word.
import type { Friend, FriendList } from './types';

// Friends and recent players, each once.
const everyone = (l: FriendList) => [...l.friends, ...(l.recent ?? []).filter((f) => !l.friends.some((x) => x.id === f.id))];

// A friend's first game, a third with someone not yet added (the button to add
// them is just below), then round numbers.
const landmark = (n: number, friend: boolean) => n === (friend ? 1 : 3) || n === 10 || n === 25 || n === 50 || (n > 0 && n % 100 === 0);

// Each of the others as they stood while a game went on.
export type Standing = Map<number, { games: number; friend: boolean }>;

export const standing = (l: FriendList): Standing =>
  new Map(everyone(l).map((f) => [f.id, { games: f.games ?? 0, friend: l.friends.some((x) => x.id === f.id) }]));

// Whoever of the players this game has just taken to a number worth saying; the
// one played with most, if there are several. Who is a friend is judged as it
// stood during the game: becoming friends on the end card keeps the line.
export function landmarkWith(l: FriendList, players: number[], before: Standing): Friend | undefined {
  return everyone(l)
    .filter((f) => {
      const was = before.get(f.id);
      return !!was && players.includes(f.id) && (f.games ?? 0) > was.games && landmark(f.games!, was.friend);
    })
    .sort((a, b) => b.games! - a.games!)[0];
}
