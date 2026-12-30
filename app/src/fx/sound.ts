// The web's sounds are made in the browser as each is first needed. A page may
// only make noise once it has been touched, so nothing is queued before that:
// it would all come out at once on the first tap.
import { soundOff } from './mute';
import { RATE, render, type SoundName } from './recipes';

let ctx: AudioContext | null = null;
const made = new Map<SoundName, AudioBuffer>();

if (typeof window !== 'undefined') {
  const wake = () => {
    const Ctx: typeof AudioContext | undefined = window.AudioContext ?? (window as any).webkitAudioContext;
    if (!Ctx) return;
    ctx ??= new Ctx();
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
  };
  // A mouse wakes it as its button goes down; a finger only as it comes up,
  // which is all an iPhone's browser will count.
  for (const event of ['pointerdown', 'pointerup', 'touchend', 'keydown']) window.addEventListener(event, wake, true);
  // As on a phone, a game moving on in a tab nobody is looking at is not heard.
  document.addEventListener('visibilitychange', () => document.hidden && quiet());
}

const hushed = new Map<SoundName, number>();
const due = new Set<AudioBufferSourceNode>();

// The next time this sound is due (soon), it stays quiet: something better has
// just been played in its place.
export function hush(name: SoundName, ms = 2000) {
  hushed.set(name, Date.now() + ms);
}

// Browsers keep game sounds and voice chat apart by themselves.
export function voiceChat(_on: boolean) {}

export function sfx(name: SoundName, delayMs = 0) {
  if ((hushed.get(name) ?? 0) > Date.now()) {
    hushed.delete(name);
    return;
  }
  if (soundOff() || !ctx || ctx.state !== 'running' || document.hidden) return;
  let buffer = made.get(name);
  if (!buffer) {
    const samples = render(name);
    buffer = ctx.createBuffer(1, samples.length, RATE);
    buffer.getChannelData(0).set(samples);
    made.set(name, buffer);
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.connect(ctx.destination);
  source.start(ctx.currentTime + delayMs / 1000);
  due.add(source);
  source.onended = () => due.delete(source);
}

// On leaving a game: what it still had coming is not heard.
export function quiet() {
  due.forEach((source) => source.stop());
  due.clear();
}
