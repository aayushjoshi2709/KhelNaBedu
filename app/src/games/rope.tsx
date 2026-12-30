import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, View, type ViewStyle } from 'react-native';
import { native } from '../fx/motion';
import { T } from '../fx/timing';
import { useReducedMotion } from '../ui';

// A line in Dots & Boxes: a rope tied from one dot to the next.

export const TH = 8; // its thickness
const WOBBLE = 520; // ms it quivers once it is let go
const SAG = 11; // how far it hangs while being pulled across

// A shade darker, for every other bead of the braid.
const darker = (hex: string) =>
  `#${[1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.72).toString(16).padStart(2, '0')).join('')}`;

// A straight length of braided rope lying at `box`, running across or down.
export function Strand({ box, length, thick = TH, across, color }: { box: ViewStyle; length: number; thick?: number; across: boolean; color: string }) {
  return (
    <View style={[{ position: 'absolute', borderRadius: thick / 2, overflow: 'hidden', backgroundColor: color }, box]}>
      {Array.from({ length: Math.floor(length / 9) }, (_, i) => (
        // The twist of the strands.
        <View
          key={i}
          style={{
            position: 'absolute',
            left: across ? 4 + i * 9 : -thick / 2,
            top: across ? -thick / 2 : 4 + i * 9,
            width: across ? 2.5 : thick * 2,
            height: across ? thick * 2 : 2.5,
            backgroundColor: darker(color),
            transform: [{ rotate: '35deg' }],
          }}
        />
      ))}
    </View>
  );
}

// How a line arrives: pulled across from one dot and twanging into place, only
// twanging (it was stretched there by hand), or simply lying there.
export type Arrival = 'pull' | 'twang' | 'still';

type Props = { x: number; y: number; length: number; across: boolean; color: string; arrival: Arrival };

// From (x, y), the middle of one dot, `length` to the middle of the next:
// rightwards if across, else downwards.
export function Rope({ x, y, length, across, color, arrival }: Props) {
  const calm = useReducedMotion();
  const [moving, setMoving] = useState(arrival !== 'still');
  const pulled = T.rope / (T.rope + WOBBLE); // the part of the time spent pulling
  const from = useRef(arrival === 'twang' ? pulled : 0).current;
  const t = useRef(new Animated.Value(from)).current;
  useEffect(() => {
    if (!moving) return;
    if (calm) return setMoving(false);
    const a = Animated.timing(t, { toValue: 1, duration: (1 - from) * (T.rope + WOBBLE), easing: Easing.linear, useNativeDriver: native });
    a.start(({ finished }) => finished && setMoving(false));
    return () => a.stop();
  }, [calm]);

  if (!moving) {
    const box = across ? { left: x, top: y - TH / 2, width: length, height: TH } : { left: x - TH / 2, top: y, width: TH, height: length };
    return <Strand box={box} length={length} across={across} color={color} />;
  }

  // The moving rope is a string of beads, each following the curve of the whole.
  const times = Array.from({ length: 49 }, (_, k) => k / 48);
  const reach = (s: number) => (s >= pulled ? 1 : 1 - (1 - s / pulled) ** 2); // how far along it is
  // How far the point u of the way along hangs from the straight line at time s:
  // sagging while pulled across, then quivering to rest.
  const hang = (s: number, u: number) => {
    if (s < pulled) {
      const r = reach(s);
      return u <= r && r > 0 ? SAG * r * Math.sin((Math.PI * u) / r) : 0;
    }
    const q = (s - pulled) / (1 - pulled);
    return SAG * Math.exp(-3 * q) * (1 - q) * Math.cos(q * 7 * Math.PI) * Math.sin(Math.PI * u);
  };
  const along = (v: Animated.AnimatedInterpolation<number>) => (across ? { translateX: v } : { translateY: v });
  const aside = (u: number) => {
    const v = t.interpolate({ inputRange: times, outputRange: times.map((s) => hang(s, u)) });
    return across ? { translateY: v } : { translateX: v };
  };
  const beads = Math.max(12, Math.ceil(length / (TH * 0.6)));
  const at = (u: number, size: number) => ({
    position: 'absolute' as const,
    left: (across ? x + u * length : x) - size / 2,
    top: (across ? y : y + u * length) - size / 2,
    width: size,
    height: size,
    borderRadius: size / 2,
  });
  return (
    <>
      {Array.from({ length: beads + 1 }, (_, i) => {
        const u = i / beads;
        return (
          <Animated.View
            key={i}
            style={[
              at(u, TH),
              { backgroundColor: i % 2 ? darker(color) : color },
              { opacity: t.interpolate({ inputRange: times, outputRange: times.map((s) => (reach(s) >= u - 0.001 ? 1 : 0)) }) },
              { transform: [aside(u)] },
            ]}
          />
        );
      })}
      {/* The end being pulled: a knot that travels to the far dot. */}
      <Animated.View
        style={[
          at(0, TH + 5),
          { backgroundColor: color },
          { transform: [along(t.interpolate({ inputRange: times, outputRange: times.map((s) => reach(s) * length) }))] },
        ]}
      />
    </>
  );
}
