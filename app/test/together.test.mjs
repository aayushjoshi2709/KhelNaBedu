// The end card's word about games played together. Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const ts = createRequire(import.meta.url)('typescript');
const src = readFileSync(new URL('../src/together.ts', import.meta.url), 'utf8');
const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const mod = { exports: {} };
new Function('module', 'exports', 'require', js)(mod, mod.exports, () => ({}));
const { landmarkWith, standing } = mod.exports;

const who = (id, games) => ({ id, name: `f${id}`, online: false, room: '', games });
const list = (friends, recent = []) => ({ friends, requests: [], sent: [], recent });

test("a friend's first game and round numbers are said, other counts are not", () => {
  const before = standing(list([who(1), who(2, 9), who(3, 1)]));
  const after = list([who(1, 1), who(2, 10), who(3, 2)]);
  assert.equal(landmarkWith(after, [1], before)?.id, 1);
  assert.equal(landmarkWith(after, [2], before)?.id, 2);
  assert.equal(landmarkWith(after, [3], before), undefined);
  // Several: the one played with most. Someone not at the table, never.
  assert.equal(landmarkWith(after, [1, 2], before)?.id, 2);
  assert.equal(landmarkWith(after, [], before), undefined);
  // A count this game did not move is old news.
  assert.equal(landmarkWith(after, [1, 2], standing(after)), undefined);
});

test('a third game with someone not added is said, and stays said once they are friends', () => {
  const before = standing(list([], [who(5, 2)]));
  assert.equal(landmarkWith(list([], [who(5, 3)]), [5], before)?.games, 3);
  assert.equal(landmarkWith(list([who(5, 3)], [who(5, 3)]), [5], before)?.games, 3);
  // A friend's third game is not a number worth saying.
  assert.equal(landmarkWith(list([who(5, 3)]), [5], standing(list([who(5, 2)]))), undefined);
  // Someone unknown while the game went on has no count to grow from.
  assert.equal(landmarkWith(list([], [who(6, 3)]), [6], before), undefined);
});
