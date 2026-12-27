import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { management, restoreManagement, inspectCity, cityScores, maintain, autoDispatch,
  reportDamage, restored, advice } from '../src/town/management.js';
import { economy, restoreEconomy } from '../src/town/economy.js';
import { council, restoreCouncil } from '../src/town/governance.js';
import { createTransit, dispatch, tickTransit } from '../src/town/transit.js';

beforeEach(() => {
  restoreEconomy(null);
  restoreCouncil(null);
  restoreManagement(null);
});

function meetings(n, condition = 'storm') {
  for (let i = 0; i < n; i++) {
    council.round++;
    inspectCity({ condition });
  }
}

test('automation defaults off and history retains twelve recent meetings', () => {
  meetings(40);
  assert.equal(management.history.length, 12);
  assert.equal(management.history.at(-1).round, 29);
  assert.equal(cityScores().health, 100);
  assert.equal(economy.incident, null);
  assert.equal(economy.spent, 0);
  assert.equal(reportDamage('power'), true);
  assert.equal(autoDispatch(createTransit()), false);
});

test('storms cause floods, low reserve damages grid and normal production ages the factory', () => {
  management.hazards = true;
  meetings(4);
  assert.equal(economy.incident.site, 'warehouse');
  assert.equal(maintain('warehouse'), false);
  meetings(6);
  assert.equal(economy.incident.site, 'warehouse');
  restoreEconomy(null);
  restoreManagement({ hazards: true });
  economy.power = 10;
  meetings(5, 'clear');
  assert.equal(economy.incident.site, 'power');
  restoreEconomy(null);
  restoreManagement({ hazards: true });
  meetings(13, 'clear');
  assert.equal(economy.incident.site, 'factory');
});

test('prevention spends once, respects reserve and allows manual override', () => {
  Object.assign(management, { hazards: true, maintenance: true });
  economy.credits = 120;
  meetings(2);
  assert.equal(economy.credits, 100);
  assert.equal(management.condition.warehouse, 100);
  assert.equal(economy.stock.parts, 31);
  meetings(2);
  assert.equal(management.condition.warehouse, 50);
  assert.equal(maintain('warehouse'), true);
  assert.equal(maintain('warehouse'), false);
  assert.equal(economy.credits, 80);
  economy.stock.parts = 0;
  assert.equal(maintain('power'), false);
  assert.equal(economy.credits, 80);
});

test('automatic response waits for roadside rescue, reserve and parts, then pays only once', () => {
  management.dispatch = true;
  const state = createTransit();
  dispatch(state);
  reportDamage('power');
  assert.equal(autoDispatch(state), false);
  tickTransit(state, 30);
  economy.credits = 159;
  assert.equal(autoDispatch(state), false);
  assert.match(advice(state), /reserve/);
  economy.credits++;
  economy.stock.parts = 2;
  assert.equal(autoDispatch(state), false);
  economy.stock.parts++;
  assert.ok(autoDispatch(state));
  assert.equal(autoDispatch(state), false);
  assert.equal(economy.credits, 100);
  assert.equal(economy.stock.parts, 0);
  tickTransit(state, 60);
  assert.equal(economy.incident, null);
  restored('power');
  assert.match(management.events[0], /restored/);
});

test('happiness responds to tax, services, employment and interrupted service', () => {
  const initial = cityScores();
  council.rate = 18;
  assert.ok(cityScores().happiness < initial.happiness);
  const taxed = cityScores();
  council.active = ['traffic'];
  economy.firms.push({ owned: true, worker: 'robot' });
  assert.ok(cityScores().happiness > taxed.happiness);
  assert.ok(cityScores().prosperity > taxed.prosperity);
  reportDamage('factory');
  assert.ok(cityScores().happiness < taxed.happiness);
  assert.ok(cityScores().resilience < taxed.resilience);
});

test('reload preserves settings, condition and history, ignores malformed fields', () => {
  management.hazards = true;
  meetings(3);
  const saved = JSON.parse(JSON.stringify(management));
  restoreManagement(saved);
  assert.deepEqual(management, saved);
  meetings(1);
  assert.equal(economy.incident.site, 'warehouse');
  restoreManagement({ hazards: 1, condition: { power: -1 }, history: [null], events: [42] });
  assert.equal(management.hazards, false);
  assert.equal(management.condition.power, 100);
  assert.deepEqual(management.history, []);
  assert.deepEqual(management.events, []);
});

test('simultaneous failures prioritize power and leave other sites online until recovery', () => {
  restoreManagement({ hazards: true, condition: { power: 1, factory: 1, warehouse: 1 } });
  meetings(1);
  assert.equal(economy.incident.site, 'power');
  assert.deepEqual(management.condition, { power: 0, factory: 1, warehouse: 1 });
  management.dispatch = true;
  const state = createTransit();
  assert.ok(autoDispatch(state));
  tickTransit(state, 50);
  assert.equal(economy.incident, null);
  restored('power');
  assert.equal(management.condition.power, 100);
  meetings(1);
  assert.equal(economy.incident.site, 'factory');
});
