import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import WebSocket from 'ws';
import { attachRooms } from './rooms.js';

async function start(t, file = ':memory:', interval = 60000, clock = Date.now) {
  const server = createServer();
  attachRooms(server, file, interval, clock);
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

async function crew(client, role) {
  client.send({ type: 'role', role });
  await client.next(m => m.roles);
  client.send({ type: 'enter' });
  await client.next(m => m.avatars);
}

test('site delivery races spend once and require a different engineer after restart', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'robot-city-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'rooms.sqlite');
  const first = await start(t, file);
  const a = await first.connect('Ada');
  const { code } = a.initial;
  await crew(a, 'Dispatcher');
  const b = await first.connect('Bo', code);
  await crew(b, 'Dispatcher');
  const delivery = { type: 'mission', key: 'depot', revision: 0 };
  a.send(delivery);
  b.send(delivery);
  const paid = await a.next(m => m.city?.revision === 1);
  assert.deepEqual((await b.next(m => m.city?.revision === 1)).city, paid.city);
  const { dispatcher } = paid.city.sites.depot;
  const loser = dispatcher === 'Ada' ? b : a;
  assert.match((await loser.next()).error, /changed/);
  assert.equal(paid.city.stock.supplies, 40);
  assert.equal(paid.city.stock.parts, 28);
  await first.close();

  const second = await start(t, file);
  const same = await second.connect(dispatcher.toLowerCase(), code);
  assert.deepEqual(same.initial.city, paid.city);
  assert.equal(same.initial.roles[dispatcher.toLowerCase()], 'Resident');
  await crew(same, 'Engineer');
  const build = { ...delivery, revision: 1 };
  same.send(build);
  assert.match((await same.next()).error, /another player/);
  const engineer = await second.connect('Cal', code);
  await crew(engineer, 'Engineer');
  engineer.send(build);
  const done = await engineer.next();
  assert.deepEqual(done.city.sites.depot, { dispatcher, engineer: 'Cal' });
  assert.deepEqual(done.city.stock, paid.city.stock);
  assert.equal(done.city.ledger[0].actor, 'Cal');
  engineer.send({ ...build, revision: 2 });
  assert.match((await engineer.next()).error, /open/);
  await second.close();

  const third = await start(t, file, 25);
  const c = await third.connect('Dee', code);
  assert.deepEqual(c.initial.city, done.city);
  const tick = await c.next(m => m.city?.elapsed === 10);
  assert.equal(tick.city.stock.supplies, 42);
  assert.equal(tick.city.stock.medicine, 25);
  await third.close();
});

test('missions check actual role, presence and distance before spending', async t => {
  const { connect } = await start(t);
  const a = await connect('Ada');
  const mission = { type: 'mission', key: 'clinic', revision: 0, role: 'Dispatcher', x: 10, z: 70 };
  a.send(mission);
  assert.match((await a.next()).error, /Dispatcher/);
  a.send({ type: 'role', role: 'Superuser' });
  assert.match((await a.next()).error, /Unknown/);
  a.send({ type: 'role', role: 'Dispatcher' });
  await a.next();
  a.send(mission);
  assert.match((await a.next()).error, /Enter/);
  a.send({ type: 'enter' });
  await a.next();
  const drive = { type: 'input', throttle: 1, turn: 0, drive: true };
  a.send(drive);
  const pulse = setInterval(() => a.send(drive), 200);
  try {
    await a.next(m => m.avatars?.[0].z < 59);
  } finally {
    clearInterval(pulse);
  }
  a.send(mission);
  assert.match((await a.next(m => m.error)).error, /15 m/);
  a.send(buy);
  assert.equal((await a.next(m => m.city)).city.stock.parts, 37);
});

test('clinic checks both stock levels and increases medical production only in its own city', async t => {
  const { connect } = await start(t);
  const a = await connect('Ada');
  const b = await connect('Bo', a.initial.code);
  await a.next();
  await crew(a, 'Dispatcher');
  await crew(b, 'Engineer');
  const work = { type: 'mission', key: 'clinic' };
  for (let revision = 0; revision < 3; revision++) {
    a.send({ type: 'trade', key: 'parts', side: 'sell', price: 10, quantity: 10, revision });
    await a.next(m => m.city?.revision === revision + 1);
  }
  a.send({ ...work, revision: 3 });
  assert.match((await a.next()).error, /materials/);
  a.send({ ...buy, revision: 3 });
  await a.next();
  a.send({ ...work, revision: 4 });
  const delivery = await b.next(m => m.city?.revision === 5);
  assert.equal(delivery.city.stock.parts, 1);
  assert.equal(delivery.city.stock.supplies, 42);
  b.send({ ...work, revision: 5 });
  const done = await b.next();
  assert.equal(done.city.sites.clinic.engineer, 'Bo');
  const other = await connect('Ada');
  assert.equal(other.initial.city.sites, undefined);
  const { productionLimit } = await import('../src/town/economy.js');
  assert.equal(productionLimit(done.city, 'medicine'), 2);
  assert.equal(productionLimit(other.initial.city, 'medicine'), 1);
});

async function approachStadium(client) {
  const drive = { type: 'input', throttle: 1, turn: 0, drive: true };
  client.send(drive);
  const pulse = setInterval(() => client.send(drive), 200);
  try {
    await client.next(m => m.avatars?.[0].z <= 55);
  } finally {
    clearInterval(pulse);
  }
  client.send({ ...drive, throttle: 0, drive: false });
  await client.next(m => m.avatars?.[0].drive === false);
}

test('rescue handoff survives an empty room and restart, with one reward and no cross-room impact', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'robot-city-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'rooms.sqlite');
  const first = await start(t, file);
  const a = await first.connect('Ada');
  const { code } = a.initial;
  const other = await first.connect('Cal');
  await crew(a, 'Dispatcher');
  a.send({ type: 'dispatch', site: 'sports', revision: 0 });
  assert.equal((await a.next()).city.incident.due, 120);
  const task = { type: 'respond', site: 'sports', revision: 1, x: 16, z: 40 };
  a.send(task);
  assert.match((await a.next()).error, /25 m/);
  await approachStadium(a);
  a.send(task);
  const saved = (await a.next()).city;
  assert.equal(saved.incident.first, 'Ada');
  assert.equal(saved.stock.supplies, 46);
  other.send(buy);
  assert.equal((await other.next()).city.incident, null);
  await first.close();

  const second = await start(t, file);
  const b = await second.connect('Bo', code);
  assert.deepEqual(b.initial.city, saved);
  await crew(b, 'Medic');
  await approachStadium(b);
  b.send({ ...task, revision: 2 });
  b.send({ ...task, revision: 2 });
  const done = (await b.next()).city;
  assert.equal(done.incident, null);
  assert.equal(done.lastCall.responder, 'Bo');
  assert.equal(done.credits, 690);
  assert.equal(done.stock.medicine, 21);
  assert.match((await b.next()).error, /changed/);
  await second.close();
});

test('shared citizens accept one greeting and resume the commute after a server restart', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'robot-city-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'rooms.sqlite');
  const first = await start(t, file);
  const a = await first.connect('Ada');
  const { code } = a.initial;
  const hello = { type: 'greet', target: 'Pip', revision: 0, name: 'Eve', x: 0, z: 64 };
  a.send(hello);
  assert.match((await a.next()).error, /Enter/);
  a.send({ type: 'enter' });
  await a.next();
  const b = await first.connect('Bo', code);
  b.send({ type: 'enter' });
  await b.next();
  await a.next(m => m.avatars?.length === 2);
  a.send(hello);
  b.send(hello);
  const saved = (await a.next()).city;
  assert.deepEqual((await b.next()).city, saved);
  const winner = saved.citizens[0].friend;
  assert.ok(['Ada', 'Bo'].includes(winner));
  assert.match((await (winner === 'Ada' ? b : a).next()).error, /changed/);
  const other = await first.connect('Pip');
  assert.equal(other.initial.city.citizens[0].bonus, false);
  await first.close();

  const second = await start(t, file, 12);
  const c = await second.connect('Ada', code);
  assert.deepEqual(c.initial.city, saved);
  const commute = (await c.next(m => m.city?.elapsed === 50)).city;
  assert.equal(commute.citizens[0].activity, 'Heading to Warehouse');
  await second.close();
  const third = await start(t, file, 12);
  const d = await third.connect('Bo', code);
  assert.ok(d.initial.city.elapsed >= 50);
  assert.equal(d.initial.city.citizens[0].friend, winner);
  const shift = (await d.next(m => m.city?.elapsed === 90)).city;
  assert.equal(shift.citizens[0].produced, 2);
  assert.equal(shift.citizens[0].bonus, false);
  await third.close();
});

test('competing housing orders spend once and a new job survives a restart', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'robot-city-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'rooms.sqlite');
  const first = await start(t, file);
  const a = await first.connect('Ada');
  const { code } = a.initial;
  const b = await first.connect('Bo', code);
  await a.next();
  const order = { type: 'housing', key: 'willow', revision: 0 };
  a.send(order);
  b.send(order);
  const paid = (await a.next()).city;
  assert.deepEqual((await b.next()).city, paid);
  assert.equal(paid.credits, 450);
  const loser = paid.ledger[0].actor === 'Ada' ? b : a;
  assert.match((await loser.next()).error, /changed/);
  await first.close();

  const second = await start(t, file, 30);
  const c = await second.connect('Bo', code);
  assert.deepEqual(c.initial.city, paid);
  const moved = (await c.next(m => m.city?.citizens.length === 4)).city;
  assert.equal(moved.citizens[3].home, 'willow');
  const job = moved.citizens[3].job === 'medicine' ? 'parts' : 'medicine';
  c.send({ type: 'assign', target: 'Iris', job, revision: moved.revision });
  const assigned = (await c.next(m => m.city?.citizens[3].job === job)).city;
  assert.equal(assigned.ledger[0].actor, 'Bo');
  await second.close();
  const third = await start(t, file);
  const d = await third.connect('Ada', code);
  assert.equal(d.initial.city.citizens[3].job, job);
  assert.equal(d.initial.city.citizens[3].home, 'willow');
  assert.equal(d.initial.city.housing.willow.open, true);
  await third.close();
});

test('simultaneous mayor votes and a partially voted budget persist across restarts', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'robot-city-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'rooms.sqlite');
  const first = await start(t, file);
  const a = await first.connect('Ada');
  const { code } = a.initial;
  const b = await first.connect('Bo', code);
  await a.next();
  a.send({ type: 'election', revision: 0 });
  const ballot = (await a.next()).city.government.ballot;
  await b.next();
  const vote = { type: 'vote', id: ballot.id, choice: 'Ada', revision: 1 };
  a.send(vote);
  b.send(vote);
  const elected = (await a.next(m => m.city?.government.mayor)).city;
  assert.deepEqual((await b.next(m => m.city?.government.mayor)).city, elected);
  assert.equal(elected.government.mayor, 'Ada');
  const policy = { type: 'budget', tax: 2, parks: true, power: true, revision: elected.revision };
  b.send({ ...policy, name: 'Ada' });
  assert.match((await b.next()).error, /mayor/);
  a.send(policy);
  const id = (await a.next()).city.government.ballot.id;
  const yes = { type: 'vote', choice: 'Yes', id };
  a.send(yes);
  const saved = (await a.next()).city;
  await first.close();

  const second = await start(t, file, 20);
  const c = await second.connect('Bo', code);
  assert.deepEqual(c.initial.city, saved);
  c.send(yes);
  const approved = (await c.next(m => m.city?.government.policy.tax === 2)).city;
  assert.equal(approved.government.ballot, null);
  assert.equal(approved.ledger[0].actor, undefined);
  assert.equal(approved.ledger[1].actor, 'Bo');
  const paid = (await c.next(m => m.city?.elapsed === 60)).city;
  assert.equal(paid.credits, 591);
  assert.equal(paid.government.statement.spent, 15);
  await second.close();
});

function exchange(peer, revision, action, terms = {}) {
  return { type: 'exchange', peer: peer.initial.tradeId, revision, action, ...terms };
}

async function partners(connect) {
  const a = await connect('Ada');
  const b = await connect('Bo');
  a.send(exchange(b, 0, 'invite'));
  const invitation = await b.next();
  assert.equal(invitation.city.links[0].status, 'received');
  assert.ok(!JSON.stringify(invitation).includes(a.initial.code));
  assert.ok(!JSON.stringify(await a.next()).includes(b.initial.code));
  a.send(exchange(b, 1, 'sign'));
  assert.match((await a.next()).error, /agree/);
  b.send(exchange(a, 1, 'sign'));
  for (const client of [a, b]) assert.equal((await client.next()).city.links[0].status, 'active');
  return { a, b };
}

const terms = { key: 'parts', quantity: 5, total: 55 };

test('intercity sale survives restart and settles once with an offline seller', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'robot-city-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'rooms.sqlite');
  const first = await start(t, file);
  const { a, b } = await partners(first.connect);
  const outsider = await first.connect('Cal');
  outsider.send(exchange(a, 0, 'accept'));
  assert.match((await outsider.next()).error, /partnership/);
  a.send(exchange(b, 2, 'offer', terms));
  assert.equal((await b.next()).city.links[0].order.total, 55);
  assert.equal((await a.next()).city.stock.parts, 32);
  a.send(exchange(b, 3, 'accept'));
  assert.match((await a.next()).error, /incoming/);
  await first.close();

  const second = await start(t, file);
  const buyer = await second.connect('Bo', b.initial.code);
  assert.equal(buyer.initial.tradeId, b.initial.tradeId);
  buyer.send(exchange(a, 3, 'accept', { total: 1, quantity: 10 }));
  buyer.send(exchange(a, 3, 'accept'));
  const paid = (await buyer.next()).city;
  assert.match((await buyer.next()).error, /changed/);
  assert.equal(paid.credits, 545);
  assert.equal(paid.stock.parts, 37);
  const seller = await second.connect('Ada', a.initial.code);
  assert.equal(seller.initial.tradeId, a.initial.tradeId);
  assert.equal(seller.initial.city.credits, 655);
  assert.equal(seller.initial.city.stock.parts, 27);
  assert.equal(seller.initial.city.links[0].order, undefined);
  buyer.send(exchange(a, 4, 'end'));
  for (const c of [buyer, seller]) assert.deepEqual((await c.next()).city.links, []);
  await second.close();
});

test('intercity trade validates prices, IDs, capacity and funds at acceptance', async t => {
  const { connect } = await start(t);
  const { a, b } = await partners(connect);
  for (const peer of [a.initial.tradeId, b.initial.code]) {
    a.send(exchange(b, 2, 'invite', { peer }));
    assert.match((await a.next()).error, /trade ID/);
  }
  for (const patch of [{ quantity: -1 }, { key: '__proto__' }, { total: 1.1 }, { total: 501 }]) {
    a.send(exchange(b, 2, 'offer', { ...terms, ...patch }));
    assert.match((await a.next()).error, /terms/);
  }
  a.send(exchange(b, 2, 'offer', { key: 'medicine', quantity: 10, total: 500 }));
  await a.next();
  await b.next();
  b.send({ ...buy, revision: 3, key: 'medicine', price: 20, quantity: 10 });
  await b.next();
  b.send(exchange(a, 4, 'accept'));
  assert.match((await b.next()).error, /storage/);
  b.send(exchange(a, 4, 'dismiss'));
  await a.next();
  await b.next();
  a.send(exchange(b, 4, 'offer', { ...terms, total: 500 }));
  await a.next();
  await b.next();
  b.send(exchange(a, 6, 'accept'));
  assert.match((await b.next()).error, /credits/);
});

test('partner aid costs two kits and extends only the current rescue once', async t => {
  const { connect } = await start(t);
  const { a, b } = await partners(connect);
  a.send(exchange(b, 2, 'aid'));
  assert.match((await a.next()).error, /active emergency/);
  a.send({ type: 'role', role: 'Dispatcher' });
  await a.next();
  a.send({ type: 'dispatch', site: 'factory', revision: 2 });
  const before = (await a.next()).city.incident;
  a.send(exchange(b, 3, 'aid'));
  await a.next();
  const request = await b.next();
  assert.equal(request.city.links[0].order.title, 'Factory fire');
  b.send(exchange(a, 3, 'accept'));
  assert.equal((await b.next()).city.stock.medicine, 22);
  const after = (await a.next()).city.incident;
  assert.equal(after.due, before.due + 30);
  assert.equal(after.first, null);
  a.send(exchange(b, 5, 'aid'));
  assert.match((await a.next()).error, /outside help/);
});

test('failed second write rolls back both treasuries and allows retry', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'robot-city-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'rooms.sqlite');
  const server = await start(t, file);
  const { a, b } = await partners(server.connect);
  a.send(exchange(b, 2, 'offer', terms));
  await a.next();
  await b.next();
  const db = new DatabaseSync(file);
  try {
    db.exec(`CREATE TRIGGER refuse_sale BEFORE UPDATE ON rooms
      WHEN json_extract(NEW.state, '$.credits') = 655
      BEGIN SELECT RAISE(ABORT, 'test failure'); END`);
    b.send(exchange(a, 3, 'accept'));
    assert.ok((await b.next()).error);
    for (const { state } of db.prepare('SELECT state FROM rooms').all()) {
      const snapshot = JSON.parse(state);
      assert.equal(snapshot.credits, 600);
      assert.equal(snapshot.stock.parts, 32);
      assert.equal(snapshot.revision, 3);
    }
    db.exec('DROP TRIGGER refuse_sale');
    b.send(exchange(a, 3, 'accept'));
    assert.equal((await b.next()).city.credits, 545);
    assert.equal((await a.next()).city.credits, 655);
  } finally {
    db.close();
    await server.close();
  }
});

test('scheduled freight reserves capacity and survives downtime with exactly one delivery', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'robot-city-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'rooms.sqlite');
  const first = await start(t, file, 60000, () => 12000);
  const { a, b } = await partners(first.connect);
  a.send(exchange(b, 2, 'offer', { ...terms, route: 'invalid' }));
  assert.match((await a.next()).error, /route/);
  a.send(exchange(b, 2, 'offer', { key: 'medicine', quantity: 10, total: 55, route: 'west' }));
  await a.next();
  await b.next();
  b.send(exchange(a, 3, 'accept', { route: 'east' }));
  const buyer = (await b.next()).city;
  const seller = (await a.next()).city;
  const ship = buyer.links[0].shipment;
  assert.equal(ship.depart, 30000);
  assert.equal(ship.arrive, 65000);
  assert.equal(ship.id, seller.links[0].shipment.id);
  assert.equal(ship.incoming, true);
  assert.equal(seller.links[0].shipment.incoming, false);
  assert.equal(buyer.stock.medicine, 24);
  assert.equal(seller.stock.medicine, 14);
  assert.equal(buyer.credits, 545);
  assert.equal(seller.credits, 655);
  b.send({ ...buy, quantity: 10, key: 'medicine', price: 20, revision: 4 });
  assert.match((await b.next()).error, /storage/);
  for (const action of ['end', 'accept', 'dismiss']) {
    a.send(exchange(b, 4, action));
    assert.match((await a.next()).error, /arrive/);
  }
  await first.close();
  const second = await start(t, file, 60000, () => 64999);
  assert.deepEqual((await second.connect('Bo', b.initial.code)).initial.city, buyer);
  await second.close();
  const third = await start(t, file, 60000, () => 65000);
  const delivered = (await third.connect('Bo', b.initial.code)).initial.city;
  const unloaded = (await third.connect('Ada', a.initial.code)).initial.city;
  assert.equal(delivered.stock.medicine, 34);
  assert.equal(delivered.credits, 545);
  assert.equal(unloaded.stock.medicine, 14);
  assert.equal(unloaded.credits, 655);
  assert.equal(delivered.links[0].shipment, undefined);
  assert.equal(unloaded.links[0].shipment, undefined);
  assert.match(delivered.ledger[0].label, /Unloaded/);
  await third.close();
  const fourth = await start(t, file, 60000, () => 100000);
  assert.deepEqual((await fourth.connect('Bo', b.initial.code)).initial.city, delivered);
  await fourth.close();
});

const autoPlan = { type: 'logistics', enabled: true, targets: { parts: 60, supplies: 0, medicine: 0 }, limit: 110 };

async function recurring(connect) {
  const { a, b } = await partners(connect);
  a.send(exchange(b, 2, 'offer', { ...terms, loads: 3, route: 'east' }));
  await a.next();
  await b.next();
  b.send(exchange(a, 3, 'accept'));
  const signed = (await b.next()).city;
  assert.equal(signed.credits, 600);
  assert.equal(signed.links[0].contract.remaining, 3);
  assert.equal((await a.next()).city.stock.parts, 32);
  return { a, b };
}

test('contract acceptance requires scheduled freight and only server reviews can book a repeat order', async t => {
  const { a, b } = await partners((await start(t)).connect);
  for (const patch of [{ loads: 3 }, { loads: 99, route: 'east' }]) {
    a.send(exchange(b, 2, 'offer', { ...terms, ...patch }));
    assert.match((await a.next()).error, /contracts/);
  }
  a.send(exchange(b, 2, 'offer', { ...terms, loads: 6, route: 'west' }));
  await a.next();
  await b.next();
  b.send(exchange(a, 3, 'accept'));
  await a.next();
  await b.next();
  b.send(exchange(a, 4, 'accept', { automatic: true }));
  assert.match((await b.next()).error, /Cancel/);
  a.send(exchange(b, 4, 'cancelContract'));
  for (const c of [a,b]) assert.equal((await c.next()).city.links[0].contract, undefined);
});

test('recurring freight resumes after restart, shares the minute cap and stops at three loads', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'robot-city-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'rooms.sqlite');
  const first = await start(t, file);
  const { a, b } = await recurring(first.connect);
  b.send({ ...autoPlan, revision: 4 });
  await b.next();
  await first.close();

  let now = 0;
  const second = await start(t, file, 25, () => now);
  const buyer = await second.connect('Bo', b.initial.code);
  const booked = (await buyer.next(m => m.city?.links[0].shipment)).city;
  assert.equal(booked.credits, 545);
  assert.equal(booked.links[0].contract.remaining, 2);
  await second.close();
  now = 40000;
  const third = await start(t, file, 25, () => now);
  const resumed = await third.connect('Bo', b.initial.code);
  assert.equal(resumed.initial.city.logistics.spent, 55);
  assert.equal(resumed.initial.city.links[0].shipment, undefined);
  const again = (await resumed.next(m => m.city?.links[0].shipment)).city;
  assert.equal(again.logistics.spent, 110);
  assert.equal(again.links[0].contract.remaining, 1);
  now = 80000;
  const capped = (await resumed.next(m => m.city?.elapsed === 55)).city;
  assert.equal(capped.credits, 490);
  assert.equal(capped.links[0].shipment, undefined);
  const last = (await resumed.next(m => m.city?.links[0].shipment)).city;
  assert.equal(last.credits, 435);
  assert.equal(last.links[0].contract, undefined);
  assert.equal(last.logistics.spent, 55);
  now = 120000;
  await resumed.next(m => m.city && !m.city.links[0].shipment);
  const seller = await third.connect('Ada', a.initial.code);
  assert.equal(seller.initial.city.credits, 765);
  assert.equal(seller.initial.city.stock.parts, 17);
  assert.equal(seller.initial.city.links[0].contract, undefined);
  await third.close();
});

test('the buyer selects the cheapest eligible contract and protects a low-stock seller', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'robot-city-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'rooms.sqlite');
  const first = await start(t, file);
  const { a, b } = await recurring(first.connect);
  const c = await first.connect('Cal');
  let rev = 4;
  async function pair(client, msg) {
    client.send(msg);
    const change = await b.next();
    assert.equal(change.city.revision, ++rev);
    await c.next();
  }
  await pair(c, exchange(b, 0, 'invite'));
  await pair(b, exchange(c, rev, 'sign'));
  await pair(c, exchange(b, 2, 'offer', { ...terms, total: 35, loads: 6, route: 'east' }));
  await pair(b, exchange(c, rev, 'accept'));
  for (const [index, quantity] of [10, 10].entries()) {
    c.send({ ...buy, revision: 4 + index, quantity, side: 'sell', price: 10 });
    await c.next();
  }
  b.send({ ...autoPlan, revision: rev });
  await b.next();
  await first.close();
  let now = 0;
  const second = await start(t, file, 25, () => now);
  const buyer = await second.connect('Bo', b.initial.code);
  const cheaper = await buyer.next(m => m.city?.logistics.spent === 35);
  assert.equal(cheaper.city.links[1].shipment.from, c.initial.tradeId);
  now = 40000;
  const fallback = await buyer.next(m => m.city?.logistics.spent === 90);
  assert.equal(fallback.city.links[0].shipment.from, a.initial.tradeId);
  assert.equal(fallback.city.links[1].contract.remaining, 5);
  assert.equal((await second.connect('Cal', c.initial.code)).initial.city.stock.parts, 7);
  await second.close();
});

test('industrial orders spend once, survive restart and feed both sides of the supply forecast', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'robot-city-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'rooms.sqlite');
  const first = await start(t, file);
  const a = await first.connect('Ada');
  const b = await first.connect('Bo', a.initial.code);
  await a.next();
  const build = { type: 'industry', operation: 'build', key: 'mine', revision: 0 };
  a.send(build);
  b.send(build);
  const paid = (await a.next()).city;
  assert.equal(paid.credits, 520);
  assert.deepEqual((await b.next()).city, paid);
  const loser = paid.ledger[0].actor === 'Ada' ? b : a;
  assert.match((await loser.next()).error, /changed/);
  let revision = 1;
  for (const key of ['foundry', 'works', 'medical']) {
    a.send({ ...build, key, revision: revision++ });
    await a.next();
  }
  a.send({ ...build, operation: 'upgrade', revision });
  const saved = (await a.next()).city;
  assert.equal(saved.credits, 105);
  await first.close();
  const second = await start(t, file, 20);
  const c = await second.connect('Bo', a.initial.code);
  assert.deepEqual(c.initial.city, saved);
  const done = (await c.next(m => m.city?.elapsed === 30)).city;
  assert.equal(done.industry.plants.mine.batches, 6);
  assert.equal(done.industry.plants.works.batches, 1);
  assert.equal(done.industry.plants.medical.batches, 1);
  const flow = done.flows.find(f => f.time === 30);
  assert.equal(flow.used.supplies, 2);
  assert.equal(flow.made.supplies, 1);
  assert.equal(flow.made.parts, 4);
  assert.equal(flow.made.medicine, 3);
  assert.equal((await second.connect('Cal')).initial.city.industry, undefined);
  await second.close();
});

test('shared clean energy purchases commit once and battery charge survives restart', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'robot-city-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'rooms.sqlite');
  const first = await start(t, file);
  const a = await first.connect('Ada');
  const b = await first.connect('Bo', a.initial.code);
  await a.next();
  const order = { type: 'environment', key: 'solar', revision: 0 };
  a.send(order);
  b.send(order);
  const paid = (await a.next()).city;
  assert.equal(paid.credits, 520);
  assert.deepEqual((await b.next()).city, paid);
  const loser = paid.ledger[0].actor === 'Ada' ? b : a;
  assert.match((await loser.next()).error, /changed/);
  a.send({ ...order, key: 'battery', revision: 1 });
  await a.next();
  await first.close();
  const second = await start(t, file, 25);
  const c = await second.connect('Ada', a.initial.code);
  const charged = await c.next(m => m.city?.environment?.charge > 0);
  await second.close();
  const third = await start(t, file);
  const d = await third.connect('Bo', a.initial.code);
  assert.ok(d.initial.city.environment.charge >= charged.city.environment.charge);
  assert.equal(d.initial.city.environment.solar, true);
  assert.equal((await third.connect('Cal')).initial.city.environment, undefined);
  await third.close();
});

test('utility purchases serialize, recover scrap into forecast inventory and persist across restarts', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'robot-city-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'rooms.sqlite');
  const first = await start(t, file);
  const a = await first.connect('Ada');
  const b = await first.connect('Bo', a.initial.code);
  await a.next();
  const order = { type: 'utility', key: 'recycler', revision: 0 };
  a.send(order);
  b.send(order);
  const paid = (await a.next()).city;
  assert.equal(paid.credits, 520);
  assert.deepEqual((await b.next()).city, paid);
  const loser = paid.ledger[0].actor === 'Ada' ? b : a;
  assert.match((await loser.next()).error, /changed/);
  a.send({ type: 'industry', key: 'mine', operation: 'build', revision: 1 });
  await a.next();
  await first.close();
  const second = await start(t, file, 25);
  const c = await second.connect('Ada', a.initial.code);
  const recovered = (await c.next(m => m.city?.elapsed === 50)).city;
  assert.equal(recovered.utilities.last.recycled, 1);
  assert.equal(recovered.utilities.scrap, 1);
  assert.equal(recovered.flows.find(f => f.time === 50).made.parts, 2);
  await second.close();
  const third = await start(t, file);
  const d = await third.connect('Bo', a.initial.code);
  assert.equal(d.initial.city.utilities.installed.recycler, true);
  assert.ok(d.initial.city.utilities.scrap >= 1);
  assert.equal((await third.connect('Cal')).initial.city.utilities, undefined);
});

test('bus purchases serialize and an in-flight trip survives restart without duplicating fares', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'robot-city-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'rooms.sqlite');
  const first = await start(t, file);
  const a = await first.connect('Ada');
  const b = await first.connect('Bo', a.initial.code);
  await a.next();
  const order = { type: 'transit', operation: 'open', key: 'coral', revision: 0 };
  a.send(order);
  b.send(order);
  const paid = (await a.next()).city;
  assert.equal(paid.credits, 480);
  assert.deepEqual((await b.next()).city, paid);
  const loser = paid.ledger[0].actor === 'Ada' ? b : a;
  assert.match((await loser.next()).error, /changed/);
  await first.close();
  const second = await start(t, file, 50);
  const c = await second.connect('Ada', a.initial.code);
  const moving = (await c.next(m => m.city?.transit.buses.coral.riders === 3)).city;
  assert.equal(moving.credits, 480);
  await second.close();
  const third = await start(t, file, 30);
  const d = await third.connect('Bo', a.initial.code);
  assert.equal(d.initial.city.transit.buses.coral.riders, 3);
  const arrival = (await d.next(m => m.city?.elapsed === 13)).city;
  assert.equal(arrival.transit.buses.coral.delivered, 3);
  assert.equal(arrival.credits, 486);
  assert.equal(arrival.ledger.filter(entry => entry.label.includes('fares')).length, 1);
  assert.equal((await third.connect('Cal')).initial.city.transit, undefined);
});

test('street passengers board together, release seats on exit and arrive at the selected station', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'robot-city-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'rooms.sqlite');
  const first = await start(t, file);
  const a = await first.connect('Ada');
  a.send({ type: 'transit', operation: 'open', key: 'coral', revision: 0 });
  await a.next();
  a.send({ type: 'transit', operation: 'toggle', key: 'coral', enabled: false, revision: 1 });
  await a.next();
  await first.close();

  const second = await start(t, file, 100);
  const c = await second.connect('Ada', a.initial.code);
  const d = await second.connect('Bo', a.initial.code);
  const ticket = { type: 'ride', key: 'coral', from: 0, to: 2 };
  c.send(ticket);
  assert.match((await c.next(m => m.error)).error, /streets/);
  for (const client of [c, d]) client.send({ type: 'enter' });
  await c.next(m => m.avatars?.length === 2);
  c.send({ type: 'transit', operation: 'toggle', key: 'coral', enabled: true, revision: 2 });
  await c.next(m => m.city?.transit.buses.coral.enabled);
  c.send(ticket);
  d.send(ticket);
  await c.next(m => m.passengers?.length === 2);
  d.send({ type: 'exit' });
  c.send({ type: 'input', turn: 1, throttle: 1, drive: true });
  const mid = await c.next(m => m.passengers?.length === 1 && m.city.transit.buses.coral.delivered > 0);
  assert.equal(mid.city.credits, 480 + mid.city.transit.buses.coral.delivered * 2);
  const end = (await c.next(m => m.avatars?.length === 1 && !m.avatars[0].trip)).avatars[0];
  assert.equal(end.drive, false);
  assert.ok(end.z < -50 && end.x < -15);
  await second.close();
});

test('a shared market books once, counts sales in forecasts and pays once across restarts', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'robot-city-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'rooms.sqlite');
  const first = await start(t, file);
  const a = await first.connect('Ada');
  const b = await first.connect('Bo', a.initial.code);
  await a.next();
  const order = { type: 'event', key: 'market', operation: 'book', delay: 10, revision: 0 };
  a.send(order);
  b.send(order);
  const paid = (await a.next()).city;
  assert.equal(paid.credits, 570);
  assert.equal(paid.stock.supplies, 46);
  assert.deepEqual((await b.next()).city, paid);
  const loser = paid.ledger[0].actor === 'Ada' ? b : a;
  assert.match((await loser.next()).error, /changed/);
  await first.close();

  const second = await start(t, file, 25);
  const c = await second.connect('Bo', a.initial.code);
  const live = (await c.next(m => m.city?.elapsed === 20)).city;
  assert.equal(live.event.sales, 4);
  assert.equal(live.event.visitors, 10);
  assert.equal(live.credits, 570);
  const flow = live.flows.find(f => f.time === 20);
  assert.equal(flow.used.supplies, 2);
  assert.equal(flow.made.supplies, 1);
  await second.close();

  const third = await start(t, file, 25);
  const d = await third.connect('Ada', a.initial.code);
  assert.equal(d.initial.city.event.key, 'market');
  const settled = (await d.next(m => m.city?.elapsed === 71)).city;
  assert.equal(settled.event, undefined);
  assert.equal(settled.lastEvent.sales, 12);
  assert.equal(settled.lastEvent.revenue, 174);
  assert.equal(settled.credits, 744);
  assert.equal(settled.ledger.filter(entry => entry.label.includes('visitors')).length, 1);
  assert.equal((await third.connect('Cal')).initial.city.lastEvent, undefined);
  await third.close();
});

test('two players fund a single hotel, guests survive restart and checkout is paid once', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'robot-city-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'rooms.sqlite');
  const first = await start(t, file);
  const a = await first.connect('Ada');
  const b = await first.connect('Bo', a.initial.code);
  await a.next();
  const order = { type: 'tourism', key: 'bay', operation: 'build', revision: 0 };
  a.send(order);
  b.send(order);
  const paid = (await a.next()).city;
  assert.equal(paid.credits, 500);
  assert.deepEqual((await b.next()).city, paid);
  const loser = paid.ledger[0].actor === 'Ada' ? b : a;
  assert.match((await loser.next()).error, /changed/);
  a.send({ ...order, key: 'reef', revision: 1 });
  await a.next();
  a.send({ ...order, operation: 'route', key: 'marine', revision: 2 });
  await a.next();
  await first.close();

  const second = await start(t, file, 25);
  const c = await second.connect('Bo', a.initial.code);
  const live = (await c.next(m => m.city?.elapsed === 30)).city;
  assert.equal(live.tourism.groups[0].count, 3);
  const flow = live.flows.find(f => f.time === 30);
  assert.equal(flow.used.supplies, 1);
  assert.equal(flow.made.supplies, 1);
  await second.close();

  const third = await start(t, file, 25);
  const d = await third.connect('Ada', a.initial.code);
  assert.deepEqual(d.initial.city.tourism.groups, live.tourism.groups);
  const settled = (await d.next(m => m.city?.elapsed === 92)).city;
  assert.equal(settled.tourism.served, 3);
  assert.equal(settled.tourism.earned, 21);
  assert.equal(settled.tourism.last.rating, 75);
  assert.equal(settled.credits, 441);
  assert.equal(settled.ledger.filter(entry => entry.label.includes('checked out')).length, 1);
  assert.equal((await third.connect('Cal')).initial.city.tourism, undefined);
  await third.close();
});

test('shared enrollment spends tuition once and resumes the same class after a restart', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'robot-city-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'rooms.sqlite');
  const first = await start(t, file);
  const a = await first.connect('Ada');
  const b = await first.connect('Bo', a.initial.code);
  await a.next();
  a.send({ type: 'education', operation: 'build', key: 'school', revision: 0 });
  await a.next();
  await b.next();
  const order = { type: 'education', operation: 'enrol', target: 'Pip', key: 'foundation', revision: 1 };
  a.send(order);
  b.send(order);
  const paid = (await a.next()).city;
  assert.equal(paid.credits, 520);
  assert.equal(paid.stock.supplies, 46);
  assert.deepEqual((await b.next()).city, paid);
  const loser = paid.ledger[0].actor === 'Ada' ? b : a;
  assert.match((await loser.next()).error, /changed/);
  await first.close();

  const second = await start(t, file, 25);
  const c = await second.connect('Bo', a.initial.code);
  const mid = (await c.next(m => m.city?.citizens[0].study?.remaining === 15)).city;
  assert.equal(mid.citizens[0].produced, 0);
  await second.close();

  const third = await start(t, file, 25);
  const d = await third.connect('Ada', a.initial.code);
  assert.ok(d.initial.city.citizens[0].study.remaining <= 15);
  const graduate = (await d.next(m => m.city?.citizens[0].qualifications)).city;
  assert.deepEqual(graduate.citizens[0].qualifications, ['foundation']);
  assert.equal(graduate.credits, 520);
  assert.equal(graduate.ledger.filter(row => row.label.includes('completed Core skills')).length, 1);
  assert.equal((await third.connect('Cal')).initial.city.education, undefined);
  await third.close();
});

test('shared appointments reserve one bed, survive restart and discharge only once', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'robot-city-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'rooms.sqlite');
  const first = await start(t, file);
  const a = await first.connect('Ada');
  const b = await first.connect('Bo', a.initial.code);
  await a.next();
  const order = { type: 'health', key: 'checkup', target: 'Pip', revision: 0 };
  a.send(order);
  b.send(order);
  const booked = (await a.next()).city;
  assert.equal(booked.stock.medicine, 23);
  assert.equal(booked.citizens[0].visit.remaining, 10);
  assert.deepEqual((await b.next()).city, booked);
  const loser = booked.ledger[0].actor === 'Ada' ? b : a;
  assert.match((await loser.next()).error, /changed/);
  await first.close();

  const second = await start(t, file, 35);
  const c = await second.connect('Ada', a.initial.code);
  const mid = (await c.next(m => m.city?.citizens[0].visit?.remaining === 9)).city;
  assert.equal(mid.citizens[0].bearing, 157);
  await second.close();

  const third = await start(t, file, 25);
  const d = await third.connect('Bo', a.initial.code);
  assert.ok(d.initial.city.citizens[0].visit.remaining <= 9);
  const done = (await d.next(m => m.city?.elapsed === 55)).city;
  assert.equal(done.healthcare.completed, 1);
  assert.equal(done.citizens[0].visit, undefined);
  assert.equal(done.citizens[0].health, 100);
  assert.ok(done.citizens[0].protectedUntil > done.elapsed);
  assert.equal(done.ledger.filter(row => row.label.includes('completed Checkup')).length, 1);
  assert.equal((await third.connect('Cal')).initial.city.healthcare, undefined);
  await third.close();
});

test('shared precinct opens once and its investigation survives restart', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'robot-city-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'rooms.sqlite');
  const first = await start(t, file);
  const a = await first.connect('Ada');
  const b = await first.connect('Bo', a.initial.code);
  await a.next();
  const order = { type: 'safety', station: 'west', key: 'open', revision: 0 };
  a.send(order);
  b.send(order);
  let city = (await a.next()).city;
  assert.equal(city.credits, 480);
  assert.deepEqual((await b.next()).city, city);
  const loser = city.ledger[0].actor === 'Ada' ? b : a;
  assert.match((await loser.next()).error, /changed/);
  for (const key of ['assign', 'report', 'investigate']) {
    a.send({ ...order, key, district: 'port', caseId: 1, revision: city.revision });
    city = (await a.next()).city;
  }
  assert.equal(city.safety.cases.port.investigating, true);
  await first.close();
  const second = await start(t, file, 30);
  const c = await second.connect('Bo', a.initial.code);
  const done = (await c.next(m => m.city?.elapsed === 20)).city;
  assert.equal(done.safety.resolved, 1);
  assert.deepEqual(done.safety.cases, {});
  assert.equal((await second.connect('Cal')).initial.city.safety, undefined);
});
