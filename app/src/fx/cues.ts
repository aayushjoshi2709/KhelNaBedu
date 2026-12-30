// What each change in a game sounds like. Worked out from the game before and
// after, so it is the same at a table and offline, and can be tested alone.
import type { SoundName } from './recipes';
import { T } from './timing';

export type Cue = { sound: SoundName; at: number }; // at: ms from now

type Add = (sound: SoundName, at?: number) => void;
type Each = (was: any, g: any, add: Add, me: number, together: boolean) => void;

const fresh = (was: any[], now: any[]) => now.findIndex((v, i) => !!v && !was[i]);
const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);

// Someone has just made their choice. A table's computer player can choose in
// the very change that opens a round, while `was` still has the last one's marks.
const chose = (was: boolean[] | undefined, now: boolean[] | undefined, opened: boolean, but = -1) =>
  !!now?.some((v, i) => v && i !== but && (opened || !was?.[i]));

// These are heard as something starts to move, and it goes on this long: the die
// tumbling, the token on its ladder, the rope being pulled, the bottle turning.
const GOES_ON: Partial<Record<SoundName, number>> = { dice: T.tumble, climb: T.jump, slide: T.jump, rope: T.rope, strike: T.strike, spin: 1000 };

// After time away, several throws can arrive as one change. The dice boards do
// not act that out (follows, in games/dice.tsx), so it is not heard either.
const skipped = (was: any, g: any) => g.rolls - was.rolls > 1 || g.rolls < was.rolls;

const EACH: Record<string, Each> = {
  snakes: (was, g, add) => {
    if (g.rolls === was.rolls || skipped(was, g)) return;
    add('dice');
    const p = g.pos.findIndex((v: number, i: number) => v !== was.pos[i]);
    if (p < 0) return; // too far for the last square: nobody moves
    for (let k = 1; k <= g.dice; k++) add('hop', T.tumble + k * T.hop);
    const walked = was.pos[p] + g.dice;
    if (g.pos[p] !== walked) add(g.pos[p] > walked ? 'climb' : 'slide', T.tumble + (g.dice + 1) * T.hop);
  },
  ludo: (was, g, add) => {
    if (skipped(was, g)) return;
    const rolled = g.rolls !== was.rolls;
    if (rolled) add('dice');
    const from = rolled ? T.tumble : 0;
    let walked = 0;
    let sent = false;
    g.tok.forEach((tokens: number[], p: number) =>
      tokens.forEach((v, t) => {
        const before = was.tok[p]?.[t];
        if (before === undefined || v === before) return;
        if (v === -1) {
          sent = true;
          return;
        }
        walked = before === -1 ? 1 : v - before;
        for (let k = 1; k <= walked; k++) add('hop', from + k * T.hop);
        if (v === 56) add('match', from + walked * T.hop);
      }),
    );
    if (sent) add('slide', from + walked * T.hop); // back to the yard once the other arrives
  },
  tictactoe: (was, g, add) => {
    if (fresh(was.board, g.board) >= 0) add('chalk');
    if (g.over && g.line?.length) add('strike', T.stroke);
  },
  connect4: (was, g, add) => {
    const i = fresh(was.board, g.board);
    if (i >= 0) add('drop', T.fall(Math.floor(i / 7)));
  },
  reversi: (was, g, add) => {
    if (fresh(was.board, g.board) < 0) return;
    add('place');
    const turned = g.board.filter((v: number, i: number) => !!was.board[i] && v !== was.board[i]).length;
    for (let k = 0; k < Math.min(turned, 5); k++) add('flip', 140 + k * 70);
  },
  dots: (was, g, add) => {
    if (fresh(was.h, g.h) >= 0 || fresh(was.v, g.v) >= 0) add('rope');
    if (fresh(was.boxes, g.boxes) >= 0) add('box', T.rope + 150);
  },
  memory: (was, g, add) => {
    if (g.show.some((v: number, i: number) => v !== -1 && was.show[i] === -1)) add('card');
    if (sum(g.scores) > sum(was.scores)) add('match', T.flip);
    if (g.show.some((v: number, i: number) => v === -1 && was.show[i] !== -1)) add('miss');
  },
  rps: (was, g, add, me, together) => {
    if (g.reveal && !was.reveal) {
      for (let k = 0; k < 3; k++) add('shake', (k * T.hands) / 3);
      add('reveal', T.hands);
      const mine = together || me < 0 || g.msg === `p${me}`;
      add(g.msg === 'tie' ? 'draw' : mine ? 'right' : 'wrong', T.hands + 250);
    } else if (chose(was.picked, g.picked, g.round !== was.round)) add('hop');
  },
  quiz: (was, g, add, me, together) => {
    if (g.num !== was.num && g.num > 0) add('card');
    if (g.reveal && !was.reveal) {
      const who = together ? g.turn : me;
      add(who < 0 ? 'reveal' : g.picks[who] === g.correct ? 'right' : 'wrong');
    } else if (!g.reveal && chose(was.answered, g.answered, g.num !== was.num, me)) add('hop');
  },
  scramble: (was, g, add, me, together) => {
    if (g.round !== was.round && g.round > 0) add('tiles');
    // A computer player can solve a word in the change that deals it, with the
    // last word still showing in `was`.
    if (g.reveal && (!was.reveal || g.round !== was.round)) add(g.lastWin < 0 ? 'miss' : together || g.lastWin === me ? 'right' : 'reveal');
  },
  tambola: (was, g, add, me, together) => {
    if (g.called.length > was.called.length) {
      add('ball');
      const tickets: number[][] = together ? g.tickets : me >= 0 ? [g.tickets[me]] : [];
      if (tickets.some((t) => t.includes(g.last))) add('daub', 380);
    }
    if (Object.keys(g.claims).some((k) => g.claims[k] >= 0 && !(was.claims[k] >= 0))) add('claim');
  },
  vibe: (was, g, add) => {
    if (g.round !== was.round) add('card');
    if (g.reveal && !was.reveal) add(g.same ? 'match' : 'reveal');
    else if (chose(was.picked, g.picked, g.round !== was.round)) add('hop');
  },
  talk: (was, g, add) => {
    if (g.round !== was.round) add('card');
  },
  tod: (was, g, add) => {
    if (was.phase === 'choose' && g.phase === 'do') add('card');
    else if (was.phase === 'do' && g.phase === 'choose') {
      add(g.done.some((n: number, i: number) => n > was.done[i]) ? 'done' : 'hop');
      if (!g.over) add('spin', 250);
    }
  },
};

// The sounds of the movement itself, from the change between two sights of one game.
function moves(id: string, was: any, g: any, me: number, together: boolean): Cue[] {
  if (!was || was === g || (was.id && g.id && was.id !== g.id) || was.over) return [];
  const out: Cue[] = [];
  EACH[id]?.(was, g, (sound, at = 0) => out.push({ sound, at: Math.round(at) }), me, together);
  return out;
}

const until = (list: Cue[]) => list.reduce((most, c) => Math.max(most, c.at + (GOES_ON[c.sound] ?? 0)), 0);

// How long the movement a change sets off goes on, in ms. Until then the rest of
// the screen should not tell how it came out.
export const lasts = (id: string, was: any, g: any) => until(moves(id, was, g, -1, true));

// For someone who asked for less movement the change is shown at once, so its
// sounds do not wait for movement that is not there: no shaking of hands, one
// step for a walk, one disc for a row of them, each just after the one before.
const still = (list: Cue[]): Cue[] =>
  list
    .filter((c, i) => c.sound !== 'shake' && list.findIndex((o) => o.sound === c.sound) === i)
    .map((c, i) => ({ sound: c.sound, at: Math.min(c.at, i * 120) }));

// was is the game as it was last seen: null when it has only just come into
// view, and then nothing is said about what already happened. me is the player
// on this device (-1 watching); together means everyone playing is here,
// passing one device round. calm: they asked their device for less movement.
export function cues(id: string, was: any, g: any, me: number, together = false, calm = false): Cue[] {
  if (!was || was === g || (was.id && g.id && was.id !== g.id)) return [];
  if (was.over) return g.over ? [] : [{ sound: 'card', at: 0 }]; // the next game
  const out = calm ? still(moves(id, was, g, me, together)) : moves(id, was, g, me, together);
  // How it ended, or whose go it is, is said once all of that has come to rest.
  const rest = calm ? Math.max(0, ...out.map((c) => c.at)) : until(out);
  if (g.over) {
    const won = g.coop || (!!g.winners?.length && (together || g.winners.includes(me)));
    out.push({ sound: won ? 'win' : !g.winners?.length ? 'draw' : me < 0 ? 'reveal' : 'lose', at: Math.round(rest + 350) });
  } else if (!together && me >= 0 && g.turn === me && was.turn !== me) out.push({ sound: 'turn', at: Math.round(rest + 250) });
  return out;
}
