import test from 'node:test';
import assert from 'node:assert/strict';
import { newEconomy } from '../src/town/economy.js';
import { nearestStop, aboard, boardingRange } from '../src/room-transit.js';
import { roomTerrain, spawn } from './room-motion.js';
import { placeAtStop, ride, applyTrips } from './room-rides.js';
import { transitOrder, tickTransit } from './room-transit.js';
import { initCitizens, tickCitizens } from './room-citizens.js';

function setup() {
  const city = newEconomy();
  transitOrder(city, { key: 'coral', operation: 'open' });
  const room = { city, inside: roomTerrain(31), avatars: new Map() };
  const player = spawn(room.avatars, 'Ada');
  room.avatars.set('Ada', player);
  return { room, city, player, bus: city.transit.buses.coral };
}
const ticket = { type: 'ride', key: 'coral', from: 0, to: 2 };
function advance(city, seconds, trips = []) {
  for (let i = 0; i < seconds; i++) {
    city.elapsed++;
    if (city.citizens) tickCitizens(city);
    tickTransit(city, trips);
  }
}

test('station boarding validates location, line, destination and travel mode', () => {
  const { room, player } = setup();
  assert.ok(ride(room, null, ticket));
  assert.ok(ride(room, player, ticket));
  for (let i = 0; i < 4; i++) {
    placeAtStop(room, player, i);
    const near = nearestStop(player);
    assert.equal(near.index, i);
    assert.ok(near.distance <= boardingRange);
    assert.ok(room.inside(player.x, player.z));
  }
  placeAtStop(room, player, 0);
  for (const bad of [{ from: 1 }, { to: 0 }, { to: '2' }, { to: 4 }, { key: 'aqua' }, { key: '__proto__' }])
    assert.ok(ride(room, player, { ...ticket, ...bad }));
  player.drive = true;
  assert.ok(ride(room, player, ticket));
  player.drive = false;
  assert.equal(ride(room, player, ticket), undefined);
  assert.ok(ride(room, player, ticket));
  assert.equal(ride(room, player, { type: 'leaveBus' }), undefined);
  assert.equal(player.trip, undefined);
});

test('limited seats, intermediate stops and early exit do not create free fare revenue', () => {
  const { room, city, player, bus } = setup();
  placeAtStop(room, player, 0);
  ride(room, player, ticket);
  const trips = [player.trip, ...Array.from({ length: 8 }, () => ({ ...player.trip }))];
  advance(city, 13, trips);
  assert.equal(trips.filter(t => t.aboard).length, 8);
  assert.equal(bus.delivered, 0);
  assert.equal(city.credits, 480);
  assert.equal(player.trip.arrived, undefined);
  advance(city, 3, trips);
  assert.equal(bus.riders, 0);
  ride(room, player, { type: 'leaveBus' });
  assert.equal(nearestStop(player).index, 1);
  trips.shift();
  advance(city, 10, trips);
  assert.equal(trips.filter(t => t.arrived).length, 7);
  assert.equal(city.credits, 480);
  applyTrips(room, new Map([[player, trips[0]]]));
  assert.equal(nearestStop(player).index, 2);
});

test('worker commutes survive serialization, count against capacity and reward attendance once', () => {
  const { city, bus } = setup();
  initCitizens(city);
  advance(city, 30);
  assert.ok(city.citizens.every(bot => bot.commute.waiting));
  advance(city, 30);
  assert.equal(aboard(city, 'coral'), 3);
  assert.equal(bus.riders, 5);
  const saved = JSON.parse(JSON.stringify(city));
  advance(saved, 30);
  assert.equal(aboard(saved, 'coral'), 0);
  for (const bot of saved.citizens) {
    assert.equal(bot.onTime, true);
    assert.equal(bot.produced, 2);
  }
  advance(saved, 30);
  assert.ok(saved.citizens.every(bot => bot.produced === 3));
});

test('missed departures and suspended rides release workers to walk to their jobs', () => {
  for (const time of [30, 60]) {
    const { city, bus } = setup();
    initCitizens(city);
    advance(city, time);
    bus.enabled = false;
    advance(city, 120 - time);
    assert.ok(city.citizens.every(bot => !bot.commute && bot.attended === 1 && !bot.onTime && bot.produced >= 1));
  }
});
