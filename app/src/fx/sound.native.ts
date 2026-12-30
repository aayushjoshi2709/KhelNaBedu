// The phone apps play the sounds from files (npm run sounds renders them from
// recipes.ts): Android through a small player of its own (modules/game-sounds),
// iOS through expo-audio. The web makes them as it goes. A few moments are felt
// on Android too.
import type { AudioPlayer } from 'expo-audio';
import { requireOptionalNativeModule } from 'expo';
import { AppState, Platform, Vibration } from 'react-native';
import pool from '../../modules/game-sounds';
import { FILES } from './files';
import { soundOff } from './mute';
import type { SoundName } from './recipes';

// iOS only. An app built before expo-audio was added has nothing to play with.
const audio: typeof import('expo-audio') | null = Platform.OS === 'ios' && requireOptionalNativeModule('ExpoAudio') ? require('expo-audio') : null;

const BUZZ: Partial<Record<SoundName, number>> = { grab: 8, snap: 18, dice: 20, drop: 15, rope: 12, strike: 25, claim: 30, win: 60 };

// One player for each sound lately used; the least recently heard make way,
// since a phone has only so many to give.
const players = new Map<SoundName, AudioPlayer>();
const KEPT = 10;

function player(name: SoundName) {
  let p = players.get(name);
  if (p) players.delete(name);
  // Letting go of the audio after a sound would cut a voice chat off, so it is
  // kept.
  p ??= audio!.createAudioPlayer(FILES[name]!, { keepAudioSessionActive: true });
  players.set(name, p); // the newest last
  if (players.size > KEPT) {
    const [oldest, gone] = players.entries().next().value!;
    players.delete(oldest);
    gone.release(); // remove() alone would leave it loaded
  }
  return p;
}

// iOS: the games' sounds mix with whatever else is playing and go quiet with the
// ringer switch. A voice chat replaces that setting, and would leave the sounds
// coming from the earpiece after it, so it is set again once voice is off.
function mixIn() {
  audio?.setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }).catch(() => {});
}
mixIn();

let calls = 0;
let back: ReturnType<typeof setTimeout> | undefined;

// Voice chat says when it takes the phone's audio and when it lets it go.
export function voiceChat(on: boolean) {
  calls = Math.max(0, calls + (on ? 1 : -1));
  clearTimeout(back);
  if (!calls && !on) back = setTimeout(mixIn, 1500); // once the call has closed down
}

const hushed = new Map<SoundName, number>();
const due = new Set<ReturnType<typeof setTimeout>>();

// A phone holds timers back while the app is away and lets them all run as it
// returns: a sound this late is not played.
const LATE = 600;

// The next time this sound is due (soon), it stays quiet: something better has
// just been played in its place.
export function hush(name: SoundName, ms = 2000) {
  hushed.set(name, Date.now() + ms);
}

export function sfx(name: SoundName, delayMs = 0) {
  if ((hushed.get(name) ?? 0) > Date.now()) {
    hushed.delete(name);
    return;
  }
  if (soundOff()) return;
  if (audio) player(name); // loads while it waits its turn
  const at = Date.now() + delayMs;
  const t = setTimeout(() => {
    due.delete(t);
    // Nothing from behind: a game moving on unseen is not heard.
    if (soundOff() || AppState.currentState === 'background' || Date.now() - at > LATE) return;
    const ms = BUZZ[name];
    if (ms && Platform.OS === 'android') Vibration.vibrate(ms);
    pool?.play(name);
    if (!audio) return;
    const p = player(name);
    if (p.currentTime > 0) p.seekTo(0).then(() => p.play()).catch(() => {});
    else p.play();
  }, delayMs);
  due.add(t);
}

// On leaving a game: what it still had coming is not heard.
export function quiet() {
  due.forEach(clearTimeout);
  due.clear();
}
