import { useEffect, useRef, useState } from 'react';
import { Animated } from 'react-native';
import { useRun } from '../fx/motion';
import { T } from '../fx/timing';
import { C } from '../theme';
import { useReducedMotion } from '../ui';

// The die of the dice games, and the wait for it to land.

// True from the moment a die is thrown until it has landed. Only the next count
// is a throw: after time away several can come as one change, and a new game
// starts the count again, and neither is acted out (see follows, in dice.tsx).
export function useLanding(rolls: number) {
  const calm = useReducedMotion();
  const [last, setLast] = useState({ rolls, down: true });
  // Worked out while drawing, so that not one frame tells the result early.
  const thrown = rolls === last.rolls + 1;
  if (rolls !== last.rolls) setLast({ rolls, down: !thrown });
  useEffect(() => {
    if (last.down) return;
    const timer = setTimeout(() => setLast((l) => ({ ...l, down: true })), T.tumble);
    return () => clearTimeout(timer);
  }, [last.rolls, last.down]);
  return !calm && (thrown || (rolls === last.rolls && !last.down));
}

// While a die is in the air, what was there before it was thrown.
export function useHeld<V>(value: V, landing: boolean): V {
  const before = useRef(value);
  if (!landing) before.current = value;
  return before.current;
}

// Where on a 3 by 3 grid each face has its pips.
const FACES = [[], [4], [2, 6], [2, 4, 6], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];
const PIPS = [0, 2, 3, 4, 5, 6, 8];
const SPIN = [5, 2, 6, 3, 1, 4]; // the faces seen as it tumbles

// When it strikes the table, as parts of the tumble: the knocks of the dice
// sound (recipes.ts). It shows what it threw from the last of them.
const KNOCKS = [0, 0.1, 0.214, 0.343, 0.5, 0.686, 0.886];
const TURNED = [0, 180, 360, 450, 540, 630, 720]; // degrees, at each knock
const AWAY = [-30, -21, -14, -9, -5, -2, 0]; // px still to come, at each knock
// Down at each knock and up halfway to the next, lower every time.
const FLIGHT = [...KNOCKS.flatMap((k, i) => (i ? [(KNOCKS[i - 1] + k) / 2, k] : [k])), 1];
const HEIGHT = [0, ...[22, 16, 12, 9, 6, 4].flatMap((h) => [h, 0]), 0];
// A face stays up from its knock to the next.
const STEPS = KNOCKS.flatMap((k, i) => [k, i < KNOCKS.length - 1 ? KNOCKS[i + 1] - 0.001 : 1]);

export function Die({ dice, rolls, landing }: { dice: number; rolls: number; landing: boolean }) {
  // The count it last tumbled for: one that jumped or fell only turns the face.
  const tumbled = useRef(rolls);
  if (landing) tumbled.current = rolls;
  const t = useRun(tumbled.current, T.tumble);
  // Before the first throw the die lies still, its five spots faint.
  const far = dice ? 1 : 0;
  const faces = KNOCKS.map((_, i) => (!dice || i === KNOCKS.length - 1 ? dice : SPIN[(rolls + i) % 6]));
  const at = (inputRange: number[], outputRange: number[]) => t.interpolate({ inputRange, outputRange });
  return (
    <Animated.View
      accessible
      accessibilityLabel={landing ? 'Dice rolling' : dice ? `Dice shows ${dice}` : 'Dice not rolled yet'}
      style={{
        width: 48, height: 48, borderRadius: 12, backgroundColor: C.text,
        transform: [
          { translateX: at([...KNOCKS, 1], [...AWAY, 0].map((v) => v * far)) },
          { translateY: at(FLIGHT, HEIGHT.map((h) => -h * far)) },
          { rotate: t.interpolate({ inputRange: [...KNOCKS, 1], outputRange: [...TURNED, 720].map((v) => `${v * far}deg`) }) },
          { scale: at(FLIGHT, HEIGHT.map((h) => 1 + (h * far) / 80)) }, // nearer while in the air
        ],
      }}>
      {PIPS.map((p) => (
        <Animated.View
          key={p}
          style={{
            position: 'absolute', width: 9, height: 9, borderRadius: 5, backgroundColor: C.bg,
            left: 7.5 + (p % 3) * 12, top: 7.5 + Math.floor(p / 3) * 12,
            opacity: dice ? at(STEPS, faces.flatMap((f) => Array(2).fill(FACES[f].includes(p) ? 1 : 0))) : FACES[5].includes(p) ? 0.25 : 0,
          }}
        />
      ))}
    </Animated.View>
  );
}
