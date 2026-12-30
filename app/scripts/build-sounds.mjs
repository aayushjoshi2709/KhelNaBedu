// Renders the games' sounds (src/fx/recipes.ts) to the files the phone apps
// play; the web makes them as it goes. From app/:  npm run sounds
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

export const DIR = fileURLToPath(new URL('../assets/sounds/', import.meta.url));

function recipes() {
  const code = readFileSync(new URL('../src/fx/recipes.ts', import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(code, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const exports = {};
  new Function('exports', outputText)(exports);
  return exports;
}

// 16-bit mono WAV.
function wav(samples, rate) {
  const out = Buffer.alloc(44 + samples.length * 2);
  out.write('RIFF', 0);
  out.writeUInt32LE(36 + samples.length * 2, 4);
  out.write('WAVEfmt ', 8);
  out.writeUInt32LE(16, 16); // length of this part
  out.writeUInt16LE(1, 20); // uncompressed
  out.writeUInt16LE(1, 22); // one channel
  out.writeUInt32LE(rate, 24);
  out.writeUInt32LE(rate * 2, 28);
  out.writeUInt16LE(2, 32);
  out.writeUInt16LE(16, 34);
  out.write('data', 36);
  out.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((s, i) => out.writeInt16LE(Math.round(Math.max(-1, Math.min(1, s)) * 32767), 44 + i * 2));
  return out;
}

// Every sound file as it should be, by name.
export function files() {
  const { SOUND_NAMES, render, RATE } = recipes();
  return new Map(SOUND_NAMES.map((name) => [`${name}.wav`, wav(render(name), RATE)]));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const made = files();
  mkdirSync(DIR, { recursive: true });
  for (const old of readdirSync(DIR)) if (old.endsWith('.wav') && !made.has(old)) rmSync(DIR + old);
  for (const [name, data] of made) writeFileSync(DIR + name, data);
  console.log(`wrote ${made.size} sounds to ${DIR}`);
}
