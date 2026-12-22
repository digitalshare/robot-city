import assert from 'node:assert/strict';
import test, { beforeEach } from 'node:test';
import {
  economy,
  restoreEconomy,
  tickEconomy,
  trade,
  importEnergy,
  drawCharge,
} from '../src/town/economy.js';
import { dispatch, arrive, jobReport, updateBattery } from '../src/town/jobs.js';
import { world } from '../src/town/world.js';
import { removeRobot, persistRoster, restoreRoster } from '../src/town/robots.js';

beforeEach(() => {
  restoreEconomy(null);
  world.robots.length = 0;
});

function hauler() {
  const rec = { id: 'rb-1', name: 'Rivet', modelId: 'hauler', home: 'factory' };
  world.robots.push(rec);
  assert.ok(dispatch(rec, 'warehouse'));
  return rec;
}

test('trades update credits, stock and transaction history together', () => {
  assert.equal(trade('parts', 'buy', 5), null);
  assert.equal(economy.stock.parts, 37);
  assert.equal(economy.credits, 530);
  assert.equal(trade('parts', 'sell', 5), null);
  assert.equal(economy.stock.parts, 32);
  assert.equal(economy.credits, 580);
  assert.deepEqual(
    economy.ledger.map((e) => e.amount),
    [50, -70],
  );
});

test('invalid, over-capacity, oversold and unaffordable trades leave balances intact', () => {
  economy.credits = 2;
  const snapshot = structuredClone(economy);
  for (const args of [
    ['parts', 'sell', 33],
    ['supplies', 'buy', 33],
    ['medicine', 'buy', 1],
    ['parts', 'sell', -2],
    ['parts', 'sell', 0.5],
    ['parts', 'sell', NaN],
    ['bad', 'buy', 1],
    ['parts', 'free', 1],
  ]) {
    assert.ok(trade(...args));
  }
  assert.ok(importEnergy());
  assert.deepEqual(economy, snapshot);
});

test('production follows simulation time, warehouse capacity and the charging reserve', () => {
  economy.stock.parts = 60;
  tickEconomy(-0.02);
  tickEconomy(0.1);
  assert.equal(economy.production, 0);
  tickEconomy(20);
  assert.equal(economy.stock.supplies, 50);
  assert.equal(economy.stock.parts, 60);
  assert.equal(economy.production, 2);
  economy.productionEnabled = false;
  tickEconomy(10);
  assert.equal(economy.production, 2);
  economy.productionEnabled = true;
  economy.power = 2;
  tickEconomy(10);
  assert.equal(economy.production, 2);
  assert.ok(Math.abs(economy.power - 4.5) < 1e-8);
});

test('charging consumes only available energy and imports respect capacity', () => {
  const rec = hauler();
  Object.assign(rec.job, { station: 'g4', charging: true, battery: 50 });
  economy.power = 0.2;
  updateBattery(rec, {}, 5, 0);
  assert.equal(rec.job.battery, 70);
  assert.equal(economy.charging, 0.2);
  assert.equal(drawCharge(20), 0);
  assert.equal(importEnergy(), null);
  updateBattery(rec, {}, 5, 0);
  assert.equal(rec.job.battery, 100);
  assert.equal(economy.power, 9.7);
  assert.equal(economy.credits, 575);
  economy.power = 115;
  assert.ok(importEnergy());
  assert.equal(economy.credits, 575);
});

test('a shortage pauses pickup until restocked and a delivery pays only once', () => {
  const rec = hauler();
  economy.stock.parts = 0;
  arrive(rec, 'b:factory');
  assert.equal(jobReport(rec).status, 'Waiting for Machine parts');
  assert.equal(rec.job.phase, 'pickup');
  assert.equal(trade('parts', 'buy', 1), null);
  arrive(rec, 'b:factory');
  assert.equal(economy.stock.parts, 0);
  assert.equal(rec.job.cargo, 'parts');
  arrive(rec, 'b:warehouse');
  arrive(rec, 'b:warehouse');
  assert.equal(economy.delivered, 1);
  assert.equal(economy.credits, 609);
  assert.equal(rec.job.cargo, undefined);
});

test('reloading preserves a shipment and removing its robot returns the goods', (t) => {
  const store = new Map();
  globalThis.localStorage = { setItem: (k, v) => store.set(k, v), getItem: (k) => store.get(k) };
  t.after(() => {
    delete globalThis.localStorage;
  });
  const rec = hauler();
  arrive(rec, 'b:factory');
  trade('medicine', 'sell', 3);
  persistRoster();
  restoreEconomy(null);
  world.robots.length = 0;
  assert.ok(restoreRoster());
  assert.equal(economy.credits, 645);
  assert.equal(economy.stock.parts, 31);
  assert.equal(world.robots[0].job.cargo, 'parts');
  removeRobot(rec.id);
  assert.equal(economy.stock.parts, 32);
});
