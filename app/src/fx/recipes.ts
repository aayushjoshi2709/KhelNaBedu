// The sounds of the games, made from scratch rather than recorded: a few lines
// of tone and noise each, shaped after the thing that would make them. Nothing
// here depends on React Native, so it can be run and tested on its own.

export const RATE = 22050;

const rad = 2 * Math.PI;

// The same "random" noise every time, so a sound is the same sound each time.
function noiseFrom(seed: number) {
  let x = seed | 0 || 1;
  return () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return (x >>> 0) / 0x80000000 - 1;
  };
}

type Tone = { f: number; to?: number; dur: number; gain: number; decay?: number; attack?: number; wave?: 'tri' | 'square'; shake?: number };

// A note, sliding from f to `to`; shake wavers its pitch that many times a second.
function tone(out: Float32Array, at: number, { f, to = f, dur, gain, decay = dur / 3, attack = 0.004, wave, shake = 0 }: Tone) {
  const start = Math.round(at * RATE);
  const n = Math.min(out.length - start, Math.round(dur * RATE));
  let turns = 0;
  for (let i = 0; i < n; i++) {
    const s = i / RATE;
    turns += (f * (to / f) ** (s / dur) * (1 + (shake ? 0.03 * Math.sin(rad * shake * s) : 0))) / RATE;
    const p = turns % 1;
    const v = wave === 'square' ? (p < 0.5 ? 1 : -1) : wave === 'tri' ? 1 - 4 * Math.abs(p - 0.5) : Math.sin(rad * p);
    // In quickly, dying away, and closed off at the end so that nothing clicks.
    out[start + i] += v * gain * Math.min(1, s / attack, (dur - s) / 0.008) * Math.exp(-s / decay);
  }
}

type Noise = { f: number; to?: number; q?: number; dur: number; gain: number; decay?: number; attack?: number };

// Noise let through around one pitch: wood, card, chalk or breath, by the pitch.
function noise(out: Float32Array, at: number, seed: number, { f, to = f, q = 1, dur, gain, decay = dur / 3, attack = 0.002 }: Noise) {
  const rnd = noiseFrom(seed);
  const start = Math.round(at * RATE);
  const n = Math.min(out.length - start, Math.round(dur * RATE));
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < n; i++) {
    const s = i / RATE;
    const w = (rad * f * (to / f) ** (s / dur)) / RATE;
    const a = Math.sin(w) / (2 * q);
    const x = rnd();
    const y = (a * x - a * x2 + 2 * Math.cos(w) * y1 - (1 - a) * y2) / (1 + a);
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    out[start + i] += y * gain * Math.min(1, s / attack, (dur - s) / 0.008) * Math.exp(-s / decay);
  }
}

// A plucked string (Karplus-Strong): a burst of noise going round a loop that
// loses its edge each time, which is what a tight rope does when let go.
function pluck(out: Float32Array, at: number, seed: number, f: number, dur: number, gain: number) {
  const rnd = noiseFrom(seed);
  const loop = new Float32Array(Math.round(RATE / f)).map(() => rnd());
  const off = loop.reduce((sum, v) => sum + v, 0) / loop.length;
  loop.forEach((v, i) => (loop[i] = v - off)); // centred on silence, or it starts with a bump
  const start = Math.round(at * RATE);
  const n = Math.min(out.length - start, Math.round(dur * RATE));
  for (let i = 0; i < n; i++) {
    const k = i % loop.length;
    const v = loop[k];
    loop[k] = 0.498 * (v + loop[(k + 1) % loop.length]);
    out[start + i] += v * gain * Math.min(1, (n - i) / (0.03 * RATE));
  }
}

// Wood or plastic on a table.
function clack(out: Float32Array, at: number, seed: number, gain: number, pitch = 1) {
  noise(out, at, seed, { f: 2200 * pitch, q: 3, dur: 0.03, gain: 2.2 * gain, decay: 0.006 });
  tone(out, at, { f: 420 * pitch, to: 300 * pitch, dur: 0.045, gain: 0.35 * gain, decay: 0.012 });
}

// Something heavier landing.
function thud(out: Float32Array, at: number, seed: number, gain: number) {
  tone(out, at, { f: 200, to: 90, dur: 0.13, gain: 0.7 * gain, decay: 0.035 });
  noise(out, at, seed, { f: 1200, q: 1.5, dur: 0.03, gain: 1.4 * gain, decay: 0.008 });
}

// A rope creaking as it is drawn out a little further: higher the tauter.
const creak = (f: number, seed: number): [number, (out: Float32Array) => void] => [0.09, (o) => {
  noise(o, 0, seed, { f: f * 2, to: f * 2.6, q: 10, dur: 0.085, gain: 2.2, attack: 0.02, decay: 0.05 });
  for (let i = 0; i < 3; i++) tone(o, 0.008 + i * 0.024, { f, dur: 0.012, gain: 0.14, wave: 'square', decay: 0.006 });
}];

type Note = [at: number, f: number, dur: number];
const notes = (out: Float32Array, list: Note[], gain: number, wave?: Tone['wave']) =>
  list.forEach(([at, f, dur]) => tone(out, at, { f, dur, gain, wave }));

// Each sound: how long it lasts, in seconds, and how it is made.
const SOUNDS = {
  // A die thrown: knocks that grow further apart and softer, then it sits.
  dice: [0.7, (o) => {
    [[0, 1, 1], [0.07, 0.7, 1.15], [0.15, 0.85, 0.9], [0.24, 0.6, 1.1], [0.35, 0.65, 0.95], [0.48, 0.45, 1.05]]
      .forEach(([at, gain, pitch], i) => clack(o, at, 11 + i, gain, pitch));
    clack(o, 0.62, 23, 0.9, 0.75);
  }],
  // A token set down on the next square.
  hop: [0.08, (o) => tone(o, 0, { f: 620, to: 430, dur: 0.075, gain: 0.35, decay: 0.022 })],
  climb: [0.42, (o) => notes(o, [[0, 523, 0.14], [0.08, 659, 0.14], [0.16, 784, 0.14], [0.24, 1047, 0.18]], 0.3, 'tri')],
  slide: [0.52, (o) => tone(o, 0, { f: 1100, to: 240, dur: 0.5, gain: 0.3, decay: 0.6, shake: 13 })],
  // A disc hitting the bottom of the rack, and its one small bounce.
  drop: [0.3, (o) => {
    thud(o, 0, 5, 1);
    thud(o, 0.14, 6, 0.35);
  }],
  // Chalk dragged across a board, in grains.
  chalk: [0.23, (o) => {
    for (let i = 0; i < 9; i++) noise(o, i * 0.022, 31 + i, { f: 3200 + (i % 3) * 500, q: 0.9, dur: 0.025, gain: 0.5 + (i % 2) * 0.35, decay: 0.02 });
  }],
  strike: [0.36, (o) => {
    for (let i = 0; i < 15; i++) noise(o, i * 0.022, 51 + i, { f: 2400 + i * 180, q: 0.9, dur: 0.025, gain: 0.55 + (i % 2) * 0.35, decay: 0.02 });
  }],
  place: [0.1, (o) => clack(o, 0, 7, 1, 0.8)],
  flip: [0.09, (o) => noise(o, 0, 9, { f: 900, to: 3200, q: 1.6, dur: 0.085, gain: 1.4, attack: 0.025, decay: 0.04 })],
  // A rope pulled out, creaking, then let go so that it twangs.
  rope: [0.85, (o) => {
    noise(o, 0, 41, { f: 280, to: 820, q: 9, dur: 0.32, gain: 1.6, attack: 0.2, decay: 1 });
    for (let i = 0; i < 6; i++) tone(o, 0.02 + i * 0.045, { f: 150 + i * 22, dur: 0.03, gain: 0.12, wave: 'square', decay: 0.01 });
    pluck(o, 0.31, 43, 147, 0.52, 0.75);
    tone(o, 0.31, { f: 147, to: 139, dur: 0.45, gain: 0.2, decay: 0.15, shake: 9 });
  }],
  // Tying a rope by hand: a click as it is taken hold of, creaks as it is
  // stretched, then a click and one ring of the taut rope as it is tied.
  grab: [0.07, (o) => {
    noise(o, 0, 81, { f: 3400, q: 4, dur: 0.02, gain: 2.4, decay: 0.004 });
    tone(o, 0, { f: 880, to: 1320, dur: 0.05, gain: 0.22, decay: 0.015 });
  }],
  creak1: creak(190, 82),
  creak2: creak(250, 83),
  creak3: creak(330, 84),
  snap: [0.45, (o) => {
    noise(o, 0, 85, { f: 2600, q: 3, dur: 0.02, gain: 2.6, decay: 0.005 });
    pluck(o, 0.012, 86, 196, 0.42, 0.7);
    tone(o, 0.012, { f: 196, to: 188, dur: 0.35, gain: 0.18, decay: 0.12, shake: 11 });
  }],
  // Let go before it was tied: it slips back.
  letgo: [0.2, (o) => tone(o, 0, { f: 420, to: 160, dur: 0.18, gain: 0.22, decay: 0.08, wave: 'tri' })],
  box: [0.36, (o) => notes(o, [[0, 1319, 0.2], [0.08, 1976, 0.26]], 0.25, 'tri')],
  // A card drawn off a deck and put down.
  card: [0.16, (o) => {
    noise(o, 0, 13, { f: 2500, to: 6000, q: 0.8, dur: 0.12, gain: 0.8, attack: 0.04, decay: 0.05 });
    noise(o, 0.11, 14, { f: 900, q: 2, dur: 0.03, gain: 1.6, decay: 0.008 });
  }],
  match: [0.5, (o) => notes(o, [[0, 880, 0.2], [0.09, 1175, 0.22], [0.18, 1568, 0.3]], 0.25)],
  miss: [0.34, (o) => notes(o, [[0, 330, 0.13], [0.13, 247, 0.19]], 0.28, 'tri')],
  // A fist coming down in Rock Paper Scissors.
  shake: [0.12, (o) => noise(o, 0, 15, { f: 500, q: 1.2, dur: 0.11, gain: 1.6, attack: 0.03, decay: 0.035 })],
  reveal: [0.24, (o) => {
    tone(o, 0, { f: 520, to: 1040, dur: 0.16, gain: 0.3, decay: 0.09 });
    noise(o, 0, 16, { f: 4000, q: 1, dur: 0.04, gain: 0.8, decay: 0.01 });
  }],
  right: [0.5, (o) => notes(o, [[0, 784, 0.14], [0.1, 1047, 0.38]], 0.35)],
  wrong: [0.37, (o) => notes(o, [[0, 160, 0.15], [0.17, 122, 0.19]], 0.16, 'square')],
  tick: [0.04, (o) => {
    noise(o, 0, 17, { f: 2600, q: 6, dur: 0.02, gain: 2.5, decay: 0.006 });
    tone(o, 0, { f: 1600, dur: 0.025, gain: 0.12 });
  }],
  // Letter tiles tipped out onto a table.
  tiles: [0.42, (o) => [0, 0.05, 0.11, 0.17, 0.24, 0.32].forEach((at, i) => clack(o, at, 61 + i, 0.6 + (i % 2) * 0.3, 0.9 + (i % 3) * 0.18))],
  // A numbered ball rolling out of the drum.
  ball: [0.36, (o) => {
    noise(o, 0, 18, { f: 240, q: 1.2, dur: 0.26, gain: 2.2, attack: 0.06, decay: 0.2 });
    tone(o, 0.25, { f: 420, to: 900, dur: 0.09, gain: 0.4, decay: 0.04 });
  }],
  // A dabber pressed on a ticket.
  daub: [0.12, (o) => {
    tone(o, 0, { f: 150, to: 90, dur: 0.1, gain: 0.55, decay: 0.03 });
    noise(o, 0, 19, { f: 700, q: 1, dur: 0.035, gain: 1.2, decay: 0.012 });
  }],
  claim: [0.65, (o) => {
    notes(o, [[0, 988, 0.1], [0.09, 1319, 0.5]], 0.28, 'tri');
    noise(o, 0.09, 20, { f: 8000, q: 2, dur: 0.22, gain: 0.6, decay: 0.08 });
  }],
  // A spun bottle, slowing to a stop.
  spin: [1.05, (o) => [0, 0.05, 0.11, 0.18, 0.26, 0.35, 0.46, 0.59, 0.75, 0.94].forEach((at, i) => clack(o, at, 71 + i, 0.35, 1.35))],
  done: [0.22, (o) => notes(o, [[0, 660, 0.09], [0.08, 880, 0.13]], 0.3)],
  turn: [0.42, (o) => notes(o, [[0, 880, 0.18], [0.12, 1175, 0.28]], 0.22)],
  win: [1.1, (o) => {
    notes(o, [[0, 523, 0.16], [0.12, 659, 0.16], [0.24, 784, 0.16], [0.36, 1047, 0.7]], 0.3, 'tri');
    notes(o, [[0.36, 784, 0.7], [0.36, 1319, 0.7]], 0.14);
  }],
  lose: [0.86, (o) => notes(o, [[0, 392, 0.24], [0.2, 330, 0.24], [0.42, 262, 0.42]], 0.26)],
  draw: [0.46, (o) => notes(o, [[0, 523, 0.16], [0.2, 523, 0.24]], 0.26, 'tri')],
} satisfies Record<string, [number, (out: Float32Array) => void]>;

export type SoundName = keyof typeof SOUNDS;
export const SOUND_NAMES = Object.keys(SOUNDS) as SoundName[];

// The sound as samples between -1 and 1, at RATE to the second.
export function render(name: SoundName): Float32Array {
  const [secs, make] = SOUNDS[name] as [number, (out: Float32Array) => void];
  const out = new Float32Array(Math.ceil(secs * RATE));
  make(out);
  const peak = out.reduce((most, v) => Math.max(most, Math.abs(v)), 0);
  if (peak > 0.8) for (let i = 0; i < out.length; i++) out[i] *= 0.8 / peak;
  return out;
}
