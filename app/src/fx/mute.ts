import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Whether the games are silenced on this device.
let off = false;
const watching = new Set<() => void>();
const tell = () => watching.forEach((f) => f());
const watch = (f: () => void) => {
  watching.add(f);
  return () => {
    watching.delete(f);
  };
};

AsyncStorage.getItem('sound')
  .then((v) => {
    off = v === 'off';
    tell();
  })
  .catch(() => {});

export const soundOff = () => off;

export function setSoundOff(to: boolean) {
  off = to;
  tell();
  AsyncStorage.setItem('sound', to ? 'off' : 'on').catch(() => {});
}

export const useSoundOff = () => useSyncExternalStore(watch, soundOff, soundOff);
