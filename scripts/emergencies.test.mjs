import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { economy, restoreEconomy, tickEconomy, startIncident, drawCharge } from '../src/town/economy.js';
import { createTransit, dispatch, dispatchRepair, resumeRepair, tickTransit } from '../src/town/transit.js';

beforeEach(() => restoreEconomy(null));

function reload() {
  restoreEconomy(JSON.parse(JSON.stringify(economy)));
  const state = createTransit();
  resumeRepair(state);
  return state;
}

test('outage uses stored energy and repairs survive reload before, during and after dispatch', () => {
  economy.upgrades.push('grid');
  assert.ok(startIncident('power'));
  assert.equal(startIncident('factory'), false);
  economy.power = 11;
  tickEconomy(10);
  assert.equal(economy.generated, 0);
  assert.equal(economy.power, 10);
  assert.equal(drawCharge(100), 100);
  assert.equal(economy.power, 9);
  let state = reload();
  assert.equal(state.call, null);
  assert.ok(dispatchRepair(state));
  assert.equal(dispatch(state), false);
  tickTransit(state, 3);
  const position = state.rescue.s;
  state = reload();
  assert.ok(Math.abs(position - state.rescue.s) < 1e-8);
  assert.equal(dispatchRepair(state), false);
  for (let i = 0; i < 40 && !state.call.service; i++) tickTransit(state, 1);
  tickTransit(state, 4);
  const progress = state.call.service;
  assert.ok(progress >= 4 && progress < 6);
  state = reload();
  assert.equal(state.call.service, progress);
  tickTransit(state, 6);
  assert.ok(economy.incident);
  tickTransit(state, 3);
  assert.equal(economy.incident, null);
  assert.equal(reload().call, null);
  assert.equal(economy.credits, 540);
  assert.equal(economy.stock.parts, 30);
  assert.equal(economy.spent, 60);
  tickEconomy(10);
  assert.equal(economy.generated, 4);
});

test('roadside call and resource shortfalls prevent dispatch without partial payment', () => {
  const state = createTransit();
  assert.ok(dispatch(state));
  startIncident('factory');
  assert.equal(dispatchRepair(state), false);
  tickTransit(state, 30);
  assert.equal(state.responses, 1);
  economy.credits = 44;
  assert.equal(dispatchRepair(state), false);
  assert.equal(economy.stock.parts, 32);
  economy.credits = 45;
  economy.stock.parts = 1;
  assert.equal(dispatchRepair(state), false);
  assert.equal(economy.credits, 45);
  economy.stock.parts = 2;
  assert.ok(dispatchRepair(state));
  state.nextCall = state.time;
  tickTransit(state, 45);
  assert.equal(economy.incident, null);
  assert.equal(state.call, null);
  assert.equal(state.responses, 1);
  assert.ok(dispatch(state));
});

for (const [site, goods] of [['factory', 'parts'], ['warehouse', 'supplies']]) {
  test(site + ' damage stops only its production until recovery', () => {
    const state = createTransit();
    startIncident(site);
    dispatchRepair(state);
    const before = economy.stock[goods];
    tickEconomy(10);
    assert.equal(economy.stock[goods], before);
    assert.equal(economy.stock.medicine, 25);
    tickTransit(state, 50);
    tickEconomy(10);
    assert.equal(economy.stock[goods], before + 1);
  });
}

test('legacy and invalid incident data leave a usable economy', () => {
  const saved = structuredClone(economy);
  delete saved.incident;
  saved.credits = 123;
  restoreEconomy(saved);
  assert.equal(economy.incident, null);
  restoreEconomy({ ...saved, incident: { site: 'power', position: 0.2, service: -1 } });
  assert.equal(economy.incident, null);
  assert.equal(economy.credits, 123);
});
