import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing } from 'react-native';
import { native, useRun } from '../fx/motion';
import { useReducedMotion } from '../ui';

// A piece on a board. When its place changes it travels there, stop by stop,
// instead of just turning up.

export type Spot = { x: number; y: number; d: number; o?: number }; // centre and size in board squares; how solid
export type Stop = Spot & { at: number }; // ms after the change
export type Route = (from: Spot) => Stop[] | null; // from where it rested to where it does now; null: just be there

const HURRY = 100; // ms. Every route lasts longer than this.

const mix = (a: Spot, b: Spot, u: number): Spot => ({
  x: a.x + (b.x - a.x) * u,
  y: a.y + (b.y - a.y) * u,
  d: a.d + (b.d - a.d) * u,
  o: (a.o ?? 1) + ((b.o ?? 1) - (a.o ?? 1)) * u,
});

// The stops of one leap from a to b, setting off at `at`: up, over and down,
// looking bigger the higher it is.
export const leap = (a: Spot, b: Spot, at: number, ms: number, high: number): Stop[] => {
  const rise = Math.max(0, Math.min(high, (a.y + b.y) / 2 - 0.4)); // not out over the top of the board
  return [0.25, 0.5, 0.75, 1].map((u) => {
    const up = 4 * u * (1 - u);
    const p = mix(a, b, u);
    return { ...p, y: p.y - rise * up, d: p.d * (1 + Math.min(0.6, high / 2) * up), at: at + u * ms };
  });
};

// The game as it stood before the last change to it.
export function useWas<V>(g: V): V | null {
  const [seen, setSeen] = useState<{ g: V; was: V | null }>({ g, was: null });
  if (seen.g !== g) setSeen({ g, was: seen.g });
  return seen.g === g ? seen.was : seen.g;
}

type Trip = { place: string; to: Spot; stops: Stop[]; ms: number; n: number; began: number; top: boolean };

const still = (place: string, to: Spot, n: number): Trip => ({ place, to, stops: [{ ...to, at: 0 }, { ...to, at: 1 }], ms: 0, n, began: 0, top: false });

// Where a trip has got to.
function reached({ to, stops, ms, began }: Trip): Spot {
  const now = Date.now() - began;
  if (now >= ms) return to;
  const i = stops.findIndex((s) => s.at > now);
  return mix(stops[i - 1], stops[i], (now - stops[i - 1].at) / (stops[i].at - stops[i - 1].at));
}

function plan(old: Trip, place: string, to: Spot, via: Route | null, top: boolean): Trip {
  let stops = via?.(old.to);
  if (!stops) return still(place, to, old.n + 1);
  const here = reached(old);
  // Overtaken on the way: it hurries to where it was going and carries on.
  if (here !== old.to) stops = [{ ...here, at: 0 }, { ...old.to, at: HURRY }, ...stops.filter((s) => s.at > HURRY)];
  return { place, to, stops, ms: stops[stops.length - 1].at, n: old.n + 1, began: Date.now(), top };
}

// 0 to 1, over and over, while on.
function useBeat(on: boolean) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!on) return;
    const a = Animated.loop(Animated.timing(v, { toValue: 1, duration: 900, easing: Easing.linear, useNativeDriver: native }));
    a.start();
    return () => {
      a.stop();
      v.setValue(0);
    };
  }, [on]);
  return v;
}

type Props = {
  place: string; // changes exactly when the piece has to move
  to: Spot; // where it rests
  unit: number; // px to a board square
  via: Route;
  top?: boolean; // passes over the others on the way
  z?: number;
  lit?: boolean; // can be moved: stands bigger, and breathes
  children: ReactNode;
};

export function Piece({ place, to, unit, via, top = false, z = 1, lit = false, children }: Props) {
  const calm = useReducedMotion();
  const [trip, setTrip] = useState(() => still(place, to, 0));
  if (trip.place !== place) setTrip(plan(trip, place, to, calm ? null : via, top));
  const t = useRun(trip.n, trip.ms);
  // Once there, it lies among the others again.
  useEffect(() => {
    if (!trip.top) return;
    const timer = setTimeout(() => setTrip((now) => ({ ...now, top: false })), trip.ms);
    return () => clearTimeout(timer);
  }, [trip.n]);
  const beat = useBeat(lit && !calm);
  const end = trip.stops[trip.stops.length - 1];
  // Of two stops at the same moment only the later one: iOS, moving things by
  // itself, divides by the time between one stop and the next.
  const stops = trip.stops.filter((s, i) => s.at !== trip.stops[i + 1]?.at);
  const along = (of: (s: Stop) => number) => t.interpolate({ inputRange: stops.map((s) => s.at / end.at), outputRange: stops.map(of) });
  return (
    <Animated.View
      hitSlop={6}
      style={{
        position: 'absolute', left: (to.x - to.d / 2) * unit, top: (to.y - to.d / 2) * unit, width: to.d * unit, height: to.d * unit,
        zIndex: trip.top ? 10 : z,
        opacity: along((s) => s.o ?? 1),
        transform: [
          // How far it still is from where it rests.
          { translateX: along((s) => (s.x - end.x) * unit) },
          { translateY: along((s) => (s.y - end.y) * unit) },
          { scale: along((s) => s.d / end.d) },
          { scale: lit ? 1.4 : 1 },
          { scale: beat.interpolate({ inputRange: [0, 0.25, 0.75, 1], outputRange: [1, 1.08, 0.94, 1] }) },
        ],
      }}>
      {children}
    </Animated.View>
  );
}
