import test from 'node:test';
import assert from 'node:assert/strict';
import { newEconomy } from '../src/town/economy.js';
import { lines, station, congested, waiting, seats, fare, leg } from '../src/room-transit.js';
import { tickTransit, transitOrder } from './room-transit.js';

const order = (city, operation, key = 'coral', enabled) => transitOrder(city, { operation, key, enabled });
function advance(city, seconds) {
  for (let i = 0; i < seconds; i++) {
    city.elapsed++;
    tickTransit(city);
  }
}

test('transit funding checks materials, reserve, duplicate commands and invalid lines', () => {
  const city = newEconomy();
  advance(city, 10);
  assert.ok(order(city, 'open', '__proto__'));
  assert.ok(order(city, 'upgrade'));
  city.credits = 219;
  assert.ok(order(city, 'open'));
  city.credits++;
  city.stock.parts = 4;
  assert.ok(order(city, 'open'));
  assert.equal(city.transit, undefined);
  city.stock.parts++;
  assert.equal(order(city, 'open'), undefined);
  assert.equal(city.credits, 100);
  assert.equal(city.stock.parts, 0);
  assert.ok(order(city, 'open'));
  assert.ok(order(city, 'toggle', 'coral', 'false'));
  city.credits = 170;
  city.stock.parts = 3;
  assert.equal(order(city, 'upgrade'), undefined);
  assert.equal(seats(city.transit.buses.coral), 16);
  assert.ok(order(city, 'upgrade'));
  assert.equal(city.credits, 100);
});

test('departure reserves power, paused trips retain riders and arrivals pay exactly once', () => {
  const city = newEconomy();
  order(city, 'open');
  const bus = city.transit.buses.coral;
  city.power = 10;
  advance(city, 3);
  assert.equal(bus.lowPower, true);
  assert.equal(waiting(city.transit), 12);
  city.power = 10.5;
  advance(city, 1);
  assert.equal(bus.riders, 3);
  assert.equal(city.power, 10);
  order(city, 'toggle', 'coral', false);
  advance(city, 10);
  assert.equal(bus.distance, 2);
  assert.equal(city.credits, 480);
  order(city, 'toggle', 'coral', true);
  advance(city, 11);
  assert.equal(bus.distance, leg);
  assert.equal(bus.delivered, 3);
  assert.equal(bus.riders, 0);
  advance(city, 4);
  assert.equal(city.credits, 480 + 3 * fare);
  assert.equal(city.charging, 0.5);
});

test('growth fills queues, congestion slows service, speed changes cannot skip stops', () => {
  const city = newEconomy();
  city.citizens = Array(9).fill({});
  city.industry = { plants: { mine: {}, foundry: {}, works: {} } };
  order(city, 'open');
  order(city, 'toggle', 'coral', false);
  advance(city, 40);
  const network = city.transit;
  assert.deepEqual(network.waiting, [9, 11, 7, 11]);
  assert.ok(congested(network));
  order(city, 'toggle', 'coral', true);
  advance(city, 2);
  const bus = network.buses.coral;
  assert.equal(bus.distance, 1);
  assert.equal(bus.riders, 8);
  assert.equal(congested(network), false);
  advance(city, 7);
  assert.equal(bus.distance, 15);
  bus.distance = 23;
  city.elapsed++;
  network.waiting.fill(0);
  advance(city, 1);
  assert.equal(bus.distance, 24);
  assert.equal(bus.delivered, 8);
  order(city, 'toggle', 'coral', false);
  advance(city, 300);
  assert.equal(waiting(network), 96);
  assert.ok(network.lost > 0);
});

test('opposite lines conserve shared queues, passengers and revenue across many laps', () => {
  const city = newEconomy();
  for (const line of lines) order(city, 'open', line.id);
  advance(city, 13);
  const buses = Object.values(city.transit.buses);
  assert.deepEqual(lines.map((line, i) => station(line, buses[i])), [1, 1]);
  advance(city, 587);
  const delivered = buses.reduce((sum, bus) => sum + bus.delivered, 0);
  const aboard = buses.reduce((sum, bus) => sum + bus.riders, 0);
  assert.equal(12 + 60 * 4, waiting(city.transit) + city.transit.lost + delivered + aboard);
  assert.equal(city.credits, 360 + delivered * fare);
  assert.ok(buses.every(bus => bus.distance >= leg * 4));
});
