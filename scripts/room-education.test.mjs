import test from 'node:test';
import assert from 'node:assert/strict';
import { newEconomy, unitEnergy, productionLimit } from '../src/town/economy.js';
import { campuses, staffed } from '../src/room-education.js';
import { conditions } from '../src/room-tourism.js';
import { roomTerrain } from './room-motion.js';
import { educationOrder } from './room-education.js';
import { initCitizens, tickCitizens } from './room-citizens.js';
import { industryOrder, runIndustry } from './room-industry.js';
import { tourismOrder } from './room-tourism.js';

function town() {
  const city = newEconomy();
  initCitizens(city);
  return city;
}
const order = (city, operation, key, target = 'Pip') => educationOrder(city, { operation, key, target });
function advance(city, n) {
  for (let i = 0; i < n; i++) {
    city.elapsed++;
    tickCitizens(city);
  }
}

test('school construction and classes enforce treasury, supplies, prerequisites and seat limits', () => {
  const city = town();
  const inside = roomTerrain(23);
  for (const site of campuses) assert.ok(!inside(...site.pos));
  assert.ok(order(city, 'build', '__proto__'));
  assert.ok(order(city, 'build', 'university'));
  assert.ok(order(city, 'enrol', 'foundation'));
  city.credits = 164;
  assert.ok(order(city, 'build', 'school'));
  city.credits++;
  city.stock.parts = 1;
  assert.ok(order(city, 'build', 'school'));
  city.stock.parts++;
  assert.equal(order(city, 'build', 'school'), undefined);
  assert.equal(city.credits, 100);
  assert.equal(city.stock.parts, 0);
  assert.ok(order(city, 'enrol', 'foundation'));
  city.credits = 600;
  assert.ok(order(city, 'build', 'school'));
  assert.ok(order(city, 'enrol', 'science'));
  assert.ok(order(city, 'hire', 'science'));
  city.stock.supplies = 1;
  assert.ok(order(city, 'enrol', 'foundation'));
  city.stock.supplies = 10;
  for (const name of ['Pip', 'Bolt']) assert.equal(order(city, 'enrol', 'foundation', name), undefined);
  assert.ok(order(city, 'enrol', 'foundation', 'Luma'));
  assert.equal(city.stock.supplies, 6);
  assert.equal(city.credits, 570);
});

test('class progress waits for arrival and safe conditions, persists and grants a single qualification', () => {
  const city = town();
  const bot = city.citizens[0];
  order(city, 'build', 'school');
  bot.commute = { line: 'coral' };
  assert.ok(order(city, 'enrol', 'foundation'));
  bot.commute = { waiting: true };
  order(city, 'enrol', 'foundation');
  assert.equal(bot.commute, undefined);
  advance(city, 10);
  assert.equal(bot.study.remaining, 20);
  city.incident = { site: 'sports' };
  advance(city, 50);
  assert.equal(bot.study.remaining, 20);
  assert.equal(bot.produced, 0);
  city.incident = null;
  city.power = 10;
  advance(city, 10);
  assert.equal(bot.study.remaining, 20);
  city.power = 30;
  advance(city, 19);
  const saved = JSON.parse(JSON.stringify(city));
  advance(saved, 1);
  assert.deepEqual(saved.citizens[0].qualifications, ['foundation']);
  assert.equal(saved.citizens[0].study, undefined);
  assert.ok(order(saved, 'enrol', 'foundation'));
  assert.ok(order(saved, 'enrol', 'engineering'));
  assert.equal(order(saved, 'enrol', 'science'), undefined);
});

test('qualified researchers replace regular work, protect power and unlock industrial technologies in order', () => {
  const city = town();
  for (const bot of city.citizens) bot.qualifications = ['foundation', 'science'];
  city.citizens[0].bearing = 190;
  assert.equal(order(city, 'hire', 'science'), undefined);
  assert.ok(order(city, 'hire', 'science', 'Bolt'));
  assert.ok(order(city, 'enrol', 'engineering'));
  city.power = 10.5;
  advance(city, 10);
  assert.equal(city.power, 10);
  advance(city, 10);
  assert.equal(city.research.points, 5);
  assert.ok(order(city, 'discover', 'smart'));
  city.power = 100;
  advance(city, 50);
  assert.equal(city.citizens[0].produced, 0);
  assert.equal(city.research.points, 30);
  assert.ok(order(city, 'discover', 'automation'));
  assert.ok(order(city, 'discover', 'solar'));
  assert.equal(order(city, 'discover', 'smart'), undefined);
  assert.equal(unitEnergy(city), 0.4);
  assert.ok(order(city, 'discover', 'smart'));
  advance(city, 120);
  assert.equal(order(city, 'discover', 'automation'), undefined);
  assert.equal(productionLimit(city, 'supplies'), 2);
  advance(city, 200);
  assert.equal(order(city, 'discover', 'replication'), undefined);
  assert.equal(productionLimit(city, 'parts'), 2);
  advance(city, 20);
  assert.equal(city.research.points, 0);
  assert.equal(order(city, 'release', 'science'), undefined);
  assert.ok(!staffed(city, 'science'));
  assert.ok(city.citizens[0].qualifications.includes('science'));
});

test('engineers respect freight reservations and managers improve hospitality only when on duty', () => {
  const city = town(), bot = city.citizens[0];
  bot.qualifications = ['foundation', 'engineering', 'hospitality'];
  assert.ok(order(city, 'hire', 'engineering'));
  assert.ok(order(city, 'hire', 'hospitality'));
  industryOrder(city, { key: 'works', operation: 'build' });
  city.industry.stock.alloy = 2;
  city.stock.parts = 43;
  city.links = [{ shipment: { incoming: true, key: 'parts', quantity: 10 } }];
  order(city, 'hire', 'engineering');
  advance(city, 10);
  runIndustry(city);
  assert.equal(city.stock.parts, 47);
  advance(city, 10);
  runIndustry(city);
  assert.equal(city.stock.parts, 50);
  order(city, 'release', 'engineering');
  tourismOrder(city, { operation: 'build', key: 'bay' });
  order(city, 'hire', 'hospitality');
  assert.equal(conditions(city).comfort, 65);
  advance(city, 10);
  assert.equal(conditions(city).comfort, 75);
  city.incident = { site: 'factory' };
  advance(city, 1);
  assert.equal(staffed(city, 'hospitality'), false);
});
