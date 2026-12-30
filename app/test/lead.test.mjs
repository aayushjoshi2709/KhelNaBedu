// Home's main card names one friend. Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const ts = createRequire(import.meta.url)('typescript');
const src = readFileSync(new URL('../src/lead.ts', import.meta.url), 'utf8');
const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const mod = { exports: {} };
new Function('module', 'exports', 'require', js)(mod, mod.exports, () => ({}));
const { homeLead } = mod.exports;

const friend = (id, more) => ({ id, name: `f${id}`, online: false, room: '', ...more });
const pick = (friends, named = 0) => {
  const lead = homeLead(friends, named);
  return lead && [lead.f.id, lead.how];
};

test('a free friend online: favourite first, then the last one played with', () => {
  const friends = [
    friend(1, { online: true, lastPlay: '2026-12-29T10:00:00Z' }),
    friend(2, { online: true, lastPlay: '2026-12-30T10:00:00Z' }),
    friend(3, { online: true, fav: true }),
  ];
  assert.deepEqual(pick(friends), [3, 'invite']);
  assert.deepEqual(pick(friends.slice(0, 2)), [2, 'invite']);
  // The one already named stays while still free.
  assert.deepEqual(pick(friends, 1), [1, 'invite']);
});

test('nobody who can be asked: the card offers someone new', () => {
  assert.equal(pick([]), undefined);
  assert.equal(pick([friend(1, { online: true, room: 'ABCDE' }), friend(2, { reach: true })]), undefined);
});

test('who asked comes first, with whatever reaches them', () => {
  const here = friend(1, { online: true, fav: true });
  assert.deepEqual(pick([here, friend(2, { askedMe: 5, online: true })], 1), [2, 'invite']);
  assert.deepEqual(pick([here, friend(2, { askedMe: 5, online: true, room: 'ABCDE' })]), [2, 'join']);
  assert.deepEqual(pick([here, friend(2, { askedMe: 5, reach: true })]), [2, 'ring']);
});

test('the latest to ask wins, and one out of reach is passed over', () => {
  const friends = [friend(1, { askedMe: 5, reach: true }), friend(2, { askedMe: 9, reach: true })];
  assert.deepEqual(pick(friends), [2, 'ring']);
  // Offline with nothing to buzz: there is no button to offer.
  assert.deepEqual(pick([friend(1, { online: true }), friend(2, { askedMe: 9 })]), [1, 'invite']);
  // At a table with no place (a game of strangers under way): the same.
  const busy = friend(2, { askedMe: 9, online: true, room: 'ABCDE', shut: true });
  assert.deepEqual(pick([friend(1, { online: true }), busy]), [1, 'invite']);
  assert.equal(pick([busy]), undefined);
});
