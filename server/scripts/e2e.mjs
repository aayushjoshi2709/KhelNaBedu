// End-to-end check of the things unit tests cannot see: several server
// instances sharing Postgres and Redis, players at one table connected to
// different instances, timers, scale-down and a crashed instance.
//
//   go build -o /tmp/gameroom ./cmd/server && node scripts/e2e.mjs /tmp/gameroom
//
// Needs local Postgres (database "gameroom") and Redis. Uses Redis db 9.
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

const bin = process.argv[2];
if (!bin) throw new Error('usage: node scripts/e2e.mjs <server binary>');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const env = {
  ...process.env,
  JWT_SECRET: 'e2e-secret-e2e-secret',
  REDIS_URL: process.env.REDIS_URL ?? 'redis://localhost:6379/9',
  DATABASE_URL: process.env.DATABASE_URL ?? 'postgres://localhost:5432/gameroom?sslmode=disable',
};

const servers = {};
async function start(port, extra = {}) {
  const p = spawn(bin, [], { env: { ...env, PORT: String(port), ...extra }, stdio: ['ignore', 'inherit', 'inherit'] });
  servers[port] = p;
  for (let i = 0; i < 50; i++) {
    try {
      if ((await fetch(`http://localhost:${port}/healthz`)).ok) return p;
    } catch {}
    await sleep(100);
  }
  throw new Error(`server on ${port} did not start`);
}

async function api(port, path, body, token) {
  const res = await fetch(`http://localhost:${port}${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json() };
}

// A test player: keeps the newest room snapshot and every message received.
function connect(port, token) {
  const ws = new WebSocket(`ws://localhost:${port}/ws?token=${token}`);
  const p = { ws, log: [], room: null, closed: false };
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    p.log.push(m);
    if (m.t === 'room' && (!p.room || m.room.v >= p.room.v)) p.room = m.room;
  };
  ws.onclose = () => (p.closed = true);
  p.send = (m) => ws.send(JSON.stringify(m));
  p.act = (data) => p.send({ t: 'act', data });
  p.opened = new Promise((res, rej) => ((ws.onopen = res), (ws.onerror = rej)));
  return p;
}

async function until(what, test, ms = 5000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const v = test();
    if (v) return v;
    await sleep(25);
  }
  throw new Error(`timed out waiting for: ${what}`);
}

const step = (name) => console.log(`\n== ${name}`);

try {
  step('two instances, one account system');
  await start(8091);
  await start(8092, { DEV_PURCHASES: '1' });
  const tag = Date.now().toString(36).slice(-6);
  const ra = await api(8091, '/api/register', { username: `asha_${tag}`, password: 'secret12', email: `asha_${tag}@example.com` });
  const rb = await api(8092, '/api/register', { username: `ravi_${tag}`, password: 'secret12', email: `ravi_${tag}@example.com` });
  execFileSync('psql', ['-q', 'gameroom', '-c', `update users set verified = true where username in ('asha_${tag}', 'ravi_${tag}')`]);
  assert.equal(ra.status, 200);
  assert.equal(rb.status, 200);
  const [A, B] = [ra.data, rb.data];
  assert.equal((await api(8091, '/api/register', { username: `ASHA_${tag}`, password: 'secret12', email: `other_${tag}@example.com` })).status, 409, 'duplicate name differing only by case');
  assert.equal((await api(8092, '/api/login', { username: `asha_${tag}`, password: 'wrong-pass' })).status, 401);
  assert.equal((await api(8092, '/api/me', null, A.token)).data.name, `asha_${tag}`, 'token from instance 1 works on instance 2');

  step('players on different instances share a table');
  const a = connect(8091, A.token);
  const b = connect(8092, B.token);
  await Promise.all([a.opened, b.opened]);
  a.send({ t: 'create', name: 'e2e table' });
  const roomId = (await until('room created', () => a.log.find((m) => m.t === 'joined'))).room;
  b.send({ t: 'join', room: roomId });
  await until('both see two members', () => a.room?.members.length === 2 && b.room?.members.length === 2);
  assert.ok(!(await api(8092, '/api/rooms')).data.some((r) => r.id === roomId), 'a private table is not listed');

  b.send({ t: 'chat', text: 'hello from instance 2' });
  await until('chat crosses instances', () => a.log.some((m) => m.t === 'chat' && m.m.text === 'hello from instance 2'));
  a.send({ t: 'rtc', to: B.user.id, data: { sdp: 'offer' } });
  const rtc = await until('voice signalling crosses instances', () => b.log.find((m) => m.t === 'rtc'));
  assert.equal(rtc.from, A.user.id);
  assert.ok(!a.log.some((m) => m.t === 'rtc'), 'signalling goes only to its target');

  step('a full game across instances');
  b.send({ t: 'start' });
  await until('guest cannot start', () => b.log.some((m) => m.t === 'error'));
  a.send({ t: 'select', game: 'tictactoe' });
  a.send({ t: 'start' });
  await until('game started', () => b.room?.game && !b.room.game.over);
  for (const [who, i] of [[a, 0], [b, 3], [a, 1], [b, 4], [a, 2]]) {
    const v = a.room.v;
    who.act({ i });
    await until(`move ${i} seen by both`, () => a.room.v > v && b.room.v === a.room.v);
  }
  assert.deepEqual(b.room.game.winners, [0]);
  assert.deepEqual(a.room.game.line, [0, 1, 2]);
  await until('win recorded once', async () => true);
  await sleep(300);
  const me = (await api(8092, '/api/me', null, A.token)).data;
  assert.equal(me.wins, 1);
  assert.equal(me.played, 1);

  step('timed games tick without a fixed owner');
  a.send({ t: 'select', game: 'rps' });
  a.send({ t: 'start' });
  await until('rps started', () => a.room?.gameId === 'rps' && a.room.game && b.room?.game?.round === 1);
  a.act({ m: 0 });
  await until('pick is hidden', () => b.room.game.picked[0] === true);
  assert.deepEqual(b.room.game.moves, [], 'opponent cannot see the pick');
  assert.ok(!JSON.stringify(b.log).includes('"secret"'), 'no secrets sent to clients');
  b.act({ m: 2 });
  await until('reveal', () => a.room.game.reveal && b.room.game.reveal);
  await until('timer starts round 2', () => a.room.game.round === 2 && b.room.game.round === 2, 6000);
  assert.deepEqual(a.room.game.scores, [1, 0]);

  step('scale down: instance 1 is told to stop mid-game');
  servers[8091].kill('SIGTERM');
  await until('player told to reconnect', () => a.log.some((m) => m.t === 'reconnect'));
  await until('old socket closed', () => a.closed);
  await until('others see the player as away', () => b.room.members.find((m) => m.id === A.user.id)?.away === true);
  const a2 = connect(8092, A.token);
  await a2.opened;
  a2.send({ t: 'join', room: roomId });
  await until('player is back on instance 2', () => b.room.members.find((m) => m.id === A.user.id)?.away === false);
  await until('game state survived', () => a2.room?.game?.round === 2);
  assert.deepEqual(a2.room.game.scores, [1, 0]);
  a2.act({ m: 1 });
  b.act({ m: 0 });
  await until('game continues after the move', () => b.room.game.round === 3 && a2.room.game.scores[0] === 2, 6000);

  step('second login replaces the first, across instances');
  await start(8093);
  const b2 = connect(8093, B.token);
  await b2.opened;
  await until('old connection closed', () => b.closed);
  b2.send({ t: 'join', room: roomId });
  await until('rejoined from instance 3', () => b2.room?.members.length === 2 && a2.room.members.every((m) => !m.away));

  step('crash: instance 3 dies without warning');
  servers[8093].kill('SIGKILL');
  await until('crashed player shown as away', () => a2.room.members.find((m) => m.id === B.user.id)?.away === true, 25000);
  await until('seat freed after the grace period', () => a2.room.members.length === 1, 40000);
  assert.equal(a2.room.game, null, 'game ended when the player never came back');

  step('paywall endpoint');
  assert.equal((await api(8092, '/api/purchase', { product: 'remove_ads' }, A.token)).data.adFree, true);
  assert.equal((await api(8092, '/api/me', null, A.token)).data.adFree, true);
  assert.equal((await api(8092, '/api/purchase', { product: 'remove_ads' })).status, 401);

  step('empty tables disappear');
  a2.send({ t: 'leave' });
  await until('left', () => a2.log.some((m) => m.t === 'left'));
  await sleep(200);
  assert.ok(!(await api(8092, '/api/rooms')).data.some((r) => r.id === roomId));

  console.log('\nALL PASSED');
} catch (err) {
  console.error('\nFAILED:', err.message);
  process.exitCode = 1;
} finally {
  for (const p of Object.values(servers)) p.kill('SIGKILL');
  setTimeout(() => process.exit(), 200);
}
