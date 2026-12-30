// What the games sound like (src/fx): the cues for each change in a game, played
// through the rules, and every sound as it is made. From app/:  npm test
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';
import { bundle } from '../scripts/build-rules.mjs';

const rules = new Function(`${bundle()}return rules;`)();
const { CATALOG, TAKEN_IN_TURNS, later, newGame, play, tick, wakeAt } = rules;

// The files in src/fx that need nothing of React Native, made plain JavaScript.
const loaded = {};
function load(name) {
  if (!loaded[name]) {
    const code = readFileSync(new URL(`../src/fx/${name}.ts`, import.meta.url), 'utf8');
    const { outputText } = ts.transpileModule(code, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
      fileName: `${name}.ts`,
    });
    const module = { exports: {} };
    new Function('module', 'exports', 'require', outputText)(module, module.exports, (from) => load(from.replace('./', '')));
    loaded[name] = module.exports;
  }
  return loaded[name];
}
const { cues, lasts } = load('cues');
const { RATE, SOUND_NAMES, render } = load('recipes');
const { T } = load('timing');

// How long a bottle is heard spinning, which the next chime waits for.
const SPIN = 1000;

// The same numbers every time: a whole number from 0 to n-1.
function seeded(seed) {
  let a = seed >>> 0;
  return (n) => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 0x100000000) * n);
  };
}

const NOW = 1_000_000;
const start = (id, n = CATALOG.find((x) => x.id === id).min, { turns = false, seed = 1 } = {}) => newGame(id, n, turns, seeded(seed), NOW);

// p's move, which must be allowed.
function act(g, p, data, rnd = seeded(2), now = NOW) {
  const result = play(g, p, data, rnd, now);
  assert.equal(result.error, undefined, `${g.id}: player ${p} ${JSON.stringify(data)}: ${result.error}`);
  return result.state;
}
// The game's timer running out, which must be due.
function timeout(g) {
  const after = tick(g, seeded(3), wakeAt(g));
  assert.ok(after, `${g.id}: nothing was due`);
  return after;
}
const rolling = (d) => () => d - 1; // a die that comes up d
// A position to start from: the game with these parts of it changed.
const set = (g, parts) => Object.assign(structuredClone(g), structuredClone(parts));

// The game as a table sends it: everything but the secrets.
const view = (g) => {
  const { secret, ...rest } = g;
  return JSON.parse(JSON.stringify(rest));
};

// What the change from `was` to `g` sounds like to player me, as [sound, ms].
const hear = (was, g, me = 0, together = false) => cues(g.id, was && view(was), view(g), me, together).map((c) => [c.sound, c.at]);
const silent = (was, g, me = 0, together = false) => assert.deepEqual(hear(was, g, me, together), []);
// The last thing heard as a game ends, by player 0, by player 1, by someone
// watching and on one phone passed round.
const endings = (was, g) => [hear(was, g, 0), hear(was, g, 1), hear(was, g, -1), hear(was, g, -1, true)].map((c) => c.at(-1));

const hops = (n, from = 0) => Array.from({ length: n }, (_, i) => ['hop', from + (i + 1) * T.hop]);

// ---- the sounds ----

test('every sound renders: short, audible, within -1 to 1, and without a click', () => {
  const made = new Map();
  for (const name of SOUND_NAMES) {
    const out = render(name);
    assert.ok(out instanceof Float32Array, name);
    const secs = out.length / RATE;
    assert.ok(secs >= 0.03 && secs <= 1.5, `${name} lasts ${secs} s`);
    let peak = 0;
    let square = 0;
    let sum = 0;
    for (const v of out) {
      assert.ok(Number.isFinite(v), `${name} has a sample that is not a number`);
      peak = Math.max(peak, Math.abs(v));
      square += v * v;
      sum += v;
    }
    assert.ok(peak <= 1, `${name} goes to ${peak}`);
    assert.ok(peak >= 0.1, `${name} peaks at only ${peak}`);
    assert.ok(Math.sqrt(square / out.length) >= 0.02, `${name} is too faint`);
    assert.ok(Math.abs(sum / out.length) < 0.1, `${name} sits far off centre`);
    assert.ok(Math.abs(out[0]) < 0.05 && Math.abs(out.at(-1)) < 0.05, `${name} starts or ends with a click`);
    assert.deepEqual(render(name), out, `${name} is not the same each time`);
    made.set(name, out);
  }
  assert.equal(new Set([...made.values()].map((v) => v.join())).size, SOUND_NAMES.length, 'two sounds are the same');
});

test('a sound fits the movement it goes with', () => {
  const ms = (name) => (render(name).length / RATE) * 1000;
  assert.ok(ms('dice') <= T.tumble + 1, 'the die is heard after it has stopped');
  assert.ok(ms('hop') <= T.hop, 'one hop runs into the next');
  assert.ok(ms('climb') <= T.jump + 1 && ms('slide') <= T.jump + 1);
  const spin = render('spin');
  assert.ok((spin.findLastIndex((v) => Math.abs(v) > 0.01) / RATE) * 1000 <= SPIN, 'the bottle is still heard when the next chime plays');
});

// ---- every game ----

test('first sight is silent, and so is a paused clock', () => {
  for (const { id, min } of CATALOG) {
    const g = start(id, min);
    for (const me of [0, 1, -1]) {
      silent(null, g, me);
      assert.deepEqual(cues(id, undefined, g, me), []);
      assert.deepEqual(cues(id, g, g, me), []);
      silent(g, g, me);
      // Offline, a sheet over the board holds the clock and then moves it on.
      silent(g, { ...g, heldAt: NOW }, me);
      silent({ ...g, heldAt: NOW }, later(g, 5000), me);
    }
  }
});

test('the next game at the same table is one card, and a finished one says nothing more', () => {
  for (const { id, min } of CATALOG) {
    const over = set(start(id, min), { over: true, winners: [1] });
    const next = start(id, min, { seed: 9 });
    for (const [me, together] of [[0, false], [1, false], [-1, false], [-1, true]]) {
      assert.deepEqual(hear(over, next, me, together), [['card', 0]], id);
      silent(over, over, me, together);
    }
  }
});

test('a state from another game is silent', () => {
  for (const a of CATALOG) {
    for (const b of CATALOG) {
      if (a.id === b.id) continue;
      const was = start(a.id, a.min);
      silent(was, start(b.id, b.min));
      silent(set(was, { over: true }), start(b.id, b.min));
      silent(was, set(start(b.id, b.min), { over: true }));
    }
  }
});

// The screens hold back what a change led to for this long (useCues).
test('how long a movement lasts: the die, the walk, then whatever follows', () => {
  const g = start('snakes');
  assert.equal(lasts('snakes', g, act(g, 0, {}, rolling(3))), T.tumble + 3 * T.hop);
  const ladder = act(g, 0, {}, rolling(4));
  assert.equal(lasts('snakes', g, ladder), T.tumble + 5 * T.hop + T.jump);
  // Nothing moved, first sight, or another game: nothing to wait for.
  assert.equal(lasts('snakes', g, set(g, {})), 0);
  assert.equal(lasts('snakes', null, g), 0);
  assert.equal(lasts('snakes', start('ludo'), g), 0);
});

// ---- dice games ----

test('snakes & ladders: the die, then a hop for each square', () => {
  const g = start('snakes');
  const after = act(g, 0, {}, rolling(3));
  assert.deepEqual(hear(g, after, 0), [['dice', 0], ...hops(3, T.tumble)]);
  // For the other player it has become their turn, said once the token is there.
  assert.deepEqual(hear(g, after, 1), [['dice', 0], ...hops(3, T.tumble), ['turn', T.tumble + 3 * T.hop + 250]]);
  assert.deepEqual(hear(g, after, -1), [['dice', 0], ...hops(3, T.tumble)]);
  assert.deepEqual(hear(g, after, -1, true), [['dice', 0], ...hops(3, T.tumble)]);
});

test('snakes & ladders: up a ladder and down a snake, and the turn after it', () => {
  for (const [from, d, to, sound] of [[0, 4, 25, 'climb'], [23, 4, 5, 'slide']]) {
    const g = set(start('snakes'), { pos: [from, 0] });
    const after = act(g, 0, {}, rolling(d));
    assert.equal(after.pos[0], to);
    const jump = T.tumble + (d + 1) * T.hop;
    const moved = [['dice', 0], ...hops(d, T.tumble), [sound, jump]];
    assert.deepEqual(hear(g, after, 0), moved);
    assert.deepEqual(hear(g, after, 1), [...moved, ['turn', jump + T.jump + 250]]);
  }
});

test('snakes & ladders: too far to move is only the die, and the turn waits for it to stop', () => {
  const g = set(start('snakes'), { pos: [98, 0] });
  const after = act(g, 0, {}, rolling(5));
  assert.equal(after.pos[0], 98);
  assert.deepEqual(hear(g, after, 0), [['dice', 0]]);
  assert.deepEqual(hear(g, after, 1), [['dice', 0], ['turn', T.tumble + 250]]);
});

test('snakes & ladders: the same number twice is heard twice, and a six keeps the turn', () => {
  const g = start('snakes');
  const once = act(g, 0, {}, rolling(6));
  const twice = act(once, 0, {}, rolling(6));
  assert.equal(once.turn, 0);
  assert.deepEqual(hear(once, twice, 0), [['dice', 0], ...hops(6, T.tumble)]);
  assert.deepEqual(hear(once, twice, 1), [['dice', 0], ...hops(6, T.tumble)]);
  // Too far to move, again with the same number: still a throw.
  const stuck = set(start('snakes'), { pos: [99, 0], dice: 6, rolls: 4 });
  assert.deepEqual(hear(stuck, act(stuck, 0, {}, rolling(6))), [['dice', 0]]);
});

test('dice games: several throws at once, as after time away, are not acted out', () => {
  const snakes = start('snakes');
  const later = set(snakes, { rolls: 3, dice: 4, pos: [10, 7] });
  silent(snakes, later);
  assert.equal(lasts('snakes', snakes, later), 0);
  const ludo = start('ludo');
  const after = set(ludo, { rolls: 2, dice: 6, tok: [[5, -1], [-1, -1]] });
  silent(ludo, after);
  assert.equal(lasts('ludo', ludo, after), 0);
});

test('with less movement asked for, nothing waits for movement that is not shown', () => {
  const calm = (id, was, g, me) => cues(id, was, g, me, false, true).map((c) => [c.sound, c.at]);
  // a throw up a ladder: the die, one step, the climb, then the turn
  const g = start('snakes');
  const up = act(g, 0, {}, rolling(4));
  assert.deepEqual(calm('snakes', g, up, 1), [['dice', 0], ['hop', 120], ['climb', 240], ['turn', 490]]);
  // no shaking of hands before they show, and someone else's pick is still heard
  const one = act(start('rps'), 0, { m: 0 });
  assert.deepEqual(calm('rps', start('rps'), one, 1), [['hop', 0]]);
  assert.deepEqual(calm('rps', one, act(one, 1, { m: 2 }), 0), [['reveal', 0], ['right', 120]]);
});

test('snakes & ladders: reaching 100 wins', () => {
  const g = set(start('snakes'), { pos: [96, 10] });
  const after = act(g, 0, {}, rolling(4));
  assert.ok(after.over);
  const at = T.tumble + 4 * T.hop + 350;
  assert.deepEqual(hear(g, after, 0), [['dice', 0], ...hops(4, T.tumble), ['win', at]]);
  assert.deepEqual(endings(g, after), [['win', at], ['lose', at], ['reveal', at], ['win', at]]);
});

test('ludo: a roll that moves nothing is only the die, and the turn waits for it to stop', () => {
  const g = start('ludo');
  const after = act(g, 0, { roll: true }, rolling(3));
  assert.equal(after.msg, 'nomove');
  assert.deepEqual(hear(g, after, 0), [['dice', 0]]);
  assert.deepEqual(hear(g, after, 1), [['dice', 0], ['turn', T.tumble + 250]]);
});

test('ludo: roll, pick a token, and one hop out of the yard', () => {
  const g = start('ludo');
  const rolled = act(g, 0, { roll: true }, rolling(6));
  assert.equal(rolled.phase, 'move');
  assert.deepEqual(hear(g, rolled, 0), [['dice', 0]]);
  assert.deepEqual(hear(g, rolled, 1), [['dice', 0]]);
  const out = act(rolled, 0, { tok: 0 });
  assert.deepEqual(hear(rolled, out, 0), [['hop', T.hop]]);
  // Only one token can use a 4: it goes by itself, once the die has stopped.
  const on = act(out, 0, { roll: true }, rolling(4));
  assert.equal(on.tok[0][0], 4);
  assert.deepEqual(hear(out, on, 0), [['dice', 0], ...hops(4, T.tumble)]);
  assert.deepEqual(hear(out, on, 1), [['dice', 0], ...hops(4, T.tumble), ['turn', T.tumble + 4 * T.hop + 250]]);
});

test('ludo: a token caught slides back as the other arrives', () => {
  // Square 4: three steps on from the first start, thirty from the second's.
  const alone = set(start('ludo'), { tok: [[3, -1], [30, -1]] });
  const caught = act(alone, 0, { roll: true }, rolling(1));
  assert.equal(caught.tok[1][0], -1);
  const want = [['dice', 0], ['hop', T.tumble + T.hop], ['slide', T.tumble + T.hop]];
  for (const me of [0, 1, -1]) assert.deepEqual(hear(alone, caught, me), want);
  // Two caught at once slide together, heard once; here the token was picked.
  const both = set(start('ludo'), { tok: [[3, 20], [30, 30]], dice: 1, phase: 'move', movable: [0, 1] });
  const swept = act(both, 0, { tok: 0 });
  assert.deepEqual(swept.tok[1], [-1, -1]);
  assert.deepEqual(hear(both, swept, 1), [['hop', T.hop], ['slide', T.hop]]);
  // The one that catches may be listed after the one that is caught.
  const second = set(start('ludo'), { turn: 1, tok: [[5, -1], [28, -1]] });
  const got = act(second, 1, { roll: true }, rolling(3));
  assert.equal(got.tok[0][0], -1);
  assert.deepEqual(hear(second, got, 0), [['dice', 0], ...hops(3, T.tumble), ['slide', T.tumble + 3 * T.hop]]);
});

test('ludo: a token home, and the last one wins', () => {
  const g = set(start('ludo'), { tok: [[55, 10], [-1, -1]], dice: 1, phase: 'move', movable: [0, 1] });
  const home = act(g, 0, { tok: 0 });
  assert.equal(home.turn, 0);
  assert.deepEqual(hear(g, home, 0), [['hop', T.hop], ['match', T.hop]]);
  const last = set(start('ludo'), { tok: [[56, 54], [-1, -1]] });
  const won = act(last, 0, { roll: true }, rolling(2));
  assert.ok(won.over);
  const there = T.tumble + 2 * T.hop;
  assert.deepEqual(hear(last, won, 0), [['dice', 0], ...hops(2, T.tumble), ['match', there], ['win', there + 350]]);
  assert.deepEqual(endings(last, won).map((c) => c[0]), ['win', 'lose', 'reveal', 'win']);
});

// ---- board games ----

test('tic-tac-toe: chalk, a line struck through, and how it ended', () => {
  const g = start('tictactoe');
  const first = act(g, 0, { i: 0 });
  assert.deepEqual(hear(g, first, 0), [['chalk', 0]]);
  assert.deepEqual(hear(g, first, 1), [['chalk', 0], ['turn', 250]]);
  assert.deepEqual(hear(g, first, -1), [['chalk', 0]]);
  assert.deepEqual(hear(g, first, -1, true), [['chalk', 0]]);

  let was = g;
  for (const [p, i] of [[0, 0], [1, 3], [0, 1], [1, 4]]) was = act(was, p, { i });
  const won = act(was, 0, { i: 2 });
  const line = [['chalk', 0], ['strike', T.stroke]];
  // Said once the line is through, and the screen waits that long too.
  const after = T.stroke + T.strike + 350;
  assert.deepEqual(hear(was, won, 0), [...line, ['win', after]]);
  assert.deepEqual(hear(was, won, 1), [...line, ['lose', after]]);
  assert.deepEqual(hear(was, won, -1), [...line, ['reveal', after]]);
  assert.deepEqual(hear(was, won, -1, true), [...line, ['win', after]]);
  assert.equal(lasts('tictactoe', was, won), T.stroke + T.strike);

  let full = g;
  for (const [p, i] of [[0, 0], [1, 1], [0, 2], [1, 4], [0, 3], [1, 5], [0, 7], [1, 6]]) full = act(full, p, { i });
  const drawn = act(full, 0, { i: 8 });
  assert.deepEqual(drawn.winners, []);
  assert.deepEqual(hear(full, drawn, 0), [['chalk', 0], ['draw', 350]]);
  assert.deepEqual(endings(full, drawn).map((c) => c[0]), ['draw', 'draw', 'draw', 'draw']);
});

test('connect four: a disc is heard when it reaches its row', () => {
  let g = start('connect4');
  for (let n = 0; n < 6; n++) {
    const after = act(g, n % 2, { c: 3 });
    const lands = T.fall(5 - n);
    assert.deepEqual(hear(g, after, n % 2), [['drop', lands]]);
    assert.deepEqual(hear(g, after, 1 - (n % 2)), [['drop', lands], ['turn', lands + 250]]);
    g = after;
  }
});

test('connect four: four in a row wins, and a full board is a draw', () => {
  let g = start('connect4');
  for (let i = 0; i < 3; i++) g = act(act(g, 0, { c: 0 }), 1, { c: 1 });
  const won = act(g, 0, { c: 0 });
  const at = T.fall(2) + 350;
  assert.deepEqual(hear(g, won, 0), [['drop', T.fall(2)], ['win', at]]);
  assert.deepEqual(endings(g, won), [['win', at], ['lose', at], ['reveal', at], ['win', at]]);

  // Full but for the top left corner, with no four anywhere.
  const board = Array.from({ length: 42 }, (_, i) => ((Math.floor((i % 7) / 2) + Math.floor(i / 7)) % 2) + 1);
  board[0] = 0;
  const full = set(start('connect4'), { board });
  const drawn = act(full, 0, { c: 0 });
  assert.deepEqual(drawn.winners, []);
  assert.deepEqual(hear(full, drawn, 1), [['drop', T.fall(0)], ['draw', T.fall(0) + 350]]);
});

test('reversi: a disc is put down and those caught turn over one by one', () => {
  const g = start('reversi');
  const after = act(g, 0, { i: g.valid[0] });
  assert.deepEqual(hear(g, after, 0), [['place', 0], ['flip', 140]]);
  assert.deepEqual(hear(g, after, 1), [['place', 0], ['flip', 140], ['turn', 390]]);

  // Six caught in a row: no more than five are heard.
  const board = [...g.board];
  board.splice(0, 8, 1, 2, 2, 2, 2, 2, 2, 0);
  const long = set(g, { board });
  const turned = act(long, 0, { i: 7 });
  assert.equal(turned.board.slice(0, 8).join(), '1,1,1,1,1,1,1,1');
  assert.deepEqual(hear(long, turned, 0), [['place', 0], ...[0, 1, 2, 3, 4].map((k) => ['flip', 140 + k * 70])]);
});

test('reversi: the move that ends it', () => {
  // One square left, and playing it takes the last of the other colour.
  const board = Array(64).fill(1);
  board.splice(0, 3, 0, 2, 1);
  const g = set(start('reversi'), { board });
  const won = act(g, 0, { i: 0 });
  assert.ok(won.over);
  const heard = [['place', 0], ['flip', 140]];
  assert.deepEqual(hear(g, won, 0), [...heard, ['win', 490]]);
  assert.deepEqual(hear(g, won, 1), [...heard, ['lose', 490]]);

  // The same last square, ending 32 each: column and slant are the mover's own
  // colour, so only the one beside it turns.
  const mine = new Set([2, 8, 9]);
  for (let i = 10; mine.size < 30; i++) mine.add(i);
  const level = set(start('reversi'), { board: Array.from({ length: 64 }, (_, i) => (i === 0 ? 0 : mine.has(i) ? 1 : 2)) });
  const drawn = act(level, 0, { i: 0 });
  assert.deepEqual([drawn.over, drawn.score, drawn.winners], [true, [32, 32], []]);
  assert.deepEqual(endings(level, drawn), Array(4).fill(['draw', 490]));
});

test('dots & boxes: the rope is pulled, then the box it closes', () => {
  let g = start('dots');
  const one = act(g, 0, { k: 'h', i: 0 });
  assert.deepEqual(hear(g, one, 0), [['rope', 0]]);
  // The turn is said once the rope has arrived.
  assert.deepEqual(hear(g, one, 1), [['rope', 0], ['turn', T.rope + 250]]);
  g = act(act(one, 1, { k: 'h', i: 4 }), 0, { k: 'v', i: 0 });
  const boxed = act(g, 1, { k: 'v', i: 1 });
  assert.equal(boxed.boxes[0], 2);
  for (const me of [0, 1, -1]) assert.deepEqual(hear(g, boxed, me), [['rope', 0], ['box', T.rope + 150]]);
});

test('dots & boxes: two boxes closed by one line are one chime', () => {
  const g = start('dots');
  for (const i of [0, 1, 4, 5]) g.h[i] = 1;
  g.v[0] = g.v[2] = 2;
  const after = act(g, 0, { k: 'v', i: 1 });
  assert.deepEqual(after.scores, [2, 0]);
  assert.deepEqual(hear(g, after, 0), [['rope', 0], ['box', T.rope + 150]]);
});

test('dots & boxes: the last box, won or tied', () => {
  // A tie at the top makes both of them winners, and each hears that.
  for (const [others, ended, winners] of [[[9, 6], ['win', 'lose', 'reveal', 'win'], [0]], [[8, 7], ['win', 'win', 'reveal', 'win'], [0, 1]]]) {
    // Every line but the last one, which closes the last box for player 1.
    const boxes = [...Array(others[0]).fill(1), ...Array(others[1]).fill(2), 0];
    const g = set(start('dots'), { turn: 1, h: Array(20).fill(1), v: Array(20).fill(1), boxes, scores: others });
    g.h[19] = 0;
    const after = act(g, 1, { k: 'h', i: 19 });
    assert.deepEqual(after.winners, winners);
    assert.deepEqual(hear(g, after, 1).slice(0, 2), [['rope', 0], ['box', T.rope + 150]]);
    assert.deepEqual(endings(g, after), ended.map((sound) => [sound, T.rope + 150 + 350]));
  }
});

// The squares of a memory game, two by two.
const pairs = (g) => Array.from({ length: 8 }, (_, v) => g.secret.Cards.flatMap((c, i) => (c === v ? [i] : [])));

test('memory: a card turned, a pair found, and two that turn back', () => {
  const g = start('memory');
  const [a, b] = pairs(g);
  const one = act(g, 0, { i: a[0] });
  assert.deepEqual(hear(g, one, 0), [['card', 0]]);
  assert.deepEqual(hear(g, one, 1), [['card', 0]]);
  const found = act(one, 0, { i: a[1] });
  assert.deepEqual(hear(one, found, 0), [['card', 0], ['match', T.flip]]);

  const wrong = act(act(g, 0, { i: a[0] }), 0, { i: b[0] });
  assert.deepEqual(hear(one, wrong, 0), [['card', 0]]);
  const back = timeout(wrong);
  assert.deepEqual(hear(wrong, back, 0), [['miss', 0]]);
  assert.deepEqual(hear(wrong, back, 1), [['miss', 0], ['turn', 250]]);
  assert.deepEqual(hear(wrong, back, -1, true), [['miss', 0]]);
});

test('memory: the last pair, won or tied', () => {
  const take = (g, p, pair) => act(act(g, p, { i: pair[0] }), p, { i: pair[1] });
  const all = pairs(start('memory'));
  const last = all[7];

  let g = start('memory');
  for (const pair of all.slice(0, 7)) g = take(g, 0, pair);
  g = act(g, 0, { i: last[0] });
  const won = act(g, 0, { i: last[1] });
  const at = T.flip + 350;
  assert.deepEqual(hear(g, won, 0), [['card', 0], ['match', T.flip], ['win', at]]);
  assert.deepEqual(endings(g, won), [['win', at], ['lose', at], ['reveal', at], ['win', at]]);

  // Four pairs each: a tie, so both of them have won.
  let even = start('memory');
  for (const pair of all.slice(0, 4)) even = take(even, 0, pair);
  even = timeout(act(act(even, 0, { i: all[4][0] }), 0, { i: all[5][0] }));
  for (const pair of all.slice(4, 7)) even = take(even, 1, pair);
  even = act(even, 1, { i: last[0] });
  const tied = act(even, 1, { i: last[1] });
  assert.deepEqual(tied.winners, [0, 1]);
  assert.deepEqual(endings(even, tied).map((c) => c[0]), ['win', 'win', 'reveal', 'win']);
});

// ---- played all at once, or on a clock ----

const shakes = [['shake', 0], ['shake', Math.round(T.hands / 3)], ['shake', Math.round((2 * T.hands) / 3)], ['reveal', T.hands]];
const ROCK = 0;
const SCISSORS = 2;

test('rock paper scissors: three shakes, the hands, and who took the round', () => {
  const g = start('rps');
  const one = act(g, 0, { m: ROCK });
  for (const me of [0, 1, -1]) assert.deepEqual(hear(g, one, me), [['hop', 0]]);
  const shown = act(one, 1, { m: SCISSORS });
  const after = T.hands + 250;
  assert.deepEqual(hear(one, shown, 0), [...shakes, ['right', after]]);
  assert.deepEqual(hear(one, shown, 1), [...shakes, ['wrong', after]]);
  assert.deepEqual(hear(one, shown, -1), [...shakes, ['right', after]]);
  assert.deepEqual(hear(one, shown, -1, true), [...shakes, ['right', after]]);
  const tie = act(one, 1, { m: ROCK });
  for (const me of [0, 1, -1]) assert.deepEqual(hear(one, tie, me), [...shakes, ['draw', after]]);
  // The next round opens quietly.
  for (const me of [0, 1, -1]) silent(shown, timeout(shown), me);
});

test('rock paper scissors: the third round ends it', () => {
  let g = start('rps');
  for (let round = 0; round < 2; round++) g = timeout(act(act(g, 0, { m: ROCK }), 1, { m: SCISSORS }));
  const shown = act(act(g, 0, { m: ROCK }), 1, { m: SCISSORS });
  const over = timeout(shown);
  assert.ok(over.over);
  assert.deepEqual(hear(shown, over, 0), [['win', 350]]);
  assert.deepEqual(endings(shown, over), [['win', 350], ['lose', 350], ['reveal', 350], ['win', 350]]);
});

test('a pick made as the next round opens is still heard', () => {
  // A table's computer player can choose in the same change that the clock
  // opens the next round, so the marks of the last round are still in `was`.
  const rps = act(act(start('rps'), 0, { m: ROCK }), 1, { m: SCISSORS });
  assert.deepEqual(hear(rps, act(timeout(rps), 1, { m: ROCK }), 0), [['hop', 0]]);
  const quiz = act(act(start('quiz'), 0, { a: 0 }), 1, { a: 1 });
  assert.deepEqual(hear(quiz, act(timeout(quiz), 1, { a: 0 }), 0), [['card', 0], ['hop', 0]]);
  const vibe = act(act(start('vibe'), 0, { pick: 0 }), 1, { pick: 1 });
  assert.deepEqual(hear(vibe, act(timeout(vibe), 1, { pick: 0 }), 0), [['card', 0], ['hop', 0]]);
  // And a word solved in the change that deals it.
  const word = timeout(start('scramble'));
  const dealt = timeout(word);
  const solved = act(dealt, 1, { w: dealt.secret.Word });
  assert.deepEqual(hear(word, solved, 0), [['tiles', 0], ['reveal', 0]]);
  assert.deepEqual(hear(word, solved, 1), [['tiles', 0], ['right', 0]]);
});

test('quiz: others answering, then right or wrong, then the next question', () => {
  const g = start('quiz', 3);
  const right = g.secret.Correct;
  const wrong = (right + 1) % 4;
  const one = act(g, 1, { a: right });
  assert.deepEqual(hear(g, one, 0), [['hop', 0]]);
  silent(g, one, 1); // your own answer
  assert.deepEqual(hear(g, one, -1), [['hop', 0]]);
  const two = act(one, 0, { a: wrong });
  assert.deepEqual(hear(one, two, 2), [['hop', 0]]);
  const all = act(two, 2, { a: right });
  assert.deepEqual(hear(two, all, 0), [['wrong', 0]]);
  assert.deepEqual(hear(two, all, 1), [['right', 0]]);
  assert.deepEqual(hear(two, all, 2), [['right', 0]]);
  assert.deepEqual(hear(two, all, -1), [['reveal', 0]]);
  const next = timeout(all);
  for (const me of [0, 1, -1]) assert.deepEqual(hear(all, next, me), [['card', 0]]);
  // Out of time: one answered, one did not.
  const late = timeout(act(next, 1, { a: next.secret.Correct }));
  const waiting = act(next, 1, { a: next.secret.Correct });
  assert.deepEqual(hear(waiting, late, 0), [['wrong', 0]]);
  assert.deepEqual(hear(waiting, late, 1), [['right', 0]]);
  assert.deepEqual(hear(waiting, late, -1), [['reveal', 0]]);
});

// Lets the clock run out until the game is over; [the state before, the end].
function toTheEnd(g) {
  let was = g;
  while (!g.over) [was, g] = [g, timeout(g)];
  return [was, g];
}

test('quiz: how it ends', () => {
  const g = start('quiz');
  const [was, over] = toTheEnd(act(g, 0, { a: g.secret.Correct }));
  assert.deepEqual(over.winners, [0]);
  assert.deepEqual(hear(was, over, 0), [['win', 350]]);
  assert.deepEqual(endings(was, over), [['win', 350], ['lose', 350], ['reveal', 350], ['win', 350]]);
  const [before, none] = toTheEnd(start('quiz'));
  assert.deepEqual(none.winners, []);
  assert.deepEqual(endings(before, none).map((c) => c[0]), ['draw', 'draw', 'draw', 'draw']);
});

test('word scramble: tiles tipped out, and the word found or not', () => {
  const g = start('scramble', 3);
  const solved = act(g, 1, { w: g.secret.Word });
  assert.deepEqual(hear(g, solved, 1), [['right', 0]]);
  assert.deepEqual(hear(g, solved, 0), [['reveal', 0]]);
  assert.deepEqual(hear(g, solved, -1), [['reveal', 0]]);
  const next = timeout(solved);
  for (const me of [0, 1, -1]) assert.deepEqual(hear(solved, next, me), [['tiles', 0]]);
  const missed = timeout(next);
  for (const me of [0, 1, -1]) assert.deepEqual(hear(next, missed, me), [['miss', 0]]);

  const [was, over] = toTheEnd(missed);
  assert.deepEqual(endings(was, over), [['lose', 350], ['win', 350], ['reveal', 350], ['win', 350]]);
  const [before, none] = toTheEnd(start('scramble'));
  assert.deepEqual(endings(before, none).map((c) => c[0]), ['draw', 'draw', 'draw', 'draw']);
});

test('quiz and word scramble taken in turns on one phone', () => {
  for (const id of TAKEN_IN_TURNS) {
    const deal = id === 'quiz' ? 'card' : 'tiles';
    const answer = (game, ok) => (id === 'quiz' ? { a: (game.secret.Correct + (ok ? 0 : 1)) % 4 } : { w: game.secret.Word });
    const phone = (was, g) => hear(was, g, -1, true);
    const g = start(id, 2, { turns: true });
    silent(null, g, -1, true);
    let shown = act(g, 0, { ready: true });
    assert.deepEqual(phone(g, shown), [[deal, 0]]);
    let was = shown;
    shown = act(was, 0, answer(was, true));
    assert.deepEqual(phone(was, shown), [['right', 0]], id);
    was = shown;
    shown = act(was, 0, { ready: true });
    assert.deepEqual(phone(was, shown), [[deal, 0]]);
    // The second player: a wrong answer, or out of time on a word.
    was = shown;
    shown = id === 'quiz' ? act(was, 1, answer(was, false)) : timeout(was);
    assert.deepEqual(phone(was, shown), [[id === 'quiz' ? 'wrong' : 'miss', 0]]);
    // On to the last one; the button after it ends the game.
    while ((shown.num ?? shown.round) < shown.total) {
      shown = act(shown, shown.turn, { ready: true });
      shown = timeout(shown);
    }
    const over = act(shown, shown.turn, { ready: true });
    assert.ok(over.over);
    assert.deepEqual(phone(shown, over), [['win', 350]]);
  }
});

// The next number out of the drum is n.
const calling = (g, n) => {
  g.secret.Bag = [n - 1, ...g.secret.Bag.filter((v) => v !== n - 1)];
  return timeout(g);
};

test('tambola: a ball rolls out, and a number of yours is dabbed', () => {
  const g = start('tambola', 3);
  const [mine] = g.tickets[0];
  const out = calling(g, mine);
  const theirs = g.tickets[1].includes(mine);
  assert.deepEqual(hear(g, out, 0), [['ball', 0], ['daub', 380]]);
  assert.deepEqual(hear(g, out, 1), theirs ? [['ball', 0], ['daub', 380]] : [['ball', 0]]);
  assert.deepEqual(hear(g, out, -1), [['ball', 0]]);
  assert.deepEqual(hear(g, out, -1, true), [['ball', 0], ['daub', 380]]);

  const nobody = Array.from({ length: 90 }, (_, i) => i + 1).find((n) => !g.tickets.flat().includes(n));
  const blank = calling(structuredClone(g), nobody);
  for (const me of [0, 1, -1]) assert.deepEqual(hear(g, blank, me), [['ball', 0]]);
  assert.deepEqual(hear(g, blank, -1, true), [['ball', 0]]);
});

test('tambola: a prize claimed, the full house, and an empty drum', () => {
  const g = start('tambola');
  g.called.push(...g.tickets[0].slice(0, 5));
  const top = act(g, 0, { claim: 'top' });
  for (const me of [0, 1, -1]) assert.deepEqual(hear(g, top, me), [['claim', 0]]);
  const early = act(top, 0, { claim: 'early5' });
  assert.deepEqual(hear(top, early, 1), [['claim', 0]]);

  const full = set(early, { called: g.tickets[0] });
  const won = act(full, 0, { claim: 'full' });
  assert.ok(won.over);
  assert.deepEqual(hear(full, won, 0), [['claim', 0], ['win', 350]]);
  assert.deepEqual(endings(full, won), [['win', 350], ['lose', 350], ['reveal', 350], ['win', 350]]);

  const empty = set(start('tambola'), { secret: { Bag: [], Next: NOW } });
  const drawn = timeout(empty);
  assert.deepEqual(hear(empty, drawn, 0), [['draw', 350]]);
  const scored = set(empty, { scores: [0, 15] });
  assert.deepEqual(endings(scored, timeout(scored)).map((c) => c[0]), ['lose', 'win', 'reveal', 'win']);
});

// ---- for getting to know someone ----

test('vibe check: picks, a match or not, the next question, and the end together', () => {
  let g = start('vibe');
  const one = act(g, 0, { pick: 1 });
  for (const me of [0, 1, -1]) assert.deepEqual(hear(g, one, me), [['hop', 0]]);
  const same = act(one, 1, { pick: 1 });
  const differ = act(one, 1, { pick: 0 });
  for (const me of [0, 1, -1]) {
    assert.deepEqual(hear(one, same, me), [['match', 0]]);
    assert.deepEqual(hear(one, differ, me), [['reveal', 0]]);
    assert.deepEqual(hear(same, timeout(same), me), [['card', 0]]);
  }
  g = same;
  while (g.round < g.total) g = act(act(timeout(g), 0, { pick: 0 }), 1, { pick: 0 });
  const over = timeout(g);
  assert.ok(over.over);
  for (const me of [0, 1, -1]) assert.deepEqual(hear(g, over, me), [['win', 350]]);
});

test('deep talk: a card drawn, whose turn it is, and the end together', () => {
  let g = start('talk', 3);
  const second = act(g, 0, { next: true });
  assert.deepEqual(hear(g, second, 0), [['card', 0]]);
  assert.deepEqual(hear(g, second, 1), [['card', 0], ['turn', 250]]);
  assert.deepEqual(hear(g, second, 2), [['card', 0]]);
  assert.deepEqual(hear(g, second, -1), [['card', 0]]);
  g = second;
  while (g.round < g.total) g = act(g, g.turn, { next: true });
  const over = act(g, g.turn, { next: true });
  assert.ok(over.over);
  for (const me of [0, 1, 2, -1]) assert.deepEqual(hear(g, over, me), [['win', 350]]);
});

test('truth or dare: a card, then the bottle spins to the next player', () => {
  const g = start('tod', 3);
  const asked = act(g, 0, { pick: 'truth' });
  for (const me of [0, 1, -1]) assert.deepEqual(hear(g, asked, me), [['card', 0]]);
  for (const [data, sound] of [[{ done: true }, 'done'], [{ skip: true }, 'hop']]) {
    const passed = act(asked, 0, data);
    const spun = [[sound, 0], ['spin', 250]];
    assert.deepEqual(hear(asked, passed, 0), spun);
    // Your turn, once the bottle has stopped.
    assert.deepEqual(hear(asked, passed, 1), [...spun, ['turn', 250 + SPIN + 250]]);
    assert.deepEqual(hear(asked, passed, 2), spun);
    assert.deepEqual(hear(asked, passed, -1), spun);
  }
  let last = g;
  while (last.round < last.total || last.phase === 'choose') {
    last = act(last, last.turn, last.phase === 'choose' ? { pick: 'dare' } : { done: true });
  }
  const over = act(last, last.turn, { done: true });
  assert.ok(over.over);
  for (const me of [0, 1, 2, -1]) assert.deepEqual(hear(last, over, me), [['done', 0], ['win', 350]]);
});

// ---- whole games ----

// Moves worth trying for p, chosen here so as not to lean on how the computer
// players choose.
function tries(g, p, rnd) {
  const each = (n, move) => Array.from({ length: n }, (_, i) => move(i));
  const any = {
    tictactoe: () => each(9, (i) => ({ i })),
    connect4: () => each(7, (c) => ({ c })),
    reversi: () => g.valid.map((i) => ({ i })),
    dots: () => [...each(20, (i) => ({ k: 'h', i })), ...each(20, (i) => ({ k: 'v', i }))],
    memory: () => each(16, (i) => ({ i })),
    snakes: () => [{}],
    ludo: () => (g.phase === 'roll' ? [{ roll: true }] : g.movable.map((tok) => ({ tok }))),
    rps: () => [{ m: rnd(3) }],
    quiz: () => [{ a: rnd(4) }],
    scramble: () => (rnd(6) ? [] : [{ w: g.secret.Word }]),
    tambola: () => ['early5', 'top', 'middle', 'bottom', 'full'].map((claim) => ({ claim })),
    vibe: () => [{ pick: rnd(2) }],
    talk: () => [{ next: true }],
    tod: () => (g.phase === 'choose' ? [{ pick: rnd(2) ? 'truth' : 'dare' }] : [rnd(3) ? { done: true } : { skip: true }]),
  }[g.id]();
  return any.map((move, i) => [rnd(1000) + i / 100, move]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
}

// Every change in one game played out at random, as [before, after].
function playOut(id, n, turns, seed) {
  const rnd = seeded(seed);
  let now = NOW;
  let g = newGame(id, n, turns, rnd, now);
  const changes = [];
  const moved = (from) => {
    const p = from.turn >= 0 ? from.turn : rnd(from.n);
    if (from.waiting || (from.turns && from.reveal)) return play(from, p, { ready: true }, rnd, now).state;
    for (const move of tries(from, p, rnd)) {
      const after = play(from, p, move, rnd, now).state;
      if (after) return after;
    }
  };
  for (let i = 0; i < 20_000 && !g.over; i++) {
    now += 200 + rnd(2000);
    let after = tick(g, rnd, now);
    // Now and then the clock and a move land together, as at a table.
    if (after && !after.over && rnd(3) === 0) after = moved(after) ?? after;
    after ??= moved(g);
    if (after) {
      changes.push([g, after]);
      g = after;
    }
  }
  assert.ok(g.over, `${id} for ${n} did not end`);
  return changes;
}

// Those heard at the start of something that goes on moving, and for how long.
const MOVING = { dice: T.tumble, climb: T.jump, slide: T.jump, rope: T.rope, spin: SPIN };

test('whole games: every change is heard rightly by each listener', () => {
  const reached = new Set();
  for (const { id, min, max } of CATALOG) {
    const heard = new Set();
    for (const n of new Set([min, max])) {
      for (const turns of TAKEN_IN_TURNS.includes(id) ? [false, true] : [false]) {
        for (let seed = 1; seed <= 12; seed++) {
          // Passed round, the phone is for all; at a table each hears their own.
          const listeners = turns ? [[-1, true]] : [[0, false], [1, false], [n - 1, false], [-1, false], [-1, true]];
          for (const [was, g] of playOut(id, n, turns, seed)) {
            for (const [me, together] of listeners) {
              const where = `${id} for ${n}, seed ${seed}, me ${me}${together ? ' together' : ''}: ${JSON.stringify(view(was))} -> ${JSON.stringify(view(g))}`;
              const got = cues(id, was, g, me, together);
              assert.deepEqual(cues(id, view(was), view(g), me, together), got, `the secrets change what is heard: ${where}`);
              assert.deepEqual(cues(id, view(g), view(g), me, together), [], `unchanged, yet heard: ${where}`);
              for (const c of got) {
                assert.ok(SOUND_NAMES.includes(c.sound), `no such sound as ${c.sound}: ${where}`);
                assert.ok(Number.isInteger(c.at) && c.at >= 0 && c.at < 4000, `${c.sound} at ${c.at}: ${where}`);
                heard.add(c.sound);
                reached.add(c.sound);
              }
              assert.equal(new Set(got.map((c) => `${c.sound} ${c.at}`)).size, got.length, `twice at once: ${where}`);

              const mine = !g.over && !together && me >= 0 && g.turn === me && was.turn !== me;
              assert.equal(got.filter((c) => c.sound === 'turn').length, mine ? 1 : 0, `whose turn: ${where}`);
              if (g.over) {
                const won = g.coop || (g.winners.length > 0 && (together || g.winners.includes(me)));
                const end = won ? 'win' : !g.winners.length ? 'draw' : me < 0 ? 'reveal' : 'lose';
                assert.equal(got.at(-1)?.sound, end, `the end: ${where}`);
              } else {
                assert.ok(!got.some((c) => ['win', 'lose'].includes(c.sound)), `not over: ${where}`);
              }
              // The chime for a turn or an end waits for what is still moving.
              if (g.over || mine) {
                for (const c of got.slice(0, -1)) {
                  assert.ok(got.at(-1).at >= c.at + (MOVING[c.sound] ?? 0), `${got.at(-1).sound} before ${c.sound} is over: ${where}`);
                }
              }
              // Only two kinds of change go by without a sound: a new round of
              // Rock Paper Scissors, and your own quiz answer before the rest.
              if (!got.length) {
                const newRound = id === 'rps' && g.round !== was.round;
                const ownAnswer = id === 'quiz' && !g.reveal && g.num === was.num && g.answered[me] && !was.answered[me];
                assert.ok(newRound || ownAnswer, `nothing heard: ${where}`);
              }
            }
          }
        }
      }
    }
    assert.ok(heard.size > 0, `${id} is silent`);
  }
  // The screens play these themselves, as a clock runs low or a finger draws a
  // rope out: no change in a game says them.
  const byHand = ['tick', 'grab', 'creak1', 'creak2', 'creak3', 'snap', 'letgo'];
  for (const name of SOUND_NAMES) if (!byHand.includes(name)) assert.ok(reached.has(name), `${name} was never heard`);
});
