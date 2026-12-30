import { useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { lasts } from '../fx/cues';
import { T } from '../fx/timing';
import { useShown } from '../fx/useShown';
import { Icon } from '../icons';
import { MAX_BOARD } from '../layout';
import { Text } from '../text';
import { C, SEAT, SEAT_MARK } from '../theme';
import { Btn, Tap } from '../ui';
import { LUDO_SAFE } from '../rules';
import { Die, useHeld, useLanding } from './die';
import { centre, Ladders, snakeAt } from './ladders';
import { leap, Piece, useWas, type Spot, type Stop } from './piece';
import { Rows, Scores, SeatKey, type GameProps } from './shared';

const center = { alignItems: 'center', justifyContent: 'center' } as const;

// The games played with a die. The table draws it under their board, outside
// the part that scrolls, so no screen is too short for the Roll button.
export const DICE_GAMES = ['snakes', 'ludo'];

export function DiceBar({ gameId, g, me, disabled, act }: { gameId: string; g: any; me: number; disabled: boolean; act: (data: any) => void }) {
  const mine = !g.over && g.turn === me;
  const ludo = gameId === 'ludo';
  const landing = useLanding(g.rolls ?? 0);
  const told: any = useShown(g, (before, now) => lasts(gameId, before, now));
  const mayRoll = (s: any) => !s.over && s.turn === me && (!ludo || s.phase === 'roll');
  const canRoll = mayRoll(g);
  // The button goes with the turn line above the board: it comes back once the
  // last throw has been seen through. While the die is in the air it stays as
  // it was, so as not to tell how the die will land.
  const shows = canRoll && mayRoll(told);
  const held = useHeld(shows, landing);
  const button = landing ? held : shows;
  // One press, one throw: nothing while the die is in the air (the button still
  // stands there), and nothing while the press before is on its way to the table.
  const sent = useRef({ rolls: -1, at: 0 });
  const roll = () => {
    const rolls = g.rolls ?? 0;
    if (landing || !canRoll || (sent.current.rolls === rolls && Date.now() - sent.current.at < 1500)) return;
    sent.current = { rolls, at: Date.now() };
    act(ludo ? { roll: true } : {});
  };
  return (
    <View style={{ flexDirection: 'row', gap: 16, alignItems: 'center', justifyContent: 'center', minHeight: 48 }}>
      <Die dice={g.dice} rolls={g.rolls ?? 0} landing={landing} />
      {button && <Btn label="Roll dice" disabled={disabled} onPress={roll} />}
      {mine && ludo && g.phase === 'move' && !landing && <Text style={{ color: C.accent, fontSize: 14, flexShrink: 1 }}>Tap a highlighted token to move it</Text>}
    </View>
  );
}

// Whether g is the same game as was, at most one throw on: then what differs
// between them is a move to be shown.
const follows = (was: any, g: any) => !!was && was.id === g.id && was.n === g.n && !(was.over && !g.over) && g.rolls - was.rolls >= 0 && g.rolls - was.rolls <= 1;

// ---- Snakes & Ladders ----

export function Snakes({ g, me, names, width, hotSeat }: GameProps) {
  const was: any = useWas(g);
  // The line and the chips speak of the game as it was until the token is there.
  const told: any = useShown(g, (before, now) => lasts('snakes', before, now));
  // The turn has usually passed by the time the roll is read, so the line under
  // the board says who it was. A 6, or the winning roll, keeps the turn.
  const roller = told.over || told.dice === 6 ? told.turn : (told.turn + told.n - 1) % told.n;
  const rolled = `${!hotSeat && roller === me ? 'You' : names[roller]} rolled ${told.dice}. `;
  const snakeNote = { ladder: 'Up the ladder!', snake: 'Bitten by a snake!', over: '100 needs an exact roll' }[told.msg as string];
  const size = Math.min(width, MAX_BOARD);
  const cell = size / 10;
  // The numbers are a sheet of their own, over the ladders and snakes.
  const squares = [];
  const numbers = [];
  for (let row = 9; row >= 0; row--) {
    for (let col = 0; col < 10; col++) {
      const n = row * 10 + (row % 2 === 0 ? col + 1 : 10 - col);
      const to: number | undefined = g.jumps[n];
      squares.push(
        <View key={n} style={{ width: cell, height: cell, borderWidth: 0.5, borderColor: C.line, backgroundColor: to === undefined ? C.card : to > n ? '#0d4a3a' : '#5a1830' }} />,
      );
      numbers.push(
        <View key={n} style={{ width: cell, height: cell, padding: 1.5 }}>
          <Text accessibilityLabel={to === undefined ? undefined : `${n}, ${to > n ? 'ladder' : 'snake'} to ${to}`} style={{ color: C.text, fontSize: cell * 0.26 }}>
            {n}
          </Text>
        </View>,
      );
    }
  }

  // Where a token rests on square n, when k share it and it is the j-th: in the
  // bottom right corner. Three or four are drawn smaller, so none spills over.
  const rest = (n: number, j = 0, k = 1): Spot => {
    if (!n) return { x: -0.3, y: 9.7, d: 0.44, o: 0 }; // not on the board yet
    const d = Math.min(cell * 0.44, (cell - 2 + 4 * (k - 1)) / k);
    const c = centre(n);
    return { x: c.x - 0.5 + (cell - 1.5 - d / 2 - (k - 1 - j) * (d - 4)) / cell, y: c.y - 0.5 + (cell - 1.5 - d / 2) / cell, d: d / cell };
  };

  // Who the throw just made has moved, if that is what changed.
  const gone = follows(was, g) && g.rolls > was.rolls ? g.pos.findIndex((v: number, i: number) => v !== was.pos[i]) : -1;
  const walked = gone < 0 ? 0 : was.pos[gone] + g.dice; // the square counted to
  const mover = gone >= 0 && (g.jumps[walked] ?? walked) === g.pos[gone] ? gone : -1;
  const jumped = mover >= 0 && g.pos[mover] !== walked;
  // It sets off when the die lands, and after a beat takes the ladder or snake.
  const jumpAt = T.tumble + (g.dice + 1) * T.hop;
  const arrives = jumped ? jumpAt + T.jump : T.tumble + g.dice * T.hop;

  const route = (i: number, to: Spot) => (from: Spot): Stop[] | null => {
    if (mover < 0) return null;
    // The others on a square close up as it leaves, and make room as it arrives.
    if (i !== mover) {
      const at = g.pos[i] === was.pos[mover] ? T.tumble : arrives;
      return [{ ...from, at: 0 }, { ...from, at }, { ...to, at: at + 150 }];
    }
    const stops: Stop[] = [{ ...from, at: 0 }, { ...from, at: T.tumble }];
    let last = from;
    for (let k = 1; k <= g.dice; k++) {
      const next = k === g.dice && !jumped ? to : rest(was.pos[i] + k);
      stops.push(...leap(last, next, T.tumble + (k - 1) * T.hop, T.hop, 0.35));
      last = next;
    }
    if (jumped) {
      // Straight up the ladder, or down along the body of the snake.
      const a = centre(walked);
      const b = centre(g.pos[i]);
      const line = g.pos[i] > walked ? [a, b] : Array.from({ length: 17 }, (_, k) => snakeAt(a, b, k / 16));
      stops.push({ ...last, at: jumpAt });
      line.forEach((p, k) => stops.push({ ...p, d: last.d, at: jumpAt + T.jump * (0.1 + (0.8 * k) / (line.length - 1)) }));
      stops.push({ ...to, at: arrives });
    }
    return stops;
  };

  const tokens = g.pos.map((n: number, i: number) => {
    const here = g.pos.flatMap((v: number, q: number) => (v === n ? [q] : []));
    const to = rest(n, here.indexOf(i), here.length);
    return (
      <Piece key={i} place={n ? `${n}:${here.indexOf(i)}/${here.length}` : 'off'} to={to} unit={cell} via={route(i, to)} top={i === mover}>
        <View style={[{ flex: 1, borderRadius: cell, backgroundColor: '#14162b' }, center]}>
          <Icon name={SEAT_MARK[i % SEAT_MARK.length]} size={to.d * cell * 0.73} color={SEAT[i]} />
        </View>
      </Piece>
    );
  });

  const over = [StyleSheet.absoluteFill, { pointerEvents: 'none' as const }];
  return (
    <View style={{ gap: 12 }}>
      {/* Each player's colour and mark, with the square they are on. Above the
          board, as in every game: under it the dice can cover it. */}
      <Scores
        scores={told.pos}
        names={names}
        me={hotSeat ? -1 : me}
        marks={told.pos.map((_: number, i: number) => <Icon key={i} name={SEAT_MARK[i % SEAT_MARK.length]} size={14} color={SEAT[i]} />)}
      />
      <View style={{ alignSelf: 'center' }}>
        <Rows cols={10} cells={squares} />
        <Ladders jumps={g.jumps} cell={cell} />
        <View style={over}>
          <Rows cols={10} cells={numbers} />
        </View>
        <View style={over}>{tokens}</View>
      </View>
      <Text style={{ color: C.dim, textAlign: 'center', fontSize: 14 }}>{snakeNote ? rolled + snakeNote : 'First to 100'}</Text>
    </View>
  );
}

// ---- Quick Ludo ----
//
// The board is a 15x15 grid. TRACK lists the 52 shared squares clockwise from
// the first corner's start square; each corner's own start is 13 further on.
// This must match the numbering the server uses (see Ludo in games.go).

type RC = [number, number];

const TRACK: RC[] = (() => {
  const t: RC[] = [];
  for (let c = 1; c <= 5; c++) t.push([6, c]);
  for (let r = 5; r >= 0; r--) t.push([r, 6]);
  t.push([0, 7], [0, 8]);
  for (let r = 1; r <= 5; r++) t.push([r, 8]);
  for (let c = 9; c <= 14; c++) t.push([6, c]);
  t.push([7, 14], [8, 14]);
  for (let c = 13; c >= 9; c--) t.push([8, c]);
  for (let r = 9; r <= 14; r++) t.push([r, 8]);
  t.push([14, 7], [14, 6]);
  for (let r = 13; r >= 9; r--) t.push([r, 6]);
  for (let c = 5; c >= 0; c--) t.push([8, c]);
  t.push([7, 0], [6, 0]);
  return t;
})();

const HOME_RUN: RC[][] = [
  [1, 2, 3, 4, 5].map((c) => [7, c] as RC),
  [1, 2, 3, 4, 5].map((r) => [r, 7] as RC),
  [13, 12, 11, 10, 9].map((c) => [7, c] as RC),
  [13, 12, 11, 10, 9].map((r) => [r, 7] as RC),
];
const YARD: RC[] = [[0, 0], [0, 9], [9, 9], [9, 0]];
const FINISH: RC[] = [[7, 6], [6, 7], [7, 8], [8, 7]];

function spot(seat: number, prog: number, token: number): RC {
  if (prog < 0) return [YARD[seat][0] + 2.5, YARD[seat][1] + 1.5 + token * 2];
  if (prog <= 50) return TRACK[(seat * 13 + prog) % 52];
  if (prog <= 55) return HOME_RUN[seat][prog - 51];
  return FINISH[seat];
}

// The same square as a place for a token: its centre, in squares.
const onSquare = ([r, c]: RC): Spot => ({ x: c + 0.5, y: r + 0.5, d: 0.8 });

export function Ludo({ g, me, names, act, width, hotSeat }: GameProps) {
  const size = Math.min(width, MAX_BOARD);
  const u = size / 15;
  const mine = !g.over && g.turn === me;
  const was: any = useWas(g);
  const landing = useLanding(g.rolls ?? 0);
  // The line under the board speaks of the game as it was until the tokens are
  // where they are going.
  const told: any = useShown(g, (before, now) => lasts('ludo', before, now));
  const box = (r: number, c: number, color: string, key: string, label = '') => (
    <View key={key} style={[{ position: 'absolute', top: r * u, left: c * u, width: u, height: u, backgroundColor: color, borderWidth: 0.5, borderColor: '#8a90b8' }, center]}>
      {!!label && <Text style={{ fontSize: u * 0.6, color: '#8a90b8', lineHeight: u }}>{label}</Text>}
    </View>
  );

  const squares = TRACK.map(([r, c], i) => {
    const startOf = i % 13 === 0 ? i / 13 : -1;
    return box(r, c, startOf >= 0 ? SEAT[startOf] : '#f4f5fb', `t${i}`, LUDO_SAFE.includes(i) && startOf < 0 ? '★' : '');
  });
  HOME_RUN.forEach((run, seat) => run.forEach(([r, c], i) => squares.push(box(r, c, SEAT[seat], `h${seat}${i}`))));

  // The token that has just gone forward, if one move is what changed.
  let mover: { p: number; t: number; steps: number } | undefined;
  if (follows(was, g)) {
    for (let p = 0; p < g.n; p++) {
      g.tok[p].forEach((v: number, t: number) => {
        const before = was.tok[p][t];
        if (v !== before && v !== -1) mover = { p, t, steps: before === -1 ? 1 : v - before };
      });
    }
  }
  // A throw and its move can be one change: the token then waits for the die.
  const setsOff = mover && g.rolls > was.rolls ? T.tumble : 0;
  const arrives = setsOff + (mover?.steps ?? 0) * T.hop;

  const route = (p: number, t: number, to: Spot) => (from: Spot): Stop[] | null => {
    if (!mover) return null;
    const before: number = was.tok[p][t];
    const now: number = g.tok[p][t];
    // Captured: once the other is there it flies back to its yard.
    if (now === -1 && before !== -1) return [{ ...from, at: 0 }, { ...from, at: arrives }, ...leap(from, to, arrives, T.jump, 2.5)];
    if (p !== mover.p || t !== mover.t) {
      // Those on a square close up as it leaves, and make room as it arrives.
      const left = String(spot(g.seats[p], now, t)) === String(spot(g.seats[mover.p], was.tok[mover.p][mover.t], mover.t));
      const at = left ? setsOff : arrives;
      return [{ ...from, at: 0 }, { ...from, at }, { ...to, at: at + 150 }];
    }
    const stops: Stop[] = [{ ...from, at: 0 }, { ...from, at: setsOff }];
    if (before === -1) {
      // Out of the yard: it pops onto its start square.
      stops.push({ ...to, d: 0.2, at: setsOff + 1 }, { ...to, d: 1.2, at: setsOff + T.hop * 0.7 }, { ...to, at: arrives });
    } else {
      let last = from;
      for (let k = 1; k <= mover.steps; k++) {
        const next = k === mover.steps ? to : onSquare(spot(g.seats[p], before + k, t));
        stops.push(...leap(last, next, setsOff + (k - 1) * T.hop, T.hop, 0.5));
        last = next;
      }
    }
    return stops;
  };

  // Tokens sharing a square are fanned out so each stays visible.
  const stack: Record<string, number> = {};
  const tokens = [];
  for (let p = 0; p < g.n; p++) {
    for (let t = 0; t < g.tok[p].length; t++) {
      const at = spot(g.seats[p], g.tok[p][t], t);
      const key = `${at[0]},${at[1]}`;
      const nth = (stack[key] = (stack[key] ?? -1) + 1);
      const to = onSquare(at);
      to.x += nth * 0.22;
      to.y -= nth * 0.22;
      const movable = mine && p === me && g.phase === 'move' && g.movable.includes(t);
      const lit = movable && !landing; // which can move would tell the throw
      tokens.push(
        <Piece
          key={`${p}-${t}`}
          place={`${key},${nth}`}
          to={to}
          unit={u}
          via={route(p, t, to)}
          top={!!mover && g.tok[p][t] !== was.tok[p][t]}
          z={movable ? 5 : 1}
          lit={lit}>
          <Tap
            disabled={!lit}
            onPress={() => act({ tok: t })}
            hitSlop={6}
            style={{
              flex: 1, borderRadius: u, backgroundColor: SEAT[g.seats[p]],
              // Thinner on a small board, where 4 points left little of the colour.
              borderWidth: lit ? Math.min(4, Math.max(2, u * 0.12)) : 1.5, borderColor: '#14162b',
              alignItems: 'center', justifyContent: 'center',
            }}>
            <Icon name={SEAT_MARK[g.seats[p] % SEAT_MARK.length]} size={u * 0.38} color="#14162b" />
          </Tap>
        </Piece>,
      );
    }
  }

  // Who the line under the board is about: a roll that moved nothing has passed
  // the turn on, a capture or a token home has kept it.
  const roller = told.msg === 'nomove' ? (told.turn + told.n - 1) % told.n : told.turn;
  const you = !hotSeat && roller === me;
  const who = you ? 'You' : names[roller];
  const stuck = told.dice !== 6 && !!told.tok[roller]?.every((v: number) => v === -1 || v === 56);
  // Nothing is left to roll once the game is over, so nothing asks for it.
  const note = told.over
    ? undefined
    : {
        nomove: `${who} rolled ${told.dice}. ${stuck ? 'A 6 is needed to get out' : 'No move possible'}`,
        capture: you ? 'Captured! Roll again' : `${who} captured a token and rolls again`,
        home: you ? 'Token home! Roll again' : `${who} got a token home and rolls again`,
      }[told.msg as string];
  return (
    <View style={{ gap: 12 }}>
      <SeatKey seats={g.seats} names={names} me={hotSeat ? -1 : me} />
      <View style={{ width: size, height: size, alignSelf: 'center', backgroundColor: C.card, borderRadius: 6, overflow: 'hidden' }}>
        {YARD.map(([r, c], seat) => (
          <View key={seat} style={[{ position: 'absolute', top: r * u, left: c * u, width: 6 * u, height: 6 * u, backgroundColor: SEAT[seat], opacity: g.seats.includes(seat) ? 1 : 0.25 }, center]}>
            <View style={{ width: 4 * u, height: 4 * u, borderRadius: u, backgroundColor: '#f4f5fb' }} />
          </View>
        ))}
        <View style={[{ position: 'absolute', top: 6 * u, left: 6 * u, width: 3 * u, height: 3 * u, backgroundColor: '#f4f5fb' }, center]}>
          <Icon name="home" size={u * 1.4} color="#14162b" />
        </View>
        {squares}
        {tokens}
      </View>
      <Text style={{ color: C.dim, textAlign: 'center', fontSize: 14 }}>{note ?? ' '}</Text>
    </View>
  );
}
