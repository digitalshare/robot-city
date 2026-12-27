import test from 'node:test';
import assert from 'node:assert/strict';
import { newEconomy } from '../src/town/economy.js';
import { population } from '../src/room-citizens.js';
import { beds, occupied, sick, protectedFor, physician } from '../src/room-health.js';
import { initCitizens, tickCitizens } from './room-citizens.js';
import { tickHousing } from './room-housing.js';
import { educationOrder } from './room-education.js';
import { healthOrder } from './room-health.js';

function town() {
  const city = newEconomy();
  initCitizens(city);
  return city;
}
const order = (city, key, target = 'Pip') => healthOrder(city, { key, target });
function advance(city, seconds) {
  for (let i = 0; i < seconds; i++) {
    city.elapsed++;
    tickCitizens(city);
  }
}

test('appointments reserve supplies and beds and leave capacity for medical emergencies', () => {
  const city = town();
  city.incident = { site: 'sports' };
  assert.ok(order(city, 'unknown'));
  assert.ok(order(city, 'checkup', 'Nobody'));
  city.stock.medicine = 2;
  assert.ok(order(city, 'treatment'));
  assert.equal(order(city, 'checkup'), undefined);
  assert.ok(order(city, 'checkup'));
  assert.ok(order(city, 'checkup', 'Bolt'));
  assert.equal(city.stock.medicine, 1);
  city.sites = { clinic: { engineer: 'Ada' } };
  assert.equal(beds(city), 3);
  assert.equal(order(city, 'checkup', 'Bolt'), undefined);
  assert.equal(occupied(city), 2);
  city.credits = 189;
  assert.ok(order(city, 'ward'));
  city.credits++;
  city.stock.parts = 3;
  assert.ok(order(city, 'ward'));
  city.stock.parts++;
  assert.equal(order(city, 'ward'), undefined);
  assert.equal(city.credits, 100);
  assert.equal(city.stock.parts, 0);
  assert.equal(beds(city), 5);
  assert.ok(order(city, 'ward'));
});

test('checkups wait for arrival and power, prevent exposure and expire on city time', () => {
  const city = town(), bot = city.citizens[0];
  city.environment = { pollution: 80 };
  bot.commute = { line: 'coral' };
  assert.ok(order(city, 'checkup'));
  bot.commute = { waiting: true };
  order(city, 'checkup');
  assert.equal(bot.commute, undefined);
  advance(city, 10);
  assert.equal(bot.visit.remaining, 10);
  city.power = 10;
  advance(city, 40);
  assert.equal(bot.bearing, 157);
  assert.equal(bot.visit.remaining, 10);
  city.power = 10.5;
  advance(city, 10);
  assert.equal(bot.health, 100);
  assert.equal(protectedFor(city, bot), 120);
  assert.equal(city.healthcare.completed, 1);
  assert.ok(order(city, 'checkup'));
  advance(city, 119);
  assert.equal(bot.health, 100);
  advance(city, 1);
  assert.equal(bot.health, 86);
  assert.equal(protectedFor(city, bot), 0);
});

test('illness stops work and growth until treatment restores health and approval', () => {
  const city = town();
  city.housing = { willow: { open: true } };
  city.environment = { pollution: 75 };
  advance(city, 90);
  assert.ok(city.citizens.every(sick));
  const bot = city.citizens[0];
  const produced = bot.produced;
  advance(city, 30);
  assert.equal(bot.produced, produced);
  assert.equal(bot.activity, 'Sick leave');
  assert.ok(population(city).approval < 65);
  assert.equal(tickHousing(city), false);
  city.environment.pollution = 0;
  for (const patient of city.citizens.slice(0, 2)) {
    patient.bearing = 157;
    order(city, 'treatment', patient.name);
  }
  advance(city, 20);
  assert.equal(bot.health, 84);
  assert.ok(!sick(bot));
  assert.equal(tickHousing(city), true);
  assert.equal(city.citizens.length, 4);
});

test('physician speeds care and temporarily leaves the post for their own visit', () => {
  const city = town(), [doctor, patient] = city.citizens;
  doctor.bearing = patient.bearing = 157;
  doctor.qualifications = ['foundation', 'physician'];
  const hire = { operation: 'hire', key: 'physician', target: doctor.name };
  assert.equal(educationOrder(city, hire), undefined);
  advance(city, 1);
  assert.equal(physician(city), doctor);
  order(city, 'checkup', patient.name);
  advance(city, 5);
  assert.equal(city.healthcare.completed, 1);
  order(city, 'checkup');
  assert.equal(physician(city), undefined);
  advance(city, 9);
  assert.equal(doctor.visit.remaining, 1);
  advance(city, 2);
  assert.equal(physician(city), doctor);
});

test('study pauses during a visit and resumes with the same qualification progress', () => {
  const city = town(), bot = city.citizens[0];
  bot.study = { key: 'foundation', remaining: 6 };
  bot.bearing = 157;
  order(city, 'checkup');
  advance(city, 10);
  assert.equal(bot.study.remaining, 6);
  advance(city, 10);
  assert.deepEqual(bot.qualifications, ['foundation']);
});
