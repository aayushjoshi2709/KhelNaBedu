import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { Tap, useReducedMotion } from '../ui';
import { Text } from '../text';
import { ART, C, ON_ART, SEAT } from '../theme';
import { MAX_BOARD } from '../layout';
import { Rows, Scores, type GameProps } from './shared';
import { Flip, Pop, useRun } from '../fx/motion';
import { T } from '../fx/timing';

const center = { alignItems: 'center', justifyContent: 'center' } as const;

// Which pieces to move: those put down while the board is being watched, not the
// ones there when it came into view, and none for someone who wants less motion.
// Pieces never come off these boards, so a square that empties means a new game.
// was: the board before the latest move.
function useLanded(board: number[]) {
  const calm = useReducedMotion();
  const seen = useRef({ game: 0, first: board, was: board, now: board });
  const { game, now } = seen.current;
  if (board.some((v, i) => v !== now[i])) {
    if (now.some((v, i) => v && !board[i])) seen.current = { game: game + 1, first: board, was: board, now: board };
    else seen.current = { ...seen.current, was: now, now: board };
  }
  const s = seen.current;
  return { game: s.game, was: s.was, isNew: (i: number) => !calm && !s.first[i] };
}

// True once `on` has been true for `ms`: what a winning move brings waits for
// the move to be seen. At once for a board that was won before it came into
// view, and for someone who wants less motion.
function useLate(on: boolean, ms: number) {
  const calm = useReducedMotion();
  const [late, setLate] = useState(on);
  useEffect(() => {
    if (!on) return setLate(false);
    const timer = setTimeout(() => setLate(true), ms);
    return () => clearTimeout(timer);
  }, [on]);
  return on && (calm || late);
}

type Path = [number, number][]; // points from 0 to 1 across a square

const straight = (x: number, y: number, x2: number, y2: number, n: number): Path =>
  Array.from({ length: n }, (_, i) => [x + ((x2 - x) * i) / (n - 1), y + ((y2 - y) * i) / (n - 1)]);
const CROSS: Path = [...straight(0.24, 0.24, 0.76, 0.76, 22), ...straight(0.76, 0.24, 0.24, 0.76, 22)];
// From the top and round to the left, as it is usually written.
const RING: Path = Array.from({ length: 48 }, (_, i) => {
  const a = (i / 47) * 2 * Math.PI;
  return [0.5 - 0.27 * Math.sin(a), 0.5 - 0.27 * Math.cos(a)];
});

// The winning row struck through: from its first square to its last, and a
// little past both.
function through(a: number, b: number): Path {
  const [x, y, x2, y2] = [a % 3, Math.floor(a / 3), b % 3, Math.floor(b / 3)];
  const ox = Math.sign(x2 - x) * 0.3;
  const oy = Math.sign(y2 - y) * 0.3;
  return straight((x + 0.5 - ox) / 3, (y + 0.5 - oy) / 3, (x2 + 0.5 + ox) / 3, (y2 + 0.5 + oy) / 3, 80);
}

type ChalkProps = { path: Path; size: number; thick: number; color: string; live: boolean; delay?: number; ms?: number };

// Chalk: grains put down one after another along a path, each a little uneven
// (the same way every time). memo, as a board has hundreds of grains and a table
// redraws it several times a second.
const Chalk = memo(function Chalk({ path, size, thick, color, live, delay, ms = T.stroke }: ChalkProps) {
  const t = useRun(0, ms, { delay, mount: live });
  return (
    <View style={{ width: size, height: size }}>
      {path.map(([x, y], i) => {
        const d = thick * (0.94 + ((i * 37) % 11) / 80);
        return (
          <Animated.View
            key={i}
            style={{
              position: 'absolute', left: x * size - d / 2, top: y * size - d / 2, width: d, height: d, borderRadius: d, backgroundColor: color,
              opacity: t.interpolate({ inputRange: [i / path.length, (i + 1) / path.length], outputRange: [0, 1], extrapolate: 'clamp' }),
            }}
          />
        );
      })}
    </View>
  );
});

export function TicTacToe({ g, me, act, width }: GameProps) {
  const size = Math.min(width, MAX_BOARD);
  const cell = size / 3;
  const mine = !g.over && g.turn === me;
  const { game, isNew } = useLanded(g.board);
  const [from, , to] = g.line; // the ends of the winning row, once there is one
  const strike = useMemo(() => (from === undefined ? null : through(from, to)), [from, to]);
  // The row lights up once the mark that made it is drawn, as the strike starts.
  const lit = useLate(from !== undefined, T.stroke);
  return (
    <View style={{ alignSelf: 'center' }}>
      <Rows
        cols={3}
        cells={g.board.map((v: number, i: number) => (
          <Tap
            key={i}
            disabled={!mine || v !== 0}
            onPress={() => act({ i })}
            accessibilityRole="button"
            accessibilityLabel={`${['Empty', 'X', 'O'][v]}, row ${Math.floor(i / 3) + 1}, column ${(i % 3) + 1}`}
            style={[
              { width: cell, height: cell, borderWidth: 1, borderColor: C.line, backgroundColor: C.card },
              center,
              // The row that won is filled, so that it is seen at a glance.
              lit && g.line.includes(i) && { backgroundColor: ART[0] },
            ]}>
            {v > 0 && (
              <Chalk
                key={game}
                path={v === 1 ? CROSS : RING}
                size={cell - 2}
                thick={cell * 0.085}
                color={lit && g.line.includes(i) ? ON_ART : v === 1 ? SEAT[0] : SEAT[3]}
                live={isNew(i)}
              />
            )}
          </Tap>
        ))}
      />
      {strike && (
        <View style={[StyleSheet.absoluteFill, { pointerEvents: 'none' }]}>
          {/* Once the mark that made the row is drawn. */}
          <Chalk key={game} path={strike} size={size} thick={cell * 0.09} color={C.accent} live={g.line.some(isNew)} delay={T.stroke} ms={T.strike} />
        </View>
      )}
    </View>
  );
}

const BOUNCE = 140; // ms: down again as the drop sound knocks a second time
const STEPS = Array.from({ length: 9 }, (_, k) => k / 8);

type DiscProps = { cell: number; row: number; color: string; ring: boolean; dim: boolean; live: boolean; won: boolean; land: number };

// A disc let go over the rack: faster and faster down to its row, one small
// bounce, and still. A winning one then beats, `land` ms after its row is known.
const Disc = memo(function Disc({ cell, row, color, ring, dim, live, won, land }: DiscProps) {
  const fall = T.fall(row);
  const at = fall / (fall + BOUNCE); // the part of the time spent falling
  const t = useRun(0, fall + BOUNCE, { mount: live });
  const beat = useRun(won, 900, { delay: land, mount: live && won });
  return (
    <Animated.View
      style={{
        position: 'absolute', left: cell * 0.1, top: cell * 0.1, width: cell * 0.8, height: cell * 0.8, borderRadius: cell,
        backgroundColor: color, borderWidth: ring ? 3 : 0, borderColor: ON_ART, opacity: dim ? 0.35 : 1,
        transform: [
          {
            translateY: t.interpolate({
              inputRange: [...STEPS.map((q) => q * at), ...STEPS.slice(1).map((q) => at + q * (1 - at))],
              outputRange: [...STEPS.map((q) => -(row + 1) * cell * (1 - q * q)), ...STEPS.slice(1).map((q) => -cell * 0.7 * q * (1 - q))],
            }),
          },
          { scale: beat.interpolate({ inputRange: [0, 1 / 6, 1 / 3, 1 / 2, 2 / 3, 5 / 6, 1], outputRange: [1, 1.15, 1, 1.15, 1, 1.15, 1] }) },
        ],
      }}
    />
  );
});

export function Connect4({ g, me, act, width }: GameProps) {
  const size = Math.min(width, MAX_BOARD);
  const cell = size / 7;
  const mine = !g.over && g.turn === me;
  const { game, isNew } = useLanded(g.board);
  // The winning row, once the disc that made it has come down to its row.
  const row = useLate(!!g.line?.length, T.fall(Math.floor(g.last / 7)));
  const line: number[] = row ? g.line : [];
  const hole = { position: 'absolute', left: cell * 0.1, top: cell * 0.1, width: cell * 0.8, height: cell * 0.8, borderRadius: cell, backgroundColor: C.bg } as const;
  return (
    <View style={{ flexDirection: 'row', alignSelf: 'center', backgroundColor: '#22357a', borderRadius: 10, overflow: 'hidden' }}>
      {[0, 1, 2, 3, 4, 5, 6].map((c) => (
        <Tap key={c} disabled={!mine || g.board[c] !== 0} onPress={() => act({ c })}>
          {[0, 1, 2, 3, 4, 5].map((r) => {
            const i = r * 7 + c;
            const v = g.board[i];
            // Once a row wins, its discs are ringed and the others step back.
            const won = line.includes(i);
            const dim = !!line.length && !!v && !won;
            return (
              <View key={r} style={{ width: cell, height: cell }}>
                {/* The hole shows while its disc is on the way down. Not under
                    a dimmed disc, which lets the rack show through. */}
                {!dim && <View style={hole} />}
                {v > 0 && (
                  <Disc
                    key={game}
                    cell={cell}
                    row={r}
                    color={v === 1 ? SEAT[0] : SEAT[2]}
                    ring={won || (!line.length && g.last === i)}
                    dim={dim}
                    live={isNew(i)}
                    won={won}
                    land={won ? BOUNCE : 0}
                  />
                )}
              </View>
            );
          })}
        </Tap>
      ))}
    </View>
  );
}

const SETTLE = 260; // ms

// A Reversi disc. Put down by hand: it comes down onto its square, gives a
// little and settles. Taken later, it turns over where it lies.
const Piece = memo(function Piece({ cell, side, live, delay }: { cell: number; side: number; live: boolean; delay: number }) {
  const t = useRun(0, SETTLE, { mount: live });
  // Down by a quarter of the way, as its sound is a knock straight away.
  const along = (out: number[]) => t.interpolate({ inputRange: [0, 0.25, 0.6, 1], outputRange: out });
  return (
    <Animated.View style={{ opacity: along([0, 1, 1, 1]), transform: [{ translateY: along([-cell * 0.2, 0, 0, 0]) }, { scale: along([1.3, 0.93, 1.03, 1]) }] }}>
      <Flip value={side} delay={delay}>
        {(up) => <View style={{ width: cell * 0.78, height: cell * 0.78, borderRadius: cell, backgroundColor: up === 1 ? '#15161c' : '#f4f4f4' }} />}
      </Flip>
    </Animated.View>
  );
});

export function Reversi({ g, me, names, act, width }: GameProps) {
  const size = Math.min(width, MAX_BOARD);
  const cell = size / 8;
  const mine = !g.over && g.turn === me;
  const { game, was, isNew } = useLanded(g.board);
  // The discs the last move took turn over one after another, outwards from the
  // one put down, each as its sound plays (see cues).
  const put = g.board.findIndex((v: number, i: number) => v && !was[i]);
  const far = (i: number) => Math.max(Math.abs(Math.floor(i / 8) - Math.floor(put / 8)), Math.abs((i % 8) - (put % 8)));
  const taken: number[] = g.board.flatMap((v: number, i: number) => (was[i] && v !== was[i] ? [i] : []));
  taken.sort((a, b) => far(a) - far(b));
  const turnAt = (i: number) => (taken.includes(i) ? 140 + 70 * Math.min(taken.indexOf(i), 4) : 0);
  return (
    <View style={{ gap: 12 }}>
      <Scores
        scores={g.score}
        names={names}
        me={-1}
        marks={['#15161c', '#f4f4f4'].map((c, i) => (
          <View key={c} accessibilityLabel={i ? 'White' : 'Black'} style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: c, borderWidth: 1, borderColor: C.dim }} />
        ))}
      />
      <Rows
        cols={8}
        cells={g.board.map((v: number, i: number) => {
          const ok = mine && g.valid.includes(i);
          return (
            <Tap
              key={i}
              disabled={!ok}
              onPress={() => act({ i })}
              style={[{ width: cell, height: cell, backgroundColor: '#1b7f5a', borderWidth: 0.5, borderColor: '#0d4a33' }, center]}>
              {v > 0 && <Piece key={game} cell={cell} side={v} live={isNew(i)} delay={turnAt(i)} />}
              {ok && <View style={{ width: cell * 0.25, height: cell * 0.25, borderRadius: cell, backgroundColor: C.accent }} />}
            </Tap>
          );
        })}
      />
      {!!g.msg && <Text style={{ color: C.dim, textAlign: 'center' }}>{g.msg}</Text>}
    </View>
  );
}

const FACES = ['🥭', '🏏', '🐯', '🦚', '🚂', '🪔', '🍛', '🎬'];

// A pair found gives a little hop, once its second card has turned up.
function Hop({ on, height, children }: { on: boolean; height: number; children: ReactNode }) {
  const t = useRun(on, 360, { delay: T.flip });
  const up = on ? height : 0;
  const y = t.interpolate({ inputRange: [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1], outputRange: [0, -0.75 * up, -up, -0.75 * up, 0, -0.25 * up, 0, 0] });
  return <Animated.View style={{ flex: 1, transform: [{ translateY: y }] }}>{children}</Animated.View>;
}

export function Memory({ g, me, names, act, width, hotSeat }: GameProps) {
  const size = Math.min(width, MAX_BOARD);
  const cell = size / 4;
  const mine = !g.over && g.turn === me;
  return (
    <View style={{ gap: 12 }}>
      <Scores scores={g.scores} names={names} me={hotSeat ? -1 : me} />
      <Rows
        cols={4}
        cells={g.show.map((v: number, i: number) => (
          <Tap key={i} disabled={!mine || v !== -1} onPress={() => act({ i })} style={{ width: cell, height: cell, padding: 4 }}>
            {/* Both cards of a face are up only once they are a pair. */}
            <Hop on={v >= 0 && g.show.indexOf(v) !== g.show.lastIndexOf(v)} height={cell * 0.12}>
              <Flip value={v} style={{ flex: 1 }}>
                {(face) => (
                  <View style={[{ flex: 1, borderRadius: 10, backgroundColor: face === -1 ? C.cardHi : C.card, borderWidth: 1, borderColor: C.line }, center]}>
                    <Text style={{ fontSize: cell * 0.45, color: C.dim }}>{face === -1 ? '?' : FACES[face]}</Text>
                  </View>
                )}
              </Flip>
            </Hop>
          </Tap>
        ))}
      />
    </View>
  );
}
