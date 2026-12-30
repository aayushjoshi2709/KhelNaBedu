import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { ART, C, FACE } from '../theme';

// The ladders and snakes on the board of Snakes & Ladders, drawn with rounded
// bars. Everything is measured in squares from the board's top left.

type XY = { x: number; y: number };
type Bar = XY & { w: number; h: number; turn: number; color: string }; // x, y: its middle

// The middle of square n. The numbers run left and right by turns, from the bottom.
export function centre(n: number): XY {
  const row = Math.floor((n - 1) / 10);
  const col = (n - 1) % 10;
  return { x: (row % 2 ? 9 - col : col) + 0.5, y: 9.5 - row };
}

// A point on the wavy line of a snake, from its head (u = 0) to its tail (u = 1).
export function snakeAt(head: XY, tail: XY, u: number): XY {
  const dx = tail.x - head.x;
  const dy = tail.y - head.y;
  const length = Math.hypot(dx, dy);
  const waves = Math.max(1, Math.round(length / 2.2));
  const aside = (0.3 * Math.sin(u * waves * 2 * Math.PI) * Math.min(1, 3 * u, 3 * (1 - u))) / length;
  return { x: head.x + dx * u - dy * aside, y: head.y + dy * u + dx * aside };
}

// A bar with round ends from a to b.
const bar = (a: XY, b: XY, h: number, color: string): Bar => ({
  x: (a.x + b.x) / 2,
  y: (a.y + b.y) / 2,
  w: Math.hypot(b.x - a.x, b.y - a.y) + h,
  h,
  turn: Math.atan2(b.y - a.y, b.x - a.x),
  color,
});

// `on` along the way the unit points, `side` across it.
const off = (p: XY, way: XY, on: number, side = 0): XY => ({ x: p.x + way.x * on - way.y * side, y: p.y + way.y * on + way.x * side });
const unit = (a: XY, b: XY): XY => {
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  return { x: (b.x - a.x) / length, y: (b.y - a.y) / length };
};

function ladder(foot: XY, top: XY): Bar[] {
  const way = unit(foot, top);
  const length = Math.hypot(top.x - foot.x, top.y - foot.y);
  const rungs = Math.round(length / 0.34);
  return [
    ...Array.from({ length: rungs }, (_, i) => {
      const at = off(foot, way, ((i + 0.5) * length) / rungs);
      return bar(off(at, way, 0, -0.18), off(at, way, 0, 0.18), 0.07, C.accentEdge);
    }),
    ...[-0.18, 0.18].map((side) => bar(off(foot, way, -0.12, side), off(top, way, 0.12, side), 0.09, C.accentEdge)),
  ];
}

// The skins snakes come in: a colour and its bands.
const SKINS = [[ART[5], FACE[5]], [ART[2], FACE[2]], [ART[4], FACE[4]], [ART[3], FACE[3]]];

function snake(head: XY, tail: XY, [skin, band]: string[]): Bar[] {
  const parts = Math.ceil(Math.hypot(tail.x - head.x, tail.y - head.y) / 0.16);
  const line = Array.from({ length: parts + 1 }, (_, i) => snakeAt(head, tail, i / parts));
  // From the tail up, so that each part lies on the thinner one behind it.
  const body = Array.from({ length: parts }, (_, i) => parts - 1 - i).map((i) =>
    bar(line[i], line[i + 1], 0.36 - (0.28 * i) / parts, i % 4 === 2 ? band : skin),
  );
  const way = unit(line[1], head); // where it is looking
  const eyes = [-0.1, 0.1].flatMap((side) => [
    bar(off(head, way, 0.06, side), off(head, way, 0.06, side), 0.15, C.text),
    bar(off(head, way, 0.09, side), off(head, way, 0.09, side), 0.08, C.bg),
  ]);
  return [bar(off(head, way, 0.24), off(head, way, 0.42), 0.05, C.bad), ...body, bar(off(head, way, -0.06), off(head, way, 0.08), 0.42, skin), ...eyes];
}

// Every bar of the board's ladders and snakes, the snakes on top.
export function bars(jumps: Record<string, number>): Bar[] {
  const all = Object.entries(jumps).map(([from, to]) => [Number(from), to]);
  return [
    ...all.filter(([from, to]) => to > from).flatMap(([from, to]) => ladder(centre(from), centre(to))),
    ...all.filter(([from, to]) => to < from).flatMap(([from, to], i) => snake(centre(from), centre(to), SKINS[i % SKINS.length])),
  ];
}

// cell: px to a square. Drawn once: the jumps arrive anew with every move, the same.
export const Ladders = memo(
  function Ladders({ jumps, cell }: { jumps: Record<string, number>; cell: number }) {
    return (
      <View style={[StyleSheet.absoluteFill, { pointerEvents: 'none' }]}>
        {bars(jumps).map((b, i) => (
          <View
            key={i}
            style={{
              position: 'absolute', left: (b.x - b.w / 2) * cell, top: (b.y - b.h / 2) * cell, width: b.w * cell, height: b.h * cell,
              borderRadius: (b.h * cell) / 2, backgroundColor: b.color, transform: [{ rotate: `${b.turn}rad` }],
            }}
          />
        ))}
      </View>
    );
  },
  (a, b) => a.cell === b.cell && String(Object.entries(a.jumps)) === String(Object.entries(b.jumps)),
);
