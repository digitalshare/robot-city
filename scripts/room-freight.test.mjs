import test from 'node:test';
import assert from 'node:assert/strict';
import { routes, schedule, voyage } from '../src/room-freight.js';
import { stockLimit } from '../src/town/goods.js';
import { newEconomy, tickEconomy } from '../src/town/economy.js';
import { initCitizens, tickCitizens } from './room-citizens.js';

test('ships wait for a future sailing, interpolate the crossing and stop on arrival', () => {
  for (const route of routes) {
    const ship = schedule(route, 30000);
    assert.equal(ship.depart, 30000 + route.interval * 1000);
    assert.equal(ship.arrive - ship.depart, route.seconds * 1000);
    assert.match(voyage(ship, 30000).status, /Departs/);
    assert.equal(voyage(ship, ship.depart - 1).progress, 0);
    assert.equal(voyage(ship, (ship.depart + ship.arrive) / 2).progress, 0.5);
    assert.equal(voyage(ship, ship.arrive + 1).progress, 1);
  }
});

test('factory and citizen output respect combined inbound shipments without counting outbound goods', () => {
  const city = newEconomy();
  initCitizens(city);
  city.links = [true, true, false].map(incoming => ({ shipment: { incoming, key: 'parts', quantity: 10 } }));
  assert.equal(stockLimit(city, 'parts'), 40);
  assert.equal(stockLimit(city, 'medicine'), 40);
  city.stock.parts = 39;
  city.elapsed = 89;
  city.citizens[2].bearing = 124;
  tickEconomy(1, city);
  tickCitizens(city);
  assert.equal(city.stock.parts, 40);
  tickEconomy(30, city);
  assert.equal(city.stock.parts, 40);
  city.stock.parts = 39;
  tickCitizens(city);
  assert.equal(city.stock.parts, 40);
});
