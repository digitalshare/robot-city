import test from 'node:test';
import assert from 'node:assert/strict';
import { newEconomy } from '../src/town/economy.js';
import { programs, safetyHold, turnout } from '../src/room-events.js';
import { eventOrder, tickEvent } from './room-events.js';
import { transitOrder } from './room-transit.js';

const book = (city, key = 'lantern', delay = 10) => eventOrder(city, { operation: 'book', key, delay });
const cancel = (city, key = 'lantern') => eventOrder(city, { operation: 'cancel', key });
function advance(city, n) {
  for (let i = 0; i < n; i++) {
    city.elapsed++;
    tickEvent(city);
  }
}

test('one valid booking at a time, cancellation refunds the fee but consumes setup stock', () => {
  const city = newEconomy();
  assert.ok(book(city, '__proto__'));
  assert.ok(book(city, 'cup', '10'));
  assert.ok(book(city, 'market', -1));
  city.credits = 159;
  assert.ok(book(city));
  city.credits++;
  city.stock.supplies = 3;
  assert.ok(book(city));
  assert.equal(city.event, undefined);
  city.stock.supplies++;
  assert.equal(book(city), undefined);
  assert.equal(city.credits, 100);
  assert.ok(book(city, 'cup'));
  assert.ok(cancel(city, 'cup'));
  advance(city, 9);
  assert.equal(cancel(city), undefined);
  assert.equal(city.stock.supplies, 0);
  assert.equal(city.credits, 160);
  assert.ok(cancel(city));
  advance(city, 70);
  assert.equal(city.lastEvent, undefined);
});

test('each program admits six waves and pays once at closing', () => {
  for (const p of programs) {
    const city = newEconomy();
    assert.equal(book(city, p.id, 30), undefined);
    advance(city, 29);
    assert.equal(city.event.visitors, 0);
    advance(city, 1);
    assert.ok(cancel(city, p.id));
    assert.equal(city.event.visitors, p.guests + 1);
    advance(city, 58);
    assert.equal(city.credits, 600 - p.cost);
    advance(city, 1);
    assert.equal(city.event, undefined);
    assert.equal(city.lastEvent.visitors, 6 * (p.guests + 1));
    assert.equal(city.power, 84 - 6 * p.power);
    const sales = p.id === 'market' ? 12 : 0;
    assert.equal(city.stock.supplies, 48 - p.supplies - sales);
    const gross = city.lastEvent.visitors * p.ticket + sales * 12;
    assert.equal(city.lastEvent.revenue, gross);
    advance(city, 100);
    assert.equal(city.credits, 600 - p.cost + gross);
  }
});

test('emergency, unsafe air and grid limits hold the clock and resume without duplicate admission', () => {
  const city = newEconomy();
  book(city, 'concert');
  city.incident = { site: 'sports' };
  advance(city, 19);
  assert.equal(city.event.seconds, 0);
  assert.equal(city.event.held, 10);
  assert.ok(cancel(city, 'concert'));
  city.incident = null;
  advance(city, 8);
  city.environment = { pollution: 75 };
  assert.equal(safetyHold(city), 'Unsafe air');
  advance(city, 10);
  assert.equal(city.event.seconds, 8);
  city.environment.pollution--;
  city.power = 11;
  advance(city, 10);
  assert.equal(city.power, 11);
  assert.equal(city.event.visitors, 6);
  city.power = 30;
  advance(city, 52);
  assert.equal(city.lastEvent.held, 30);
  assert.equal(city.lastEvent.revenue, 180);
});

test('the market sells only available stock and visitor demand respects transit capacity', () => {
  const city = newEconomy();
  city.citizens = Array(9).fill({});
  transitOrder(city, { key: 'aqua', operation: 'open' });
  const market = programs.find(p => p.id === 'market');
  assert.equal(turnout(city, market), 8);
  city.transit.buses.aqua.enabled = false;
  assert.equal(turnout(city, market), 7);
  city.transit.waiting = [23, 8, 3, 3];
  assert.equal(turnout(city, market), 5);
  city.stock.supplies = 3;
  book(city, 'market');
  advance(city, 10);
  assert.equal(city.stock.supplies, 0);
  assert.equal(city.event.sales, 1);
  assert.equal(city.transit.waiting[0], 24);
  assert.equal(city.transit.lost, 2);
  advance(city, 59);
  assert.equal(city.lastEvent.soldOut, 6);
  assert.equal(city.lastEvent.revenue, 42);
});
