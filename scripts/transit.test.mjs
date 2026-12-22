import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createTransit, dispatch, tickTransit, vehicleBodies, ahead, point } from '../src/town/transit.js';
import { economy, restoreEconomy } from '../src/town/economy.js';

beforeEach(() => restoreEconomy(null));

test('ten minutes of traffic retain bumper gaps, transfer passengers and clear incidents', () => {
  const state = createTransit();
  let queue = false,
    red = false;
  for (let i = 0; i < 12000; i++) {
    tickTransit(state, 0.05, [], i > 6000);
    for (const [j, v] of state.fleet.entries()) {
      const next = state.fleet[(j + 1) % state.fleet.length];
      assert.ok(ahead(v.s, next.s) >= (v.length + next.length) / 2 + 1.2);
      assert.ok(v.speed >= 0 && v.speed <= v.limit);
      queue ||= v.reason === 'Queue';
      red ||= v.reason === 'Signal';
    }
  }
  assert.ok(queue && red);
  assert.ok(state.delivered > 300);
  assert.ok(state.responses >= 6);
  assert.ok(state.energy > 0);
  assert.ok(Math.abs(84 - economy.power - state.energy) < 1e-8);
  assert.equal(new Set(vehicleBodies(state).map((b) => b.id)).size, 49);
});
test('cars brake at a crossing and accelerate after it clears', () => {
  const state = createTransit(),
    car = state.fleet[1];
  const barrier = car.s + 16;
  tickTransit(state, 10, [point(barrier)]);
  assert.equal(car.speed, 0);
  assert.ok(ahead(car.s, barrier) >= car.length / 2);
  tickTransit(state, 1);
  assert.ok(car.speed > 0 && car.speed <= 3.01);
});
test('one emergency at a time, with service before the queue is released', () => {
  const state = createTransit();
  assert.equal(dispatch(state), true);
  assert.equal(dispatch(state), false);
  const car = state.call.target;
  tickTransit(state, 3);
  assert.equal(car.speed, 0);
  assert.equal(state.responses, 0);
  tickTransit(state, 35);
  assert.equal(state.responses, 1);
  assert.equal(state.call, null);
  assert.ok(car.travel > 0);
});
test('depleted service waits at a platform until grid power returns', () => {
  const state = createTransit(),
    bus = state.fleet[0];
  bus.battery = 4;
  economy.power = 0;
  tickTransit(state, 12);
  assert.equal(bus.s, state.stops[0].s);
  assert.equal(bus.speed, 0);
  assert.equal(state.energy, 0);
  economy.power = 5;
  tickTransit(state, 6);
  assert.ok(bus.s > state.stops[0].s + 4);
  assert.ok(state.energy > 0);
});

test('adaptive control shortens red for a queue and gives rescue priority', () => {
  const state = createTransit();
  const light = state.signals[0];
  state.time = 16;
  state.fleet[0].s = light.s - 17;
  state.fleet[1].s = light.s - 5;
  tickTransit(state, 0.025);
  assert.equal(light.phase, 'red');
  tickTransit(state, 0.025, [], true);
  assert.equal(light.phase, 'green');
  state.rescue.s = light.s - 12;
  dispatch(state);
  tickTransit(state, 0.025);
  assert.equal(light.phase, 'green');
});
