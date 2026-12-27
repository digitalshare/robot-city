import test from 'node:test';
import assert from 'node:assert/strict';
import { newEconomy } from '../src/town/economy.js';
import { conditions as residents } from '../src/room-citizens.js';
import { conditions as tourism } from '../src/room-tourism.js';
import { rating } from '../src/room-safety.js';
import { safetyOrder, tickSafety } from './room-safety.js';

const order = (city, key, district = 'center', station = 'west', caseId = 1) =>
  safetyOrder(city, { key, district, station, caseId });
function advance(city, seconds) {
  while (seconds--) {
    city.elapsed++;
    tickSafety(city);
  }
}
function town() {
  const city = newEconomy();
  assert.equal(order(city, 'open'), undefined);
  return city;
}

test('public safety is opt-in and stations protect reserves', () => {
  const city = newEconomy();
  advance(city, 180);
  assert.equal(city.safety, undefined);
  assert.match(order(city, 'report'), /station/);
  city.credits = 219;
  assert.match(order(city, 'open'), /reserve/);
  city.credits++;
  const parts = city.stock.parts;
  order(city, 'open');
  assert.match(order(city, 'open'), /Already/);
  assert.match(order(city, 'program'), /reserve/);
  assert.equal(city.stock.parts, parts - 4);
  assert.equal(city.credits, 100);
});

test('a patrol handles one investigation independently of emergency calls', () => {
  const city = town();
  city.incident = { site: 'power' };
  order(city, 'report');
  assert.match(order(city, 'report'), /Already/);
  assert.match(order(city, 'investigate'), /patrol/);
  order(city, 'assign');
  order(city, 'open', 'center', 'parkway');
  assert.match(order(city, 'assign', 'center', 'parkway'), /Already/);
  assert.match(order(city, 'investigate', 'center', 'west', 5), /unavailable/);
  order(city, 'investigate');
  assert.match(order(city, 'assign', 'port'), /Finish/);
  city.power = 10.05;
  advance(city, 46);
  assert.equal(city.power, 10);
  assert.equal(city.safety.cases.center.remaining, 14);
  city.power = 20;
  advance(city, 14);
  assert.equal(city.safety.resolved, 1);
  assert.equal(city.incident.site, 'power');
  assert.match(order(city, 'report'), /closed/);
  assert.equal(order(city, 'assign', null), undefined);
});

test('unresolved cases reduce approval, demand and comfort, with bounded loss and recovery', () => {
  const city = town();
  const before = tourism(city);
  order(city, 'report');
  assert.ok(tourism(city).comfort < before.comfort);
  assert.ok(tourism(city).demand < before.demand);
  assert.ok(residents(city).issues.includes('Public safety'));
  city.credits = 105;
  advance(city, 60);
  assert.equal(city.credits, 100);
  assert.equal(city.safety.missed, 1);
  assert.equal(rating(city), 50);
  advance(city, 30);
  assert.equal(city.safety.penalty, 15);
});

test('patrol and community program prevent scheduled incidents together', () => {
  const city = town();
  order(city, 'assign');
  order(city, 'program');
  assert.match(order(city, 'program'), /funded/);
  advance(city, 90);
  assert.equal(city.safety.prevented, 1);
  order(city, 'program', 'port');
  assert.ok(rating(city) >= 85);
  advance(city, 90);
  assert.equal(city.safety.cases.port.id, 1);
});
