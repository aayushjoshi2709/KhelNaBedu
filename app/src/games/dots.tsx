import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, PanResponder, Platform, StyleSheet, View, type GestureResponderHandlers, type ViewStyle } from 'react-native';
import { native, Pop } from '../fx/motion';
import { hush, sfx } from '../fx/sound';
import { T } from '../fx/timing';
import { MAX_BOARD } from '../layout';
import { Text } from '../text';
import { C, SEAT } from '../theme';
import { Tap, useReducedMotion } from '../ui';
import { Rope, Strand, TH } from './rope';
import { Scores, type GameProps } from './shared';

// Dots & Boxes. A line is a rope: take hold of it at a dot, stretch it to the
// next one and drop it there, or just tap between the two.

const N = 4; // boxes along each side
const DOT = 12;
const PAD = 12; // room to take hold of the dots at the edge
const center = { alignItems: 'center', justifyContent: 'center' } as const;
const webGrip = Platform.OS === 'web' ? ({ cursor: 'grab', userSelect: 'none', touchAction: 'none' } as unknown as ViewStyle) : null;
// Taps pass through it to the lines below; the grips on it take their own. (In a
// stylesheet: the web ignores this value given inline.)
const styles = StyleSheet.create({ hand: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, pointerEvents: 'box-none' } });

type Kind = 'h' | 'v';
type Point = [number, number];

// Whether the one playing has tied a rope by hand yet, to stop saying how.
let taught = false;

// The dots a rope from dot k could still be tied to, and the line it would be.
function freeFrom(g: any, k: number) {
  const c = k % (N + 1);
  const r = Math.floor(k / (N + 1));
  const links: { to: number; kind: Kind; i: number }[] = [];
  if (c < N) links.push({ to: k + 1, kind: 'h', i: r * N + c });
  if (c > 0) links.push({ to: k - 1, kind: 'h', i: r * N + c - 1 });
  if (r < N) links.push({ to: k + N + 1, kind: 'v', i: r * (N + 1) + c });
  if (r > 0) links.push({ to: k - N - 1, kind: 'v', i: (r - 1) * (N + 1) + c });
  return links.filter((l) => !g[l.kind][l.i]);
}

export function Dots({ g, me, names, act, width, hotSeat, onHold }: GameProps) {
  const cell = (Math.min(width, MAX_BOARD) - 2 * PAD - DOT * (N + 1)) / N;
  const step = cell + DOT; // from the middle of one dot to the next
  const mine = !g.over && g.turn === me;
  // Lines on the board as it comes into view lie still. One drawn after that is
  // pulled across, or only twangs if it was stretched there by hand.
  const had = useRef<Set<string>>(null);
  had.current ??= new Set(['h', 'v'].flatMap((k) => (g[k] as number[]).flatMap((v, i) => (v ? [`${k}${i}`] : []))));
  const byHand = useRef(new Set<string>());
  const shown = useRef(new Set<string>());
  const ropes: ReactNode[] = [];
  const line = (kind: Kind, i: number, col: number, row: number) => {
    const owner = g[kind][i];
    const key = `${kind}${i}`;
    if (!owner) {
      had.current!.delete(key);
      if (shown.current.delete(key)) byHand.current.delete(key); // a new game
    } else {
      shown.current.add(key);
      const arrival = had.current!.has(key) ? 'still' : byHand.current.has(key) ? 'twang' : 'pull';
      ropes.push(<Rope key={key} x={col * step + DOT / 2} y={row * step + DOT / 2} length={step} across={kind === 'h'} color={SEAT[owner - 1]} arrival={arrival} />);
    }
    return (
      <Tap
        key={key}
        accessibilityLabel={`Line ${kind === 'h' ? 'across' : 'down'}, row ${row + 1}, place ${col + 1}${owner ? ', drawn' : ''}`}
        hitSlop={8}
        disabled={!mine || owner !== 0}
        onPress={() => {
          sfx('grab');
          act({ k: kind, i });
        }}
        style={{
          width: kind === 'h' ? cell : DOT, height: kind === 'h' ? DOT : cell, borderRadius: 4,
          backgroundColor: owner ? 'transparent' : mine ? C.line : C.card,
        }}
      />
    );
  };
  const dotView = (k: string) => <View key={k} style={{ width: DOT, height: DOT }} />;
  const rows = [];
  for (let r = 0; r <= N; r++) {
    const top = [];
    for (let c = 0; c < N; c++) top.push(dotView(`d${r}${c}`), line('h', r * N + c, c, r));
    top.push(dotView(`d${r}e`));
    rows.push(<View key={`h${r}`} style={{ flexDirection: 'row' }}>{top}</View>);
    if (r === N) break;
    const mid = [];
    for (let c = 0; c < N; c++) {
      const owner = g.boxes[r * N + c];
      mid.push(
        line('v', r * (N + 1) + c, c, r),
        <View key={`b${r}${c}`} style={{ width: cell, height: cell }}>
          {/* A box fills once the rope that closed it has arrived. */}
          <Pop k={owner} delay={T.rope} style={[{ flex: 1, margin: 2, borderRadius: 8, backgroundColor: owner ? SEAT[owner - 1] + '55' : 'transparent' }, center]}>
            {!!owner && <Text style={{ color: C.text, fontWeight: '800' }}>{hotSeat ? owner : names[owner - 1]?.[0]?.toUpperCase()}</Text>}
          </Pop>
        </View>,
      );
    }
    mid.push(line('v', r * (N + 1) + N, N, r));
    rows.push(<View key={`v${r}`} style={{ flexDirection: 'row' }}>{mid}</View>);
  }
  const drawn = [...g.h, ...g.v].filter(Boolean).length;
  return (
    <View style={{ gap: 12 }}>
      <Scores scores={g.scores} names={names} me={hotSeat ? -1 : me} />
      <View style={{ alignSelf: 'center', padding: PAD }}>
        <View>
          {rows}
          {/* The ropes lie over the board, tied to the pegs. */}
          <View style={[StyleSheet.absoluteFill, { pointerEvents: 'none' }]}>
            {ropes}
            {Array.from({ length: (N + 1) ** 2 }, (_, k) => (
              <View
                key={k}
                style={{ position: 'absolute', left: (k % (N + 1)) * step, top: Math.floor(k / (N + 1)) * step, width: DOT, height: DOT, borderRadius: DOT, backgroundColor: C.text }}
              />
            ))}
          </View>
          <Hand
            g={g}
            step={step}
            mine={mine}
            color={SEAT[Math.max(0, g.turn) % SEAT.length]}
            onTie={(kind, i) => {
              taught = true;
              byHand.current.add(`${kind}${i}`);
              act({ k: kind, i });
            }}
            onTap={(kind, i) => act({ k: kind, i })}
            onLost={(kind, i) => byHand.current.delete(`${kind}${i}`)}
            // On iOS the page scrolls along with the finger unless told not
            // to; Android and the web leave it be by themselves.
            onHold={Platform.OS === 'ios' ? onHold : undefined}
          />
        </View>
      </View>
      {mine && !taught && drawn < 6 && <Text style={{ color: C.dim, textAlign: 'center', fontSize: 13 }}>Drag from one dot to the next</Text>}
    </View>
  );
}

type Held = { from: number; x: number; y: number; to: number | null };
type Drag = { from: number; ox: number; oy: number; x: number; y: number; to: number | null; moved: number; notch: number; creaked: number };
type HandProps = {
  g: any;
  step: number;
  mine: boolean;
  color: string;
  onTie: (kind: Kind, i: number) => void;
  onTap: (kind: Kind, i: number) => void;
  onLost: (kind: Kind, i: number) => void;
  onHold?: (held: boolean) => void;
};

const spot = (k: number, step: number): Point => [(k % (N + 1)) * step + DOT / 2, Math.floor(k / (N + 1)) * step + DOT / 2];
const grip = (step: number) => Math.min(step * 0.62, 48);

// The dot the rope would be tied to if dropped at (x, y): the neighbour that way,
// once it has been drawn out far enough towards it.
function aim(g: any, step: number, from: number, x: number, y: number) {
  const [x0, y0] = spot(from, step);
  const dx = x - x0;
  const dy = y - y0;
  const far = Math.hypot(dx, dy);
  if (far < step * 0.5 || far > step * 1.7 || Math.min(Math.abs(dx), Math.abs(dy)) > 0.7 * Math.max(Math.abs(dx), Math.abs(dy))) return null;
  const want = Math.abs(dx) > Math.abs(dy) ? from + Math.sign(dx) : from + Math.sign(dy) * (N + 1);
  return freeFrom(g, from).some((l) => l.to === want) ? want : null;
}

// Where the end of the rope is while the finger is at (x, y): past its reach it
// gives less and less.
function endAt(step: number, a: Point, x: number, y: number): Point {
  const dx = x - a[0];
  const dy = y - a[1];
  const far = Math.hypot(dx, dy);
  if (far <= step) return [x, y];
  const reach = Math.min(step * 1.5, step + (far - step) * 0.35);
  return [a[0] + (dx * reach) / far, a[1] + (dy * reach) / far];
}

// The rope in the player's hand: a grip over each dot that still has a free line,
// the rope from the dot taken hold of to the finger, and the one just let go.
function Hand({ g, step, mine, color, onTie, onTap, onLost, onHold }: HandProps) {
  const [held, setHeld] = useState<Held | null>(null);
  const [slipped, setSlipped] = useState<{ a: Point; b: Point; n: number } | null>(null);
  // Dropped on a dot, and shown there until the board has it.
  const [tied, setTied] = useState<{ kind: Kind; i: number; a: Point; b: Point } | null>(null);
  const drag = useRef<Drag | null>(null);
  const latest = useRef({ g, step, mine, onTie, onTap, onLost, onHold });
  latest.current = { g, step, mine, onTie, onTap, onLost, onHold };
  // The board can go while a rope is in the hand (the table ends the game).
  useEffect(() => () => latest.current.onHold?.(false), []);

  const start = (k: number, lx: number, ly: number) => {
    const { step } = latest.current;
    const half = grip(step) / 2;
    const off = (v: number) => (Number.isFinite(v) ? Math.max(-half, Math.min(half, v - half)) : 0);
    const [x0, y0] = spot(k, step);
    drag.current = { from: k, ox: off(lx), oy: off(ly), x: x0 + off(lx), y: y0 + off(ly), to: null, moved: 0, notch: 0, creaked: 0 };
    latest.current.onHold?.(true);
    sfx('grab');
    setSlipped(null);
    setHeld({ from: k, x: drag.current.x, y: drag.current.y, to: null });
  };

  const move = (dx: number, dy: number) => {
    const d = drag.current;
    if (!d) return;
    const { g, step } = latest.current;
    const [x0, y0] = spot(d.from, step);
    d.x = x0 + d.ox + dx;
    d.y = y0 + d.oy + dy;
    d.moved = Math.max(d.moved, Math.hypot(dx, dy));
    const to = aim(g, step, d.from, d.x, d.y);
    if (to !== null && to !== d.to) sfx('grab'); // it has reached a dot it can be tied to
    d.to = to;
    // It creaks each time it is drawn out a notch further, higher the tauter.
    const length = Math.min(Math.hypot(d.x - x0, d.y - y0), step * 1.5);
    const notch = Math.floor(length / (step / 6));
    if (notch > d.notch && Date.now() - d.creaked >= 70) {
      sfx(length < step * 0.45 ? 'creak1' : length < step * 0.8 ? 'creak2' : 'creak3');
      d.creaked = Date.now();
    }
    d.notch = notch;
    setHeld({ from: d.from, x: d.x, y: d.y, to });
  };

  const drop = (cancelled: boolean) => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    setHeld(null);
    latest.current.onHold?.(false);
    const { g, step, mine, onTie, onTap } = latest.current;
    // A tap that happened to land on a grip, over the end of a line, still draws
    // that line.
    if (!cancelled && mine && d.moved < 8 && Math.hypot(d.ox, d.oy) > DOT) {
      const want = Math.abs(d.ox) > Math.abs(d.oy) ? d.from + Math.sign(d.ox) : d.from + Math.sign(d.oy) * (N + 1);
      const under = freeFrom(g, d.from).find((l) => l.to === want);
      if (under) return onTap(under.kind, under.i);
    }
    const a = spot(d.from, step);
    const link = !cancelled && mine && d.to !== null ? freeFrom(g, d.from).find((l) => l.to === d.to) : undefined;
    if (link) {
      hush('rope'); // tied by hand: a click and a ring, not the sound of it being pulled across
      sfx('snap');
      setTied({ kind: link.kind, i: link.i, a, b: spot(link.to, step) });
      onTie(link.kind, link.i);
    } else {
      const b = endAt(step, a, d.x, d.y);
      if (d.moved >= 8 && Math.hypot(b[0] - a[0], b[1] - a[1]) > DOT) {
        sfx('letgo');
        setSlipped({ a, b, n: Date.now() });
      }
    }
  };

  // The turn can pass while the rope is in the hand (the game ends, say).
  useEffect(() => {
    if (mine || !drag.current) return;
    drag.current = null;
    setHeld(null);
    latest.current.onHold?.(false);
  }, [mine]);
  // The board has the line, or the table never took it: stop showing our own.
  useEffect(() => {
    if (tied && g[tied.kind][tied.i]) setTied(null);
  }, [g, tied]);
  useEffect(() => {
    if (!tied) return;
    const t = setTimeout(() => {
      setTied(null);
      setSlipped({ a: tied.a, b: tied.b, n: Date.now() });
      latest.current.onLost(tied.kind, tied.i);
    }, 2500);
    return () => clearTimeout(t);
  }, [tied]);

  const pans = useRef(new Map<number, GestureResponderHandlers>());
  const pan = (k: number) => {
    let handlers = pans.current.get(k);
    if (!handlers) {
      handlers = PanResponder.create({
        onStartShouldSetPanResponder: () => latest.current.mine && !drag.current,
        onPanResponderGrant: (e) => start(k, e.nativeEvent.locationX, e.nativeEvent.locationY),
        onPanResponderMove: (_, s) => move(s.dx, s.dy),
        onPanResponderRelease: () => drop(false),
        onPanResponderTerminate: () => drop(true),
        // The page must not scroll away with the rope.
        onPanResponderTerminationRequest: () => false,
        onShouldBlockNativeResponder: () => true,
      }).panHandlers;
      pans.current.set(k, handlers);
    }
    return handlers;
  };

  const size = grip(step);
  const ring = ([x, y]: Point, d: number, border: string) => ({
    position: 'absolute' as const, left: x - d / 2, top: y - d / 2, width: d, height: d, borderRadius: d / 2, borderWidth: 2, borderColor: border,
  });
  return (
    <View style={styles.hand}>
      <View style={[StyleSheet.absoluteFill, { pointerEvents: 'none' }]}>
        {tied && !g[tied.kind][tied.i] && <Pulled a={tied.a} b={tied.b} step={step} color={color} />}
        {slipped && <SlipBack key={slipped.n} a={slipped.a} b={slipped.b} color={color} onDone={() => setSlipped(null)} />}
        {held && (
          <>
            {freeFrom(g, held.from).map((l) => (
              <View key={l.to} style={ring(spot(l.to, step), held.to === l.to ? 28 : 22, held.to === l.to ? color : C.dim)} />
            ))}
            <View style={ring(spot(held.from, step), 24, color)} />
            <Pulled
              a={spot(held.from, step)}
              b={held.to !== null ? spot(held.to, step) : endAt(step, spot(held.from, step), held.x, held.y)}
              step={step}
              color={color}
            />
          </>
        )}
      </View>
      {mine &&
        Array.from({ length: (N + 1) ** 2 }, (_, k) => {
          if (!freeFrom(g, k).length) return null;
          const [x, y] = spot(k, step);
          return (
            <View
              key={k}
              {...pan(k)}
              aria-hidden
              importantForAccessibility="no"
              style={[{ position: 'absolute', left: x - size / 2, top: y - size / 2, width: size, height: size, borderRadius: size / 2 }, webGrip]}
            />
          );
        })}
    </View>
  );
}

// The box a rope from a to b lies in, turned to run that way.
function between(a: Point, b: Point, thick: number) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const length = Math.hypot(dx, dy);
  return { length, angle: `${Math.atan2(dy, dx)}rad`, left: (a[0] + b[0]) / 2 - length / 2, top: (a[1] + b[1]) / 2 - thick / 2 };
}

// A rope being stretched: thinner the further it is drawn out, a knot at its end.
function Pulled({ a, b, step, color }: { a: Point; b: Point; step: number; color: string }) {
  const thick = TH * Math.min(1.1, Math.max(0.65, 1.15 - (0.35 * Math.hypot(b[0] - a[0], b[1] - a[1])) / step));
  const { length, angle, left, top } = between(a, b, thick);
  const knot = TH + 5;
  return (
    <>
      <Strand box={{ left, top, width: length, height: thick, transform: [{ rotate: angle }] }} length={length} thick={thick} across color={color} />
      <View style={{ position: 'absolute', left: b[0] - knot / 2, top: b[1] - knot / 2, width: knot, height: knot, borderRadius: knot / 2, backgroundColor: color }} />
    </>
  );
}

// Let go without being tied: it slips back to the dot it was taken from.
function SlipBack({ a, b, color, onDone }: { a: Point; b: Point; color: string; onDone: () => void }) {
  const calm = useReducedMotion();
  const t = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (calm) return onDone();
    const run = Animated.timing(t, { toValue: 0, duration: 180, easing: Easing.in(Easing.quad), useNativeDriver: native });
    run.start(({ finished }) => finished && onDone());
    return () => run.stop();
  }, [calm]);
  const { length, angle, left, top } = between(a, b, TH);
  return (
    <Animated.View
      style={{
        position: 'absolute', left, top, width: length, height: TH,
        // Shortened from the far end: moved back along itself as it shrinks.
        transform: [
          { rotate: angle },
          { translateX: t.interpolate({ inputRange: [0, 1], outputRange: [-length / 2, 0] }) },
          { scaleX: t.interpolate({ inputRange: [0, 1], outputRange: [0.001, 1] }) },
        ],
      }}>
      <Strand box={{ left: 0, top: 0, width: length, height: TH }} length={length} across color={color} />
    </Animated.View>
  );
}
