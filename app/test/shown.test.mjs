// What the player has seen of a game (useShown) and what of it is still to be
// heard (useCues), when one change follows hard on another.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';

// Enough of React to call a hook again and again, running its effects.
function hooks() {
  const slots = [];
  const due = [];
  let at = 0;
  const react = {
    useRef: (first) => (slots[at++] ??= { current: first }),
    useState: (first) => {
      const slot = (slots[at++] ??= { value: first });
      return [slot.value, (next) => (slot.value = typeof next === 'function' ? next(slot.value) : next)];
    },
    useEffect: (run, deps) => {
      const slot = slots[at];
      if (!slot || deps.some((d, i) => !Object.is(d, slot.deps[i]))) due.push(run);
      slots[at++] = { deps };
    },
  };
  const render = (hook) => {
    at = 0;
    const out = hook();
    due.splice(0).forEach((run) => run());
    return out;
  };
  return { react, render };
}

function load(path, modules, clock) {
  const source = readFileSync(new URL(path, import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
  const module = { exports: {} };
  new Function('module', 'exports', 'require', 'setTimeout', 'clearTimeout', 'Date', outputText)(
    module, module.exports, (from) => modules[from], () => 0, () => {}, clock,
  );
  return module.exports;
}

test('a movement holds the view until it is over, but never into the next game', () => {
  let now = 1000;
  const { react, render } = hooks();
  const { useShown } = load('../src/fx/useShown.ts', { react, '../ui': { useReducedMotion: () => false } }, { now: () => now });
  // Anything a player does moves for a second; a finished game's next one does not.
  const lasts = (was, g) => (was.over || was.pos === g.pos ? 0 : 1000);
  const see = (g) => render(() => useShown(g, lasts));

  const start = { id: 'snakes', pos: 1, over: false };
  const moved = { id: 'snakes', pos: 5, over: false };
  assert.equal(see(start), start);
  assert.equal(see(moved), start, 'the throw is still playing');
  const talked = { ...moved };
  assert.equal(see(talked), start, 'a change that moves nothing lets it finish');
  now += 1100;
  assert.equal(see(talked), talked);

  const won = { id: 'snakes', pos: 100, over: true };
  assert.equal(see(won), talked, 'the winning throw plays out');
  now += 200;
  const again = { id: 'snakes', pos: 1, over: false };
  assert.equal(see(again), again, 'the next game is shown at once');
});

test('the next game drops what the last one had still to sound', () => {
  const heard = [];
  const { react, render } = hooks();
  const { useCues } = load(
    '../src/fx/useCues.ts',
    {
      react,
      '../ui': { useReducedMotion: () => false },
      './cues': { cues: (id, was, g) => [{ sound: g.over ? 'win' : 'start', at: 0 }], lasts: () => 0 },
      './sound': { sfx: (name) => heard.push(name), quiet: () => heard.push('quiet') },
      './useShown': { useShown: (g) => g },
    },
    { now: () => 0 },
  );
  const see = (g) => render(() => useCues('snakes', g, 0));

  see({ over: false });
  see({ over: true });
  see({ over: false });
  assert.deepEqual(heard, ['start', 'win', 'quiet', 'start']);
});
