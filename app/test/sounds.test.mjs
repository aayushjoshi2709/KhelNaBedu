// The phone apps' sound files are the recipes, rendered: a changed recipe with
// the old file would sound one way on the web and another on a phone.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';
import { DIR, files } from '../scripts/build-sounds.mjs';

test('every sound has its file, up to date', () => {
  const made = files();
  const kept = readdirSync(DIR).filter((f) => f.endsWith('.wav'));
  assert.deepEqual(kept.sort(), [...made.keys()].sort(), 'run npm run sounds');
  for (const [name, data] of made) assert.ok(readFileSync(DIR + name).equals(data), `${name} is stale: run npm run sounds`);
});

// A phone holds timers back while the app is away and lets them all run as it
// returns. What was due meanwhile is not heard.
test('a sound that comes late is not played', () => {
  let now = 1000;
  const waiting = [];
  const played = [];
  const phone = {
    expo: { requireOptionalNativeModule: () => null },
    'react-native': { AppState: { currentState: 'active' }, Platform: { OS: 'android' }, Vibration: { vibrate() {} } },
    '../../modules/game-sounds': { __esModule: true, default: { play: (name) => played.push(name) } },
    './files': { FILES: {} },
    './mute': { soundOff: () => false },
  };
  const source = readFileSync(new URL('../src/fx/sound.native.ts', import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
  const module = { exports: {} };
  new Function('module', 'exports', 'require', 'setTimeout', 'clearTimeout', 'Date', outputText)(
    module, module.exports, (from) => phone[from], (run, ms) => waiting.push([run, ms]), () => {}, { now: () => now },
  );
  const { sfx } = module.exports;
  const runAll = () => waiting.splice(0).forEach(([run]) => run());

  sfx('ball');
  sfx('dice', 300);
  now += 60_000; // away for a minute, then back
  runAll();
  assert.deepEqual(played, []);

  sfx('ball', 300);
  now += 310;
  runAll();
  assert.deepEqual(played, ['ball']);
});
