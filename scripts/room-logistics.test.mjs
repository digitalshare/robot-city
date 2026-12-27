import test from 'node:test';
import assert from 'node:assert/strict';
import { newEconomy } from '../src/town/economy.js';
import { allowance, outlook } from '../src/room-logistics.js';
import { configure, marketReview, measure } from './room-logistics.js';

const plan = { enabled: true, limit: 80, targets: { supplies: 70, parts: 0, medicine: 0 } };

test('automatic purchasing is opt-in, validates targets and protects the reserve and minute cap', () => {
  const city = newEconomy();
  marketReview(city);
  assert.equal(city.credits, 600);
  for (const bad of [{ enabled: 1 }, { targets: {} }, { targets: { ...plan.targets, supplies: 81 } }, { limit: 501 }])
    assert.ok(configure(city, { ...plan, ...bad }));
  assert.equal(city.logistics, undefined);
  configure(city, plan);
  city.elapsed = 10;
  marketReview(city);
  assert.equal(city.stock.supplies, 58);
  assert.equal(city.credits, 520);
  configure(city, { ...plan, enabled: false });
  configure(city, plan);
  city.elapsed = 20;
  marketReview(city);
  assert.equal(allowance(city), 0);
  city.elapsed = 60;
  city.credits = 109;
  marketReview(city);
  assert.equal(city.credits, 101);
  assert.equal(city.stock.supplies, 59);
});

test('forecast counts inbound once, separates replenishment from production and ages out old demand', () => {
  const city = newEconomy();
  configure(city, plan);
  city.elapsed = 10;
  city.links = [{ shipment: { incoming: true, quantity: 10, key: 'supplies' } }];
  const change = (delta, production) => {
    const before = structuredClone(city);
    city.stock.supplies += delta;
    measure(city, before, production);
  };
  change(-8, false);
  change(6, true);
  change(5, false);
  assert.deepEqual(outlook(city, 'supplies'), { target: 70, inbound: 10, made: 6, used: 8, forecast: 59, need: 11 });
  city.productionEnabled = false;
  assert.equal(outlook(city, 'supplies').forecast, 53);
  city.elapsed = 70;
  assert.equal(outlook(city, 'supplies').forecast, 61);
  city.stock.supplies = 70;
  marketReview(city);
  assert.equal(city.credits, 600);
});

test('local orders prioritize proportional shortages and defer contracted goods', () => {
  const city = newEconomy();
  configure(city, { ...plan, targets: { supplies: 50, medicine: 40, parts: 60 } });
  city.elapsed = 10;
  city.links = [{ peer: 'partner', contract: { from: 'partner', key: 'parts' } }];
  marketReview(city);
  assert.equal(city.stock.parts, 32);
  assert.equal(city.stock.medicine, 25);
  assert.equal(city.stock.supplies, 49);
  assert.equal(city.logistics.spent, 28);
});
