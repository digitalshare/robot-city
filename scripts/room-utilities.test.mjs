import test from 'node:test';
import assert from 'node:assert/strict';
import { newEconomy } from '../src/town/economy.js';
import { facilities, newUtilities, serviceBlock } from '../src/room-utilities.js';
import { roomTerrain } from './room-motion.js';
import { utilityOrder } from './room-utilities.js';
import { industryOrder, runIndustry } from './room-industry.js';

function district() {
  const city = newEconomy();
  for (const key of ['mine', 'foundry', 'works', 'medical']) {
    industryOrder(city, { operation: 'build', key });
  }
  city.industry.stock = { ore: 8, quartz: 4, alloy: 4 };
  city.citizens = Array(9).fill({});
  return city;
}

function cycle(city) {
  city.elapsed += 10;
  runIndustry(city);
}

test('utility lots are reserved and only funded once with valid resources', () => {
  const city = newEconomy();
  const inside = roomTerrain(31);
  for (const facility of facilities) assert.equal(inside(...facility.pos), false);
  assert.ok(utilityOrder(city, { key: '__proto__' }));
  const buy = () => utilityOrder(city, { key: 'pump', credits: 0 });
  city.credits = 164;
  assert.ok(buy());
  city.credits++;
  city.stock.parts = 1;
  assert.ok(buy());
  assert.equal(city.utilities, undefined);
  city.stock.parts++;
  assert.equal(buy(), undefined);
  assert.equal(city.credits, 100);
  assert.equal(city.stock.parts, 0);
  assert.ok(buy());
});

test('legacy industrial rooms gain basic service and only completed batches create waste', () => {
  const city = district();
  city.elapsed = 1;
  runIndustry(city);
  assert.equal(city.utilities, undefined);
  city.elapsed = 0;
  cycle(city);
  const u = city.utilities;
  assert.deepEqual([u.water, u.wastewater, u.scrap], [17, 7, 4]);
  city.productionEnabled = false;
  cycle(city);
  assert.deepEqual([u.water, u.wastewater, u.scrap], [18, 6, 4]);
  assert.equal(u.last.batches, 0);
});

test('residents take priority, each tank limits batches and powered facilities restore throughput', () => {
  for (const key of ['pump', 'treatment']) {
    const city = district();
    const u = city.utilities = newUtilities();
    if (key === 'pump') u.water = 0;
    else u.wastewater = 24;
    cycle(city);
    assert.equal(u.last.batches, 1);
    assert.match(serviceBlock(u), key === 'pump' ? /water$/ : /full/);
    assert.equal(utilityOrder(city, { key }), undefined);
    cycle(city);
    assert.equal(u.last.batches, 4);
    assert.equal(serviceBlock(u), undefined);
    assert.equal(city.power, 80);
  }
});

test('recycling respects freight reservations, power reserve, pauses and scrap capacity', () => {
  const city = district();
  utilityOrder(city, { key: 'recycler' });
  const u = city.utilities;
  u.scrap = 16;
  city.stock.parts = 50;
  city.links = [{ shipment: { incoming: true, key: 'parts', quantity: 10 } }];
  cycle(city);
  assert.equal(u.last.recycled, 0);
  assert.equal(u.scrap, 16);
  assert.equal(u.last.discarded, 3);
  city.links = [];
  city.power = 10.5;
  city.productionEnabled = false;
  cycle(city);
  assert.equal(u.scrap, 16);
  city.productionEnabled = true;
  cycle(city);
  assert.equal(city.power, 10);
  assert.equal(city.stock.parts, 51);
  assert.equal(u.scrap, 12);
  city.power = 11;
  cycle(city);
  assert.equal(u.last.recycled, 2);
  assert.equal(u.scrap, 4);
});
