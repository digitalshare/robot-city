import test from 'node:test';
import assert from 'node:assert/strict';
import { rescue, expireCall } from './room-rescue.js';
import { calls, duration } from '../src/room-rescue.js';
import { newEconomy, tickEconomy } from '../src/town/economy.js';
import { roomTerrain } from './room-motion.js';

for (const call of calls) {
  test(call.title + ' suspends service and rewards two responders once', () => {
    const city = newEconomy();
    const site = call.site;
    const start = { type: 'dispatch', site };
    const work = { type: 'respond', site };
    const [a, b] = call.tasks;
    const [x, z] = call.pos;
    const player = site === 'factory' ? { x: x - 18, z } : { x, z: z + 18 };
    assert.ok(roomTerrain(123)(player.x, player.z));
    assert.ok(rescue(city, start, 'A', 'Resident'));
    assert.equal(rescue(city, start, 'A', 'Dispatcher'), undefined);
    assert.ok(rescue(city, start, 'B', 'Dispatcher'));
    const service = () => site === 'power' ? city.generated : city.stock[site === 'factory' ? 'parts' : 'medicine'];
    const before = service();
    tickEconomy(10, city);
    assert.equal(service(), before);
    const initial = structuredClone(city.stock);
    assert.ok(rescue(city, work, 'A', a.role));
    assert.ok(rescue(city, work, 'A', a.role, { x, z: z + 26 }));
    assert.ok(rescue(city, work, 'A', b.role, player));
    assert.deepEqual(initial, city.stock);
    assert.equal(rescue(city, work, 'A', a.role, player), undefined);
    assert.equal(city.stock[a.key], initial[a.key] - a.units);
    assert.ok(rescue(city, work, 'a', b.role, player));
    city.stock[b.key] = b.units - 1;
    assert.ok(rescue(city, work, 'B', b.role, player));
    city.stock[b.key]++;
    assert.equal(rescue(city, work, 'B', b.role, player), undefined);
    assert.equal(city.stock[b.key], 0);
    assert.equal(city.incident, null);
    assert.ok(rescue(city, work, 'B', b.role, player));
    assert.ok(rescue(city, start, 'A', 'Dispatcher'));
    assert.equal(city.credits, 600 + call.reward);
    const restored = service();
    tickEconomy(30, city);
    assert.ok(service() > restored);
    assert.equal(rescue(city, start, 'A', 'Dispatcher'), undefined);
  });
}

test('timeout restores the grid once with no reward', () => {
  const city = newEconomy();
  rescue(city, { type: 'dispatch', site: 'power' }, 'Ada', 'Dispatcher');
  tickEconomy(duration - 1, city);
  assert.equal(expireCall(city), false);
  tickEconomy(1, city);
  assert.equal(expireCall(city), true);
  assert.equal(expireCall(city), false);
  assert.equal(city.credits, 600);
  assert.equal(city.lastCall.responder, null);
  tickEconomy(1, city);
  assert.ok(city.generated > 0);
});
