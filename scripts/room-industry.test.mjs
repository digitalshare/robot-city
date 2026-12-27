import test from 'node:test';
import assert from 'node:assert/strict';
import { newEconomy } from '../src/town/economy.js';
import { plants, blocked } from '../src/room-industry.js';
import { industryOrder, runIndustry } from './room-industry.js';
import { roomTerrain } from './room-motion.js';

const order = (city, key, operation = 'build', enabled) => industryOrder(city, { key, operation, enabled });

function district() {
  const city = newEconomy();
  for (const p of plants) assert.equal(order(city, p.id), undefined);
  return city;
}

function cycle(city) {
  city.elapsed += 10;
  runIndustry(city);
}

test('industrial sites require real materials and a reserve, reject stale controls and occupy land', () => {
  const city = newEconomy();
  const inside = roomTerrain(23);
  for (const plant of plants) assert.ok(!inside(...plant.pos));
  assert.ok(order(city, '__proto__'));
  assert.ok(order(city, 'mine', 'upgrade'));
  city.credits = 179;
  assert.ok(order(city, 'mine'));
  city.credits++;
  city.stock.parts = 1;
  assert.ok(order(city, 'mine'));
  assert.equal(city.industry, undefined);
  city.stock.parts++;
  order(city, 'mine');
  assert.equal(city.credits, 100);
  assert.equal(city.stock.parts, 0);
  assert.ok(order(city, 'mine'));
  assert.ok(order(city, 'mine', 'toggle', 'false'));
});

test('three distinct cycles turn ore and quartz into alloy and finished inventory', () => {
  const city = district();
  assert.equal(city.credits, 180);
  city.elapsed = 1;
  runIndustry(city);
  assert.equal(city.power, 84);
  city.elapsed = 0;
  cycle(city);
  assert.deepEqual(city.industry.stock, { ore: 4, quartz: 2, alloy: 0 });
  cycle(city);
  assert.deepEqual(city.industry.stock, { ore: 4, quartz: 2, alloy: 2 });
  assert.equal(city.stock.parts, 19);
  cycle(city);
  assert.equal(city.stock.parts, 22);
  assert.equal(city.stock.medicine, 26);
  assert.equal(city.stock.supplies, 46);
  assert.equal(city.power, 79.5);
  assert.equal(city.production, 4.5);
});

test('upgrades allow two complete batches and individual pauses survive upgrades', () => {
  const city = district();
  order(city, 'mine', 'toggle', false);
  order(city, 'mine', 'upgrade');
  assert.equal(city.credits, 105);
  assert.ok(order(city, 'mine', 'upgrade'));
  cycle(city);
  assert.equal(city.industry.stock.ore, 0);
  order(city, 'mine', 'toggle', true);
  cycle(city);
  assert.equal(city.industry.stock.ore, 8);
  assert.equal(city.industry.plants.mine.batches, 2);
  assert.equal(city.production, 1);
});

test('no partial output or ingredient loss when a bin fills, power runs low or freight reserves space', () => {
  const city = district();
  city.industry.stock = { ore: 0, quartz: 19, alloy: 4 };
  city.stock.parts = 48;
  city.links = [{ shipment: { incoming: true, key: 'parts', quantity: 10 } }];
  city.stock.medicine = 39;
  assert.match(blocked(city, plants[2]), /room/);
  const before = structuredClone(city.stock);
  cycle(city);
  assert.deepEqual(city.stock, before);
  assert.equal(city.industry.stock.alloy, 4);
  assert.equal(city.power, 84);
  city.links = [];
  city.power = 10.5;
  cycle(city);
  assert.equal(city.stock.parts, 51);
  assert.equal(city.power, 10);
  assert.equal(city.industry.stock.alloy, 3);
  cycle(city);
  assert.equal(city.power, 10);
});

test('fire and pause stop processing, stadium emergencies block medical output only', () => {
  const city = district();
  city.industry.stock.alloy = 2;
  city.incident = { site: 'factory' };
  cycle(city);
  assert.equal(city.power, 84);
  city.incident = { site: 'sports' };
  city.productionEnabled = false;
  cycle(city);
  assert.equal(city.power, 84);
  city.productionEnabled = true;
  cycle(city);
  assert.equal(city.stock.medicine, 24);
  assert.equal(city.stock.parts, 22);
  assert.equal(city.industry.stock.alloy, 1);
});
