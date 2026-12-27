import test from 'node:test';
import assert from 'node:assert/strict';
import { newEconomy, goods } from '../src/town/economy.js';
import { dayLength, location } from '../src/room-citizens.js';
import { roomTerrain } from './room-motion.js';
import { initCitizens, greet, tickCitizens } from './room-citizens.js';

function town() {
  const city = newEconomy();
  initCitizens(city);
  return city;
}

function run(city, end) {
  while (city.elapsed < end) {
    city.elapsed++;
    tickCitizens(city);
  }
}

test('residents commute on land, produce during shifts, visit leisure stops and go home', () => {
  const city = town();
  const inside = roomTerrain(123);
  const activities = city.citizens.map(() => new Set());
  for (let second = 1; second <= dayLength; second++) {
    const last = city.citizens.map(b => location(b.bearing));
    run(city, second);
    city.citizens.forEach((b, i) => {
      const { x, z } = location(b.bearing);
      assert.ok(inside(x, z));
      assert.ok(Math.hypot(x - last[i].x, z - last[i].z) < 4.5);
      activities[i].add(b.activity);
    });
  }
  for (const [i, stop] of ['Park', 'Stadium', 'Buddy Cafe'].entries()) {
    assert.ok(activities[i].has(stop));
    assert.ok(activities[i].has('Home'));
    assert.ok(city.citizens[i].produced > 0);
  }
  assert.equal(city.power + city.production, 84);
});

test('greetings check range, persist a single bonus and respect capacity and energy reserves', () => {
  const city = town();
  const pip = city.citizens[0];
  const here = location(pip.bearing);
  assert.ok(greet(city, 'Ada', here, 'unknown'));
  assert.ok(greet(city, 'Ada', null, 'Pip'));
  assert.ok(greet(city, 'Ada', { x: 0, z: 0 }, 'Pip'));
  assert.equal(greet(city, 'Ada', here, 'Pip'), undefined);
  assert.ok(greet(city, 'Bo', here, 'Pip'));
  city.stock.supplies = goods.supplies.capacity - 1;
  run(city, 90);
  assert.equal(city.stock.supplies, goods.supplies.capacity);
  assert.equal(pip.bonus, true);
  city.stock.supplies -= 5;
  city.power = 10.5;
  run(city, 120);
  assert.equal(city.power, 10);
  assert.equal(pip.bonus, true);
  city.power = 84;
  run(city, 270);
  assert.ok(greet(city, 'Bo', here, 'Pip'));
  run(city, 330);
  assert.equal(pip.bonus, false);
  assert.equal(pip.produced, 4);
});

test('citizens react to outages, industrial fires and paused production', () => {
  const city = town();
  city.incident = { site: 'factory' };
  run(city, 90);
  assert.equal(city.citizens[2].activity, 'Sheltering at the pier');
  assert.equal(city.citizens[2].produced, 0);
  city.incident = { site: 'sports' };
  run(city, 135);
  assert.equal(city.citizens[1].activity, 'Sheltering at the pier');
  city.productionEnabled = false;
  city.incident = null;
  run(city, 375);
  assert.ok(city.citizens.every(b => b.activity === 'Off duty at home'));
});
