import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import WebSocket from 'ws';
import { attachRooms } from './rooms.js';

async function start(t, file = ':memory:', interval = 60000) {
  const server = createServer();
  attachRooms(server, file, interval);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const host = '127.0.0.1:' + server.address().port;
  const clients = [];
  async function close() {
    if (!server.listening) return;
    for (const client of clients) client.terminate();
    await new Promise(resolve => server.close(resolve));
  }
  t.after(close);
  async function connect(name, code) {
    const socket = new WebSocket('ws://' + host + '/__rooms', { origin: 'http://' + host });
    clients.push(socket);
    await once(socket, 'open');
    const messages = [];
    socket.on('message', data => messages.push(JSON.parse(data)));
    async function next(match = () => true) {
      while (true) {
        while (messages.length) {
          const msg = messages.shift();
          if (match(msg)) return msg;
        }
        await once(socket, 'message', { signal: AbortSignal.timeout(4000) });
      }
    }
    const send = msg => socket.send(JSON.stringify(msg));
    send({ type: code ? 'join' : 'create', name, code });
    return { next, send, initial: await next(), socket };
  }
  return { connect, close };
}
const buy = { type: 'trade', revision: 0, side: 'buy', key: 'parts', quantity: 5, price: 14 };

test('two players race one revision, only one spends and another room stays isolated', async t => {
  const { connect } = await start(t);
  const a = await connect('Ada');
  const b = await connect('Bo', a.initial.code);
  assert.deepEqual((await a.next()).players, ['Ada', 'Bo']);
  a.send(buy);
  b.send(buy);
  const [left, right] = await Promise.all([a.next(), b.next()]);
  assert.deepEqual(left.city, right.city);
  assert.equal(left.city.credits, 530);
  assert.equal(left.city.stock.parts, 37);
  const loser = left.city.ledger[0].actor === 'Ada' ? b : a;
  assert.match((await loser.next()).error, /changed/);
  const other = await connect('Ada');
  assert.equal(other.initial.city.credits, 600);
  assert.equal(other.initial.city.ledger.length, 0);
  b.socket.close();
  assert.deepEqual((await a.next()).players, ['Ada']);
});

test('server rejects forged orders, incorrect prices, excess inventory and duplicate names', async t => {
  const { connect } = await start(t);
  const a = await connect('Ada');
  assert.ok((await connect('ada', a.initial.code)).initial.error);
  assert.ok((await connect('Eve', 'bad')).initial.error);
  for (const data of [{ price: 0 }, { key: '__proto__' }, { quantity: -5 }, { type: 'grant' }]) {
    a.send({ ...buy, ...data });
    assert.ok((await a.next()).error);
  }
  a.send({ ...buy, key: 'medicine', price: 20, quantity: 10 });
  assert.equal((await a.next()).city.credits, 400);
  a.send({ ...buy, key: 'medicine', price: 20, quantity: 10, revision: 1 });
  assert.match((await a.next()).error, /storage/);
  a.send({ type: 'production', enabled: false, revision: 1 });
  assert.equal((await a.next()).city.productionEnabled, false);
  a.send({ type: 'power', revision: 2 });
  const { city } = await a.next();
  assert.equal(city.credits, 375);
  assert.equal(city.power, 94);
});

test('SQLite preserves a funded upgrade across restart and completes it exactly once', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'robot-city-'));
  const file = join(dir, 'rooms.sqlite');
  try {
    const first = await start(t, file);
    const a = await first.connect('Ada');
    a.send({ type: 'build', key: 'grid', revision: 0 });
    const paid = await a.next();
    assert.equal(paid.city.credits, 415);
    assert.equal(paid.city.stock.parts, 24);
    await first.close();
    const second = await start(t, file, 20);
    const b = await second.connect('Bo', paid.code);
    assert.deepEqual(b.initial.city, paid.city);
    const done = await b.next(m => m.city?.upgrades.includes('grid'));
    assert.equal(done.city.credits, 415);
    assert.equal(done.city.project, null);
    assert.equal(done.city.elapsed, 16);
    b.send({ type: 'build', key: 'grid', revision: done.city.revision });
    assert.ok((await b.next(m => m.error)).error);
    await second.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('street movement is shared within a room and independent of economic revisions', async t => {
  const { connect } = await start(t);
  const a = await connect('Ada');
  const b = await connect('Bo', a.initial.code);
  const other = await connect('Ada');
  assert.equal(a.initial.seed, b.initial.seed);
  const drive = { type: 'input', turn: 0, throttle: 1, drive: true, x: 999 };
  b.send(drive);
  assert.match((await b.next()).error, /Enter/);
  a.send({ type: 'enter' });
  await a.next(m => m.avatars?.length === 1);
  b.send({ type: 'enter' });
  const pair = await b.next();
  assert.deepEqual(await a.next(), pair);
  assert.deepEqual(pair.avatars.map(p => p.name), ['Ada', 'Bo']);
  a.send({ ...drive, turn: 99 });
  assert.match((await a.next()).error, /Invalid/);
  a.send(drive);
  const moving = m => m.avatars?.[0].speed > 0;
  const first = await b.next(moving);
  assert.deepEqual(await a.next(moving), first);
  assert.equal(first.avatars[0].drive, true);
  assert.equal(first.avatars[0].x, pair.avatars[0].x);
  assert.ok(first.avatars[0].z < pair.avatars[0].z);
  a.socket.close();
  const alone = await b.next(m => m.avatars?.length === 1);
  assert.deepEqual(alone.avatars, [pair.avatars[1]]);
  await b.next(m => m.players?.length === 1);
  b.send(buy);
  assert.equal((await b.next()).city.revision, 1);
  other.send({ type: 'enter' });
  assert.equal((await other.next()).avatars.length, 1);
});

test('chat uses the joined identity, rejects invalid messages and replays only in the same room', async t => {
  const { connect } = await start(t);
  const a = await connect('Ada');
  const other = await connect('Bo');
  for (const body of [' ', 'a'.repeat(241), 42]) {
    a.send({ type: 'chat', body });
    assert.match((await a.next()).error, /characters/);
  }
  a.send({ type: 'chat', name: 'Bo', body: ' Meet at the pier ' });
  a.send({ type: 'chat', body: 'again' });
  const line = { name: 'Ada', body: 'Meet at the pier' };
  assert.deepEqual(await a.next(), { type: 'chat', line });
  assert.match((await a.next()).error, /Wait/);
  const b = await connect('Bo', a.initial.code);
  assert.deepEqual(await b.next(), { type: 'history', lines: [line] });
  other.send(buy);
  assert.equal((await other.next()).city.revision, 1);
});
