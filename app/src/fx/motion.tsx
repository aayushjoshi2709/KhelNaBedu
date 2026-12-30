// The small movements the games share. Everything here ends where it would have
// been without moving, and does not move at all for someone who has asked their
// device for less of it.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Platform, type StyleProp, type ViewStyle } from 'react-native';
import { useReducedMotion } from '../ui';
import { T } from './timing';

// The web has no native driver, and warns if asked for one.
export const native = Platform.OS !== 'web';

type Run = { delay?: number; easing?: (v: number) => number; mount?: boolean };

// A value that goes from 0 to 1 each time `key` changes, and rests at 1. With
// mount, it also does so as the thing first appears.
export function useRun(key: unknown, ms: number, { delay = 0, easing = Easing.linear, mount }: Run = {}) {
  const calm = useReducedMotion();
  const t = useRef(new Animated.Value(mount ? 0 : 1)).current;
  const last = useRef<{ key: unknown } | null>(mount ? null : { key });
  // Before the screen is painted, or the new state would flash first.
  useLayoutEffect(() => {
    if (last.current && Object.is(last.current.key, key)) return;
    last.current = { key };
    if (calm) return t.setValue(1);
    t.setValue(0);
    const a = Animated.timing(t, { toValue: 1, duration: ms, delay, easing, useNativeDriver: native });
    a.start();
    return () => {
      a.stop();
      t.setValue(1);
    };
  }, [key, calm]);
  return t;
}

type BoxProps = { children?: ReactNode; style?: StyleProp<ViewStyle> };

// Appears small, grows a little past its size and settles.
export function Pop({ k, delay, mount, children, style }: BoxProps & { k: unknown; delay?: number; mount?: boolean }) {
  const t = useRun(k, 320, { delay, mount, easing: Easing.out(Easing.back(2.4)) });
  return (
    <Animated.View
      style={[
        style,
        {
          opacity: t.interpolate({ inputRange: [0, 0.05, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' }),
          transform: [{ scale: t.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) }],
        },
      ]}>
      {children}
    </Animated.View>
  );
}

// A shake of the head, each time `k` changes while `on`.
export function Shake({ k, on = true, children, style }: BoxProps & { k: unknown; on?: boolean }) {
  const t = useRun(on ? k : 'still', 420);
  return (
    <Animated.View
      style={[style, on && { transform: [{ translateX: t.interpolate({ inputRange: [0, 0.15, 0.35, 0.55, 0.75, 0.9, 1], outputRange: [0, -9, 8, -6, 4, -2, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
}

type EnterProps = BoxProps & { k: unknown; delay?: number; dx?: number; dy?: number; turn?: number; mount?: boolean; ms?: number };

// Arrives from dx, dy away, turned `turn` degrees, and comes to rest in place.
export function Enter({ k, delay, dx = 0, dy = 0, turn = 0, mount, ms = 300, children, style }: EnterProps) {
  const t = useRun(k, ms, { delay, mount, easing: Easing.out(Easing.cubic) });
  return (
    <Animated.View
      style={[
        style,
        {
          // Never quite nothing: iOS does not let a fully clear view be tapped,
          // and a quiz answer can be tapped while it is still arriving.
          opacity: t.interpolate({ inputRange: [0, 1], outputRange: [0.02, 1] }),
          transform: [
            { translateX: t.interpolate({ inputRange: [0, 1], outputRange: [dx, 0] }) },
            { translateY: t.interpolate({ inputRange: [0, 1], outputRange: [dy, 0] }) },
            { rotate: t.interpolate({ inputRange: [0, 1], outputRange: [`${turn}deg`, '0deg'] }) },
          ],
        },
      ]}>
      {children}
    </Animated.View>
  );
}

// Turns over like a card: narrows to its edge, shows the new face and widens.
// children draws a face for a value.
export function Flip<V>({ value, delay = 0, children, style }: { value: V; delay?: number; children: (v: V) => ReactNode; style?: StyleProp<ViewStyle> }) {
  const calm = useReducedMotion();
  const [shown, setShown] = useState(value);
  const s = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (Object.is(shown, value)) return s.setValue(1);
    if (calm) return setShown(value);
    const half = { duration: T.flip / 2, useNativeDriver: native };
    const a = Animated.timing(s, { toValue: 0, delay, easing: Easing.in(Easing.quad), ...half });
    a.start(({ finished }) => {
      if (!finished) return;
      setShown(value);
      Animated.timing(s, { toValue: 1, easing: Easing.out(Easing.quad), ...half }).start();
    });
    return () => a.stop();
  }, [value, calm]);
  return <Animated.View style={[style, { transform: [{ scaleX: s }] }]}>{children(calm ? value : shown)}</Animated.View>;
}
