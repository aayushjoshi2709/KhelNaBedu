import { View } from 'react-native';
import { Icon } from '../icons';
import { Text } from '../text';
import { C, SEAT, SEAT_MARK } from '../theme';
import { Btn, Tap } from '../ui';
import { LUDO_SAFE } from '../rules';
import { Rows, Scores, SeatKey, type GameProps } from './shared';

const center = { alignItems: 'center', justifyContent: 'center' } as const;
const FACES = ['dice-multiple-outline', 'dice-1', 'dice-2', 'dice-3', 'dice-4', 'dice-5', 'dice-6'] as const;

// The games played with a die. The table draws it under their board, outside
// the part that scrolls, so no screen is too short for the Roll button.
export const DICE_GAMES = ['snakes', 'ludo'];

export function DiceBar({ gameId, g, me, disabled, act }: { gameId: string; g: any; me: number; disabled: boolean; act: (data: any) => void }) {
  const mine = !g.over && g.turn === me;
  const ludo = gameId === 'ludo';
  return (
    <View style={{ flexDirection: 'row', gap: 16, alignItems: 'center', justifyContent: 'center', minHeight: 48 }}>
      <View accessible accessibilityLabel={g.dice ? `Dice shows ${g.dice}` : 'Dice not rolled yet'}>
        <Icon name={FACES[g.dice] ?? FACES[0]} size={48} color={C.text} />
      </View>
      {mine && (!ludo || g.phase === 'roll') && <Btn label="Roll dice" disabled={disabled} onPress={() => act(ludo ? { roll: true } : {})} />}
      {mine && ludo && g.phase === 'move' && <Text style={{ color: C.accent, fontSize: 14, flexShrink: 1 }}>Tap a highlighted token to move it</Text>}
    </View>
  );
}

// ---- Snakes & Ladders ----

export function Snakes({ g, me, names, width, hotSeat }: GameProps) {
  const size = Math.min(width, 520);
  const cell = size / 10;
  const cells = [];
  for (let row = 9; row >= 0; row--) {
    for (let col = 0; col < 10; col++) {
      const n = row * 10 + (row % 2 === 0 ? col + 1 : 10 - col);
      const to: number | undefined = g.jumps[n];
      const here = g.pos.map((p: number, i: number) => (p === n ? i : -1)).filter((i: number) => i >= 0);
      // Three or four on one square are drawn smaller, so none spills into the next.
      const d = Math.min(cell * 0.44, (cell - 2 + 4 * (here.length - 1)) / here.length);
      cells.push(
        <View
          key={n}
          style={{
            width: cell, height: cell, borderWidth: 0.5, borderColor: C.line, padding: 1,
            backgroundColor: to === undefined ? C.card : to > n ? '#0d4a3a' : '#5a1830',
          }}>
          <Text style={{ color: C.dim, fontSize: cell * 0.26 }}>{n}</Text>
          {to !== undefined && (
            <Text style={{ color: to > n ? C.good : C.bad, fontSize: cell * 0.27, fontWeight: '800' }}>
              {to > n ? '↑' : '↓'}
              {to}
            </Text>
          )}
          <View style={{ position: 'absolute', bottom: 1, right: 1, flexDirection: 'row' }}>
            {here.map((i: number) => (
              <View key={i} style={[{ width: d, height: d, borderRadius: cell, backgroundColor: '#14162b', marginLeft: -4 }, center]}>
                <Icon name={SEAT_MARK[i % SEAT_MARK.length]} size={d * 0.73} color={SEAT[i]} />
              </View>
            ))}
          </View>
        </View>,
      );
    }
  }
  return (
    <View style={{ gap: 12 }}>
      <Rows cols={10} cells={cells} />
      <Text style={{ color: C.dim, textAlign: 'center', fontSize: 14 }}>
        First to 100
        {g.msg === 'ladder' ? '  ·  Up the ladder!' : g.msg === 'snake' ? '  ·  Bitten by a snake!' : g.msg === 'over' ? '  ·  Needs the exact number' : ''}
      </Text>
      {/* Each player's colour and mark, with the square they are on. */}
      <Scores
        scores={g.pos}
        names={names}
        me={hotSeat ? -1 : me}
        marks={g.pos.map((_: number, i: number) => <Icon key={i} name={SEAT_MARK[i % SEAT_MARK.length]} size={14} color={SEAT[i]} />)}
      />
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

export function Ludo({ g, me, names, act, width, hotSeat }: GameProps) {
  const size = Math.min(width, 520);
  const u = size / 15;
  const mine = !g.over && g.turn === me;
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

  // Tokens sharing a square are fanned out so each stays visible.
  const stack: Record<string, number> = {};
  const tokens = [];
  for (let p = 0; p < g.n; p++) {
    for (let t = 0; t < g.tok[p].length; t++) {
      const [r, c] = spot(g.seats[p], g.tok[p][t], t);
      const key = `${r},${c}`;
      const shift = (stack[key] = (stack[key] ?? -1) + 1) * u * 0.22;
      const movable = mine && p === me && g.phase === 'move' && g.movable.includes(t);
      tokens.push(
        <Tap
          key={`${p}-${t}`}
          disabled={!movable}
          onPress={() => act({ tok: t })}
          hitSlop={6}
          style={{
            position: 'absolute', top: r * u + u * 0.1 - shift, left: c * u + u * 0.1 + shift,
            width: u * 0.8, height: u * 0.8, borderRadius: u, backgroundColor: SEAT[g.seats[p]],
            // Thinner on a small board, where 4 points left little of the colour.
            borderWidth: movable ? Math.min(4, Math.max(2, u * 0.12)) : 1.5, borderColor: '#14162b',
            alignItems: 'center', justifyContent: 'center',
            transform: [{ scale: movable ? 1.4 : 1 }], zIndex: movable ? 5 : 1,
          }}>
          <Icon name={SEAT_MARK[g.seats[p] % SEAT_MARK.length]} size={u * 0.38} color="#14162b" />
        </Tap>,
      );
    }
  }

  // Nothing is left to roll once the game is over, so nothing asks for it.
  const note = g.over ? undefined : { nomove: 'No move possible', capture: 'Captured! Roll again', home: 'Token home! Roll again' }[g.msg as string];
  return (
    <View style={{ gap: 12 }}>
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
      <SeatKey seats={g.seats} names={names} me={hotSeat ? -1 : me} />
    </View>
  );
}
