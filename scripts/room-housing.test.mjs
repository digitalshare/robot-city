import test from 'node:test';
import assert from 'node:assert/strict';
import { apartments, population, profileOf, location } from '../src/room-citizens.js';
import { newEconomy } from '../src/town/economy.js';
import { roomTerrain } from './room-motion.js';
import { initCitizens, tickCitizens } from './room-citizens.js';
import { assign, buildHousing, tickHousing } from './room-housing.js';

function room() {
  const city = newEconomy();
  initCitizens(city);
  return city;
}

function run(city, until) {
  while (city.elapsed < until) {
    city.elapsed++;
    tickCitizens(city);
    tickHousing(city);
  }
}

test('housing funding validates lots, materials, reserve and duplicate payments', () => {
  const city = room();
  assert.ok(buildHousing(city, 'unknown'));
  city.credits = 249;
  assert.match(buildHousing(city, 'willow'), /reserve/);
  city.credits = 250;
  city.stock.parts = 4;
  assert.match(buildHousing(city, 'willow'), /materials/);
  city.stock.parts = 5;
  assert.equal(buildHousing(city, 'willow'), undefined);
  assert.ok(buildHousing(city, 'willow'));
  assert.equal(city.credits, 100);
  assert.equal(city.stock.parts, 0);
  assert.equal(city.stock.supplies, 40);
  run(city, 11);
  assert.equal(population(city).capacity, 3);
  run(city, 12);
  assert.equal(population(city).capacity, 6);
  assert.equal(city.citizens.length, 3);
});

test('low satisfaction holds immigration until service recovers', () => {
  const city = room();
  buildHousing(city, 'coral');
  city.incident = { site: 'factory' };
  run(city, 20);
  assert.equal(population(city).approval, 60);
  assert.equal(city.citizens.length, 3);
  city.incident = null;
  city.power = 20;
  run(city, 40);
  assert.equal(city.citizens.length, 3);
  city.power = 84;
  city.stock.supplies = 9;
  run(city, 60);
  assert.equal(city.citizens.length, 3);
  city.stock.supplies = 30;
  run(city, 80);
  assert.equal(city.citizens[3].home, 'coral');
  assert.equal(city.citizens[3].job, 'supplies');
});

test('both blocks fill once with distinct workers and balanced jobs on navigable routes', () => {
  const city = room();
  const inside = roomTerrain(42);
  for (const lot of apartments) {
    assert.ok(!inside(...lot.pos));
    buildHousing(city, lot.id);
  }
  for (let t = 1; t <= 480; t++) {
    run(city, t);
    for (const bot of city.citizens) {
      const { x, z } = location(bot.bearing);
      assert.ok(inside(x, z));
    }
  }
  assert.equal(city.citizens.length, 9);
  assert.equal(new Set(city.citizens.map(b => b.name)).size, 9);
  for (const lot of apartments) assert.equal(city.citizens.filter(b => b.home === lot.id).length, 3);
  for (const job of ['parts','supplies','medicine'])
    assert.equal(city.citizens.filter(b => profileOf(b).key === job).length, 3);
});

test('changing jobs preserves identity and applies to actual shift output', () => {
  const city = room();
  buildHousing(city, 'willow');
  run(city, 20);
  const bot = city.citizens[3];
  assert.ok(assign(city, 'Pip', 'parts'));
  assert.ok(assign(city, 'Iris', 'unknown'));
  assert.ok(assign(city, 'Iris', bot.job));
  assert.equal(assign(city, 'Iris', 'medicine'), undefined);
  assert.equal(profileOf(bot).name, 'Iris');
  run(city, 90);
  assert.equal(bot.activity, 'Hospital');
  assert.equal(bot.produced, 1);
});
