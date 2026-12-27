import test from 'node:test';
import assert from 'node:assert/strict';
import { newEconomy } from '../src/town/economy.js';
import { coast, capacity, occupied, conditions, itinerary } from '../src/room-tourism.js';
import { roomTerrain } from './room-motion.js';
import { tourismOrder, tickTourism } from './room-tourism.js';

const build = (city, key) => tourismOrder(city, { operation: 'build', key });
const select = (city, key) => tourismOrder(city, { operation: 'route', key });
const pause = city => tourismOrder(city, { operation: 'toggle', enabled: false });

function advance(city, seconds) {
  for (let i = 0; i < seconds; i++) {
    city.elapsed++;
    tickTourism(city);
  }
}

function resort() {
  const city = newEconomy();
  for (const site of coast) assert.equal(build(city, site.id), undefined);
  assert.equal(select(city, 'both'), undefined);
  return city;
}

test('waterfront lots are reserved and orders check resources, prerequisites and types', () => {
  const city = newEconomy();
  const inside = roomTerrain(31);
  for (const site of coast) assert.equal(inside(...site.pos), false);
  assert.ok(build(city, 'reef'));
  assert.ok(build(city, '__proto__'));
  assert.ok(select(city, 'rest'));
  city.credits = 199;
  assert.ok(build(city, 'bay'));
  city.credits++;
  city.stock.parts = 2;
  assert.ok(build(city, 'bay'));
  assert.equal(city.tourism, undefined);
  city.stock.parts++;
  assert.equal(build(city, 'bay'), undefined);
  assert.equal(city.credits, 100);
  assert.equal(city.stock.parts, 0);
  assert.ok(build(city, 'bay'));
  assert.ok(select(city, 'sky'));
  assert.ok(select(city, 'unknown'));
  assert.ok(tourismOrder(city, { operation: 'toggle', enabled: 'false' }));
});

test('groups retain their itinerary and settle exactly once even with arrivals paused', () => {
  const city = resort(), t = city.tourism;
  assert.equal(capacity(t), 16);
  advance(city, 30);
  assert.equal(city.stock.supplies, 46);
  assert.equal(occupied(t), 4);
  assert.equal(select(city, 'rest'), undefined);
  advance(city, 30);
  assert.deepEqual(t.groups.map(g => g.route), ['both', 'rest']);
  assert.equal(itinerary(t.groups[0], 48).label, 'Reef Aquarium');
  assert.equal(itinerary(t.groups[0], 71).label, 'Sky Tower');
  assert.equal(city.power, 83);
  assert.equal(pause(city), undefined);
  advance(city, 30);
  assert.equal(t.last.rating, 85);
  assert.equal(t.earned, 48);
  assert.equal(t.served, 4);
  advance(city, 100);
  assert.equal(t.earned, 68);
  assert.equal(city.credits, 228);
  assert.equal(t.served, 8);
  assert.equal(occupied(t), 0);
});

test('events and transport change demand, congestion, satisfaction and checkout traffic', () => {
  const city = resort();
  city.transit = { buses: { aqua: { enabled: true } }, waiting: [0, 0, 0, 0], lost: 0 };
  city.event = { key: 'lantern', seconds: 1 };
  assert.equal(conditions(city).demand, 8);
  advance(city, 30);
  pause(city);
  city.environment = { pollution: 50 };
  city.transit.waiting = [23, 10, 0, 0];
  assert.equal(conditions(city).demand, 4);
  advance(city, 60);
  assert.equal(city.tourism.last.rating, 67);
  assert.equal(city.tourism.last.revenue, 80);
  assert.equal(city.transit.waiting[0], 24);
  assert.equal(city.transit.lost, 7);
});

test('full hotels, supply limits and safety holds prevent overbooking or overdrafts', () => {
  const city = newEconomy();
  build(city, 'bay');
  city.event = { key: 'lantern', seconds: 10 };
  city.stock.supplies = 1;
  city.power = 10.5;
  advance(city, 30);
  assert.equal(occupied(city.tourism), 3);
  assert.equal(city.power, 10);
  assert.equal(city.stock.supplies, 0);
  city.stock.supplies = 20;
  advance(city, 30);
  assert.equal(occupied(city.tourism), 3);
  city.power = 30;
  advance(city, 60);
  assert.equal(occupied(city.tourism), 6);
  assert.equal(city.tourism.missed, 8);
  city.incident = { site: 'factory' };
  advance(city, 30);
  assert.equal(occupied(city.tourism), 1);
  city.incident = null;
  city.environment = { pollution: 75 };
  advance(city, 30);
  assert.equal(occupied(city.tourism), 0);
  assert.equal(city.power, 29);
});
