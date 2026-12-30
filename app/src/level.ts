import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Level } from './rules';

// How well the computer plays, as last chosen on this device: asked wherever a
// game against it is started, and the same answer everywhere.
export const LEVELS: [Level, string][] = [
  ['easy', 'Easy'],
  ['medium', 'Medium'],
  ['hard', 'Hard'],
];

let level: Level = 'medium';
let chosen = false; // since the app opened: what was saved no longer counts
let own = false; // the level is one the player picked, not only the usual one
const watching = new Set<() => void>();
const tell = () => watching.forEach((f) => f());
const watch = (f: () => void) => {
  watching.add(f);
  return () => {
    watching.delete(f);
  };
};

AsyncStorage.getItem('level')
  .then((v) => {
    const saved = LEVELS.find(([l]) => l === v)?.[0];
    if (!saved || chosen) return;
    level = saved;
    own = true;
    tell();
  })
  .catch(() => {});

const current = () => level;
const picked = () => (own ? level : undefined);

export function setLevel(to: Level) {
  level = to;
  chosen = own = true;
  tell();
  AsyncStorage.setItem('level', to).catch(() => {});
}

export const useLevel = () => useSyncExternalStore(watch, current, current);
// The player's own last choice, if they have made one.
export const usePickedLevel = () => useSyncExternalStore(watch, picked, picked);
