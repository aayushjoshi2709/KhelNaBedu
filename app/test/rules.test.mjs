// The game rules (src/rules), tested as the server runs them: the same plain
// script that `npm run rules` writes for it. From app/:  npm test
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { bundle, OUT } from '../scripts/build-rules.mjs';

const rules = new Function(`${bundle()}return rules;`)();
const { CATALOG, OFFLINE_GAMES, TAKEN_IN_TURNS, computerTurn, move, newGame, play, revive, server, tick, wakeAt } = rules;

const rnd = (n) => Math.floor(Math.random() * n);
const NOW = 1_000_000;
const start = (id, n, turns = false) => newGame(id, n, turns, rnd, NOW);

// Plays p's move, which must be allowed.
function act(g, p, data, now = NOW) {
  const result = play(g, p, data, rnd, now);
  assert.equal(result.error, undefined, `${g.id}: player ${p} ${JSON.stringify(data)}: ${result.error}`);
  return result.state;
}
const refused = (g, p, data, now = NOW) => play(g, p, data, rnd, now).error;

test('the server has the rules as they are now (else: npm run rules)', () => {
  assert.equal(readFileSync(OUT, 'utf8') === bundle(), true, 'server/internal/games/rules.gen.js is out of date');
});

test('tic-tac-toe: three in a row wins, and only on your turn', () => {
  let g = start('tictactoe', 2);
  assert.equal(refused(g, 1, { i: 0 }), 'Not your turn');
  for (const [p, i] of [[0, 0], [1, 3], [0, 1], [1, 4], [0, 2]]) g = act(g, p, { i });
  assert.ok(g.over);
  assert.deepEqual(g.winners, [0]);
  assert.equal(refused(g, 1, { i: 8 }), 'The game is over');
});

test('connect four: the winning discs are named, both rows when one disc makes two', () => {
  let g = start('connect4', 2);
  for (let i = 0; i < 3; i++) g = act(act(g, 0, { c: 0 }), 1, { c: 1 });
  g = act(g, 0, { c: 0 });
  assert.deepEqual(g.winners, [0]);
  assert.deepEqual([...g.line].sort((a, b) => a - b), [14, 21, 28, 35]);

  const two = start('connect4', 2);
  for (const i of [14, 15, 16, 24, 31, 38]) two.board[i] = 1;
  for (const i of [21, 22, 23, 28, 29, 30, 35, 36, 37]) two.board[i] = 2;
  const after = act(two, 0, { c: 3 });
  assert.deepEqual([...after.line].sort((a, b) => a - b), [14, 15, 16, 17, 24, 31, 38]);
});

test('reversi: four opening moves, and the discs turn over', () => {
  const g = start('reversi', 2);
  assert.equal(g.valid.length, 4);
  const after = act(g, 0, { i: g.valid[0] });
  assert.deepEqual(after.score, [4, 1]);
  assert.equal(after.turn, 1);
});

test('dots & boxes: closing a box gives another turn', () => {
  let g = start('dots', 2);
  g = act(g, 0, { k: 'h', i: 0 });
  g = act(g, 1, { k: 'h', i: 4 });
  g = act(g, 0, { k: 'v', i: 0 });
  g = act(g, 1, { k: 'v', i: 1 });
  assert.equal(g.boxes[0], 2);
  assert.deepEqual(g.scores, [0, 1]);
  assert.equal(g.turn, 1);
});

test('memory: a mismatch turns back after a moment, and no card can be turned meanwhile', () => {
  let g = start('memory', 2);
  const b = g.secret.Cards.findIndex((c) => c !== g.secret.Cards[0]);
  g = act(act(g, 0, { i: 0 }), 0, { i: b });
  assert.equal(refused(g, 0, { i: 15 }), 'Wait for the cards to flip back');
  assert.equal(tick(g, rnd, NOW), null);
  g = tick(g, rnd, wakeAt(g));
  assert.equal(g.show[0], -1);
  assert.equal(g.turn, 1);
});

test('ludo: landing on a token sends it home, but not on a star', () => {
  const on = (mine, theirs) => {
    const g = start('ludo', 2);
    g.tok[0][0] = mine;
    g.tok[1][0] = theirs; // the other player counts from square 26
    Object.assign(g, { dice: 1, phase: 'move', movable: [0] });
    return act(g, 0, { tok: 0 });
  };
  const caught = on(3, 30); // square 4
  assert.equal(caught.tok[1][0], -1);
  assert.equal(caught.turn, 0, 'a capture plays again');
  assert.equal(on(7, 34).tok[1][0], 34); // square 8, a star
  const g = start('ludo', 2);
  assert.equal(refused(g, 0, { tok: 0 }), 'Roll the dice first');
});

test('quiz: quicker right answers score, shown once everyone has answered', () => {
  let g = start('quiz', 2);
  g = act(g, 0, { a: g.secret.Correct });
  assert.equal(g.reveal, false);
  assert.equal(g.correct, -1);
  g = act(g, 1, { a: (g.secret.Correct + 1) % 4 });
  assert.equal(g.reveal, true);
  assert.ok(g.scores[0] >= 10 && g.scores[1] === 0);
  while (!g.over) g = tick(g, rnd, wakeAt(g));
  assert.deepEqual(g.winners, [0]);
});

test('a game in which nobody scores has no winner', () => {
  let g = start('quiz', 3);
  while (!g.over) g = tick(g, rnd, wakeAt(g));
  assert.deepEqual(g.winners, []);
});

test('word scramble: the first right word takes the point', () => {
  let g = start('scramble', 3);
  assert.notEqual(g.letters, g.secret.Word);
  assert.equal(refused(g, 1, { w: 'zzzz' }), 'Not the word, try again');
  g = act(g, 2, { w: ` ${g.secret.Word.toLowerCase()} ` });
  assert.equal(g.scores[2], 1);
  assert.equal(g.answer, g.secret.Word);
});

test('a move made of anything else is refused, not thrown', () => {
  for (const { id, min } of CATALOG) {
    if (id === 'snakes') continue; // there is only one thing to do, so any move rolls
    const g = start(id, min);
    for (const value of [{ toString: 1 }, { valueOf: 1 }, [1], 1.5, '__proto__', null]) {
      for (const key of ['i', 'c', 'k', 'roll', 'tok', 'claim', 'a', 'w', 'm', 'pick', 'next', 'done']) {
        const result = play(g, Math.max(0, g.turn), { [key]: value }, rnd, NOW);
        assert.equal(typeof result.error, 'string', `${id}: ${key}=${JSON.stringify(value)} was accepted`);
      }
    }
  }
});

test('tambola: a prize is claimed once, and only when the numbers are out', () => {
  let g = start('tambola', 2);
  assert.equal(refused(g, 0, { claim: 'top' }), 'Not yet, check your ticket');
  assert.equal(refused(g, 0, { claim: 'toString' }), 'That move is not allowed');
  g.called.push(...g.tickets[0].slice(0, 5));
  g = act(act(g, 0, { claim: 'top' }), 0, { claim: 'early5' });
  assert.equal(g.scores[0], 25);
  assert.equal(refused(g, 1, { claim: 'top' }), 'Someone already claimed that');
  while (!g.over) g = tick(g, rnd, wakeAt(g));
  assert.equal(g.secret.Bag.length, 0);
});

test('rock paper scissors: first to three', () => {
  let g = start('rps', 2);
  for (let round = 0; round < 3; round++) {
    g = act(act(g, 0, { m: 0 }), 1, { m: 2 });
    g = tick(g, rnd, wakeAt(g));
  }
  assert.deepEqual(g.winners, [0]);
});

test('vibe check: eight questions, counting the matches, with no winner', () => {
  let g = start('vibe', 2);
  while (!g.over) {
    g = act(g, 0, { pick: 1 });
    assert.deepEqual(g.picks, [], 'picks stay hidden until both have picked');
    g = act(g, 1, { pick: 1 });
    g = tick(g, rnd, wakeAt(g));
  }
  assert.equal(g.matches, 8);
  assert.ok(g.coop && g.winners.length === 0);
});

test('truth or dare: three prompts each, taken in turns', () => {
  let g = start('tod', 3);
  assert.equal(refused(g, 0, { done: true }), 'Pick truth or dare');
  while (!g.over) {
    g = act(g, g.turn, { pick: rnd(2) ? 'truth' : 'dare' });
    assert.ok(g.prompt);
    g = act(g, g.turn, { done: true });
  }
  assert.deepEqual(g.done, [3, 3, 3]);
});

test('deep talk: twelve cards, from light to personal', () => {
  let g = start('talk', 2);
  const seen = [g.level];
  while (!g.over) {
    g = act(g, g.turn, { next: true });
    if (!g.over) seen.push(g.level);
  }
  assert.deepEqual(seen, [1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3]);
});

test('computer players finish every game', () => {
  for (const { id, min, max } of CATALOG) {
    for (const n of new Set([min, max])) {
      for (const turns of TAKEN_IN_TURNS.includes(id) ? [false, true] : [false]) {
        let now = NOW;
        let g = newGame(id, n, turns, rnd, now);
        const seats = [...Array(n).keys()];
        for (let i = 0; i < 20_000 && !g.over; i++) {
          now += 1000;
          if (g.waiting || (g.turns && g.reveal)) g = move(g, g.turn, { ready: true }, rnd, now);
          else g = computerTurn(g, seats, rnd, now) ?? g;
          g = tick(g, rnd, now) ?? g;
        }
        assert.ok(g.over, `${id} for ${n}${turns ? ' in turns' : ''} did not end`);
      }
    }
  }
});

test("a question or word taken in turns is one player's alone", () => {
  for (const id of TAKEN_IN_TURNS) {
    let g = newGame(id, 3, true, rnd, 0);
    assert.equal(g.waiting, true);
    assert.equal(wakeAt(g), 0, 'no clock runs before the first player is ready');
    const answer = (game) => (id === 'quiz' ? { a: game.secret.Correct } : { w: game.secret.Word });
    g = act(g, 0, { ready: true }, 0);
    assert.equal(refused(g, 1, answer(g), 1000), 'Not your turn');
    g = act(g, 0, answer(g), 1000);
    assert.ok(g.reveal && g.scores[0] > 0);
    assert.equal(tick(g, rnd, 1e9), null, 'the answer stays up until the next player is ready');
    g = act(g, 0, { ready: true }, 2000);
    assert.equal(g.turn, 1);
    g = tick(g, rnd, wakeAt(g)); // out of time: shown, and nobody scores
    assert.ok(g.reveal && g.scores[1] === 0);
    assert.equal(g.total % g.n, 0, 'everyone gets the same number');
  }
});

test('what the server calls: a state goes in as text and comes back as text', () => {
  const g = server.start('tictactoe', 2, NOW);
  const moved = JSON.parse(server.act('tictactoe', g, 0, '{"i":4}', NOW));
  assert.equal(JSON.parse(moved.state).board[4], 1);
  assert.deepEqual(JSON.parse(server.act('tictactoe', g, 1, '{"i":4}', NOW)), { error: 'Not your turn' });
  assert.deepEqual(JSON.parse(server.act('tictactoe', g, 0, 'nonsense', NOW)), { error: 'That move is not allowed' });
  assert.equal(server.tick('tictactoe', g, NOW), '');
  assert.equal(server.wake('tictactoe', g), 0);
  assert.equal(JSON.parse(server.bot('tictactoe', g, 0)).length, 9);
  assert.equal(JSON.parse(server.catalog()).length, CATALOG.length);
  assert.equal(OFFLINE_GAMES.length, 11);
});

test('a table saved before the rules moved here still plays', () => {
  const old = { id: 'memory', secret: { Cards: [0], Open: null, HideAt: '0001-01-01T00:00:00Z', Found: 0 } };
  assert.equal(revive(old).secret.HideAt, 0);
  assert.deepEqual(old.secret.Open, []);
  const waiting = revive({ id: 'quiz', secret: { End: '2026-12-29T15:00:00.123456789+05:30' } });
  assert.equal(waiting.secret.End, Date.parse('2026-12-29T09:30:00.123Z'));
});

// ---- the computer's levels (src/rules/bots.ts) ----

// The same moves every run, so a comparison of levels cannot fail by bad luck.
const seeded = (seed) => (n) => {
  seed = (seed * 48271) % 2147483647;
  return seed % n;
};

// A game between two computer players, `levels[p]` in seat p: the winning level,
// or 'draw'. 'any' plays whatever is allowed, with no thought at all.
function match(id, levels, rnd) {
  let now = NOW;
  let g = newGame(id, 2, false, rnd, now);
  for (let i = 0; i < 5000 && !g.over; i++) {
    now += 1000;
    // where both play at once, neither always goes first
    for (const p of g.turn < 0 ? [i % 2, 1 - (i % 2)] : [g.turn]) {
      if (levels[p] === 'any') {
        const empty = g.board.flatMap((v, at) => (v ? [] : [at]));
        g = move(g, p, { i: empty[rnd(empty.length)] }, rnd, now) ?? g;
      } else g = computerTurn(g, [p], rnd, now, levels[p]) ?? g;
    }
    g = tick(g, rnd, now) ?? g;
  }
  assert.ok(g.over, `${id} did not end`);
  return g.winners.length === 1 ? levels[g.winners[0]] : 'draw';
}

// How many of `games` each of two levels wins, taking turns to start.
function versus(id, a, b, games, seed = 1) {
  const rnd = seeded(seed);
  const won = { [a]: 0, [b]: 0, draw: 0 };
  for (let i = 0; i < games; i++) won[match(id, i % 2 ? [b, a] : [a, b], rnd)]++;
  return won;
}

test('every game has levels but those of pure luck and those never played against the computer', () => {
  const without = CATALOG.filter((g) => !rules.hasLevels(g.id)).map((g) => g.id);
  assert.deepEqual(without, ['vibe', 'talk', 'tod', 'snakes', 'rps']);
  assert.equal(rules.hasLevels('toString'), false);
});

test('the level left out, or unknown, is medium', () => {
  const g = start('connect4', 2);
  const medium = rules.botMoves(g, 0, seeded(5), 'medium');
  assert.deepEqual(rules.botMoves(g, 0, seeded(5)), medium);
  assert.deepEqual(rules.botMoves(g, 0, seeded(5), 'impossible'), medium);
});

test('tic-tac-toe: the hard computer never loses, and takes what a careless player leaves', () => {
  const won = versus('tictactoe', 'hard', 'any', 300);
  assert.equal(won.any, 0);
  assert.ok(won.hard > 200, `hard won only ${won.hard} of 300`);
  assert.equal(versus('tictactoe', 'hard', 'hard', 20).draw, 20);
});

test('tic-tac-toe: medium takes a win, else stops one', () => {
  const on = (board) => ({ ...start('tictactoe', 2), board, turn: 1 });
  for (let seed = 1; seed <= 40; seed++) {
    // O can finish the bottom row, and X threatens the top one
    assert.equal(rules.botMoves(on([1, 1, 0, 1, 0, 0, 2, 2, 0]), 1, seeded(seed), 'medium')[0].i, 8);
    assert.equal(rules.botMoves(on([1, 1, 0, 0, 2, 0, 0, 0, 0]), 1, seeded(seed), 'medium')[0].i, 2);
  }
});

test('connect four: with every move lost, hard still stops the four that is open', () => {
  // X has three along each of the two bottom rows, both open in the first column
  const g = { ...start('connect4', 2), turn: 1 };
  for (const i of [29, 30, 31, 36, 37, 38]) g.board[i] = 1;
  for (const i of [32, 39]) g.board[i] = 2;
  for (let seed = 1; seed <= 8; seed++) assert.equal(rules.botMoves(g, 1, seeded(seed), 'hard')[0].c, 0);
});

test('connect four: hard does not go back to a move it has seen lose', () => {
  // rows top to bottom; X to move, and the third column loses by force, which a
  // look cut short must not forget
  const g = start('connect4', 2);
  g.board = [
    '...X...',
    '...O...',
    '..XXO..',
    '..OOX..',
    '.OOOX..',
    '.XOXXXO',
  ].join('').split('').map((c) => (c === 'X' ? 1 : c === 'O' ? 2 : 0));
  g.turn = 0;
  for (let seed = 1; seed <= 12; seed++) assert.notEqual(rules.botMoves(g, 0, seeded(seed), 'hard')[0].c, 2);
});

test('connect four: medium does not hand the other side a win', () => {
  // X has three along the second row up: a disc in the fourth column would let
  // X put the fourth on top of it
  const g = { ...start('connect4', 2), turn: 1 };
  for (const i of [28, 29, 30]) g.board[i] = 1;
  for (const i of [35, 36]) g.board[i] = 2;
  g.board[37] = 1;
  for (let seed = 1; seed <= 40; seed++) {
    assert.notEqual(rules.botMoves(g, 1, seeded(seed), 'medium')[0].c, 3);
  }
});

test('the board games: a harder computer beats an easier one far more often than not', () => {
  for (const [id, a, b, games, atLeast] of [
    ['connect4', 'hard', 'easy', 20, 18],
    ['connect4', 'hard', 'medium', 20, 15],
    ['connect4', 'medium', 'easy', 40, 32],
    ['reversi', 'hard', 'easy', 10, 9],
    ['reversi', 'hard', 'medium', 10, 8],
    ['dots', 'hard', 'easy', 20, 18],
    ['dots', 'hard', 'medium', 20, 15],
    ['dots', 'medium', 'easy', 40, 32],
    ['memory', 'hard', 'easy', 40, 34],
    ['memory', 'hard', 'medium', 40, 28],
    ['memory', 'medium', 'easy', 40, 28],
  ]) {
    const won = versus(id, a, b, games);
    assert.ok(won[a] >= atLeast, `${id}: ${a} won ${won[a]} of ${games} against ${b}, who won ${won[b]}`);
  }
});

test('the games of chance and speed: a harder computer comes out ahead', () => {
  // Ludo and Tambola are mostly luck, so the levels are closer there.
  for (const [id, a, b, games, atLeast] of [
    ['ludo', 'hard', 'easy', 200, 110],
    ['tambola', 'hard', 'easy', 200, 100],
    ['quiz', 'hard', 'easy', 20, 17],
    ['scramble', 'hard', 'easy', 20, 17],
  ]) {
    const won = versus(id, a, b, games);
    assert.ok(won[a] >= atLeast && won[a] > won[b], `${id}: ${a} won ${won[a]} of ${games} against ${b}, who won ${won[b]}`);
  }
});

test('memory: the computer knows only what has been shown', () => {
  const rnd = seeded(3);
  let g = start('memory', 2);
  let now = NOW;
  for (let i = 0; i < 12; i++) {
    g = computerTurn(g, [g.turn], rnd, now, 'medium') ?? g;
    g = tick(g, rnd, (now += 2000)) ?? g;
  }
  // swap round the cards nobody has seen
  const seen = new Set(g.secret.Seen.map(([at]) => at));
  const unseen = g.show.flatMap((card, at) => (card === -1 && !seen.has(at) ? [at] : []));
  assert.ok(unseen.length > 1 && !g.over);
  const other = structuredClone(g);
  unseen.forEach((at, i) => (other.secret.Cards[at] = g.secret.Cards[unseen[(i + 1) % unseen.length]]));
  assert.notDeepEqual(other.secret.Cards, g.secret.Cards);
  for (const level of ['easy', 'medium', 'hard']) {
    assert.deepEqual(rules.botMoves(other, g.turn, seeded(9), level), rules.botMoves(g, g.turn, seeded(9), level));
  }
});

test('every level finishes every game it plays, for as few and as many as can', () => {
  for (const { id, min, max } of CATALOG.filter((g) => rules.hasLevels(g.id))) {
    for (const n of new Set([min, max])) {
      for (const level of ['easy', 'hard']) {
        const rnd = seeded(7);
        let now = NOW;
        let g = newGame(id, n, false, rnd, now);
        const seats = [...Array(n).keys()];
        for (let i = 0; i < 20_000 && !g.over; i++) {
          now += 1000;
          g = computerTurn(g, seats, rnd, now, level) ?? g;
          g = tick(g, rnd, now) ?? g;
        }
        assert.ok(g.over, `${id} for ${n} at ${level} did not end`);
      }
    }
  }
});
