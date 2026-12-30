import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { ART, C } from '../theme';
import { useReducedMotion } from '../ui';
import { native } from './motion';

const COLOURS = [...ART, C.accent, C.violet];

// Scattered in a fixed way: each piece has its own place, drift and spin.
const PIECES = Array.from({ length: 30 }, (_, i) => ({
  left: `${(i * 37 + 3) % 97}%` as const,
  drift: ((i * 53) % 70) - 35,
  spin: ((i * 97) % 720) - 360,
  start: 0.01 + (i % 7) / 30, // never 0: iOS cannot take two stops at one moment
  colour: COLOURS[i % COLOURS.length],
  size: 6 + (i % 3) * 2,
  fall: 190 + ((i * 29) % 130),
}));

// A shower of paper over the card it is put in, once, for a win.
export function Confetti() {
  const calm = useReducedMotion();
  const t = useRef(new Animated.Value(0)).current;
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (calm) return;
    const a = Animated.timing(t, { toValue: 1, duration: 1800, easing: Easing.linear, useNativeDriver: native });
    a.start(({ finished }) => finished && setDone(true));
    return () => a.stop();
  }, [calm]);
  if (done || calm) return null;
  return (
    <View style={[StyleSheet.absoluteFill, { pointerEvents: 'none' }]}>
      {PIECES.map((p, i) => (
        <Animated.View
          key={i}
          style={{
            position: 'absolute',
            top: -10,
            left: p.left,
            width: p.size,
            height: p.size * 1.6,
            borderRadius: 2,
            backgroundColor: p.colour,
            opacity: t.interpolate({ inputRange: [0, p.start, p.start + 0.02, 0.8, 1], outputRange: [0, 0, 1, 1, 0] }),
            transform: [
              { translateY: t.interpolate({ inputRange: [0, p.start, 1], outputRange: [0, 0, p.fall] }) },
              { translateX: t.interpolate({ inputRange: [0, 1], outputRange: [0, p.drift] }) },
              { rotate: t.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${p.spin}deg`] }) },
            ],
          }}
        />
      ))}
    </View>
  );
}
