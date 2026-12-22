import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { world } from '../src/town/world.js';
import { economy, restoreEconomy, tickEconomy, trade, quote } from '../src/town/economy.js';
import { businessDef, construct, staff, transfer, firmId } from '../src/town/business.js';
import { jobFor, arrive, dispatch, target } from '../src/town/jobs.js';
import { marketSnapshot, askAdviser } from '../src/town/adviser.js';
import { removeRobot, persistRoster, restoreRoster } from '../src/town/robots.js';

const initial = world.buildings.length;
const site = { x: 30, z: 10 };
beforeEach(() => {
  world.buildings.length = initial;
  restoreEconomy(null);
  world.robots.length = 0;
});
function openShop() {
  assert.equal(construct('parts', site), null);
  const firm = economy.firms[0];
  world.buildings.push(businessDef(firm));
  return firm;
}

test('30-second market rounds keep spreads positive and reject stale orders', () => {
  economy.productionEnabled = false;
  economy.stock.parts = 0;
  const old = quote('parts', 'buy');
  tickEconomy(29);
  assert.equal(quote('parts', 'buy'), old);
  tickEconomy(1);
  assert.ok(quote('parts', 'buy') > old);
  assert.match(trade('parts', 'buy', 1, old), /Price changed/);
  assert.equal(economy.credits, 600);
  for (let i = 0; i < 30; i++) {
    tickEconomy(30);
    assert.ok(quote('parts', 'buy') > quote('parts', 'sell'));
    assert.ok(quote('parts', 'sell') > 0);
  }
});

test('construction enforces valid sites, unique businesses and funds', () => {
  assert.ok(construct('medicine', { x: 0, z: -30 }));
  assert.ok(construct('unknown', site));
  openShop();
  assert.ok(construct('parts', site));
  assert.ok(construct('medicine', site));
  assert.equal(economy.credits, 390);
  economy.credits = 0;
  assert.ok(construct('medicine', { x: -25, z: 0 }));
  assert.equal(economy.firms.length, 1);
});

test('employment assigns the right stock, pays once and permits transfer after release', () => {
  const firm = openShop();
  const r = { id: 'rb-1', name: 'Zephyr', home: 'warehouse', modelId: 'medic' };
  world.robots.push(r);
  assert.equal(staff(firm, r.id), null);
  assert.equal(dispatch(r, 'mall'), false);
  const job = jobFor(r);
  assert.equal(target(job), 'b:warehouse');
  arrive(r, target(job));
  assert.equal(job.cargo, 'parts');
  assert.equal(target(job), 'b:' + firmId('parts'));
  assert.ok(staff(firm, null));
  assert.ok(transfer(firm));
  arrive(r, 'b:enterprise-parts');
  arrive(r, 'b:enterprise-parts');
  assert.equal(r.wages, 5);
  assert.equal(firm.sales, 37);
  assert.equal(economy.credits, 390 + 37 - 5);
  assert.equal(staff(firm, null), null);
  assert.equal(transfer(firm), null);
  assert.ok(staff(firm, r.id));
  assert.equal(firm.owned, false);
  assert.equal(transfer(firm), null);
  assert.equal(firm.owned, true);
  assert.equal(economy.credits, 338);
});

test('firm ownership, wages, employment and current prices survive reload', (t) => {
  const data = new Map();
  globalThis.localStorage = { setItem: (k, v) => data.set(k, v), getItem: (k) => data.get(k) };
  t.after(() => {
    delete globalThis.localStorage;
  });
  const firm = openShop();
  const r = { id: 'rb-3', name: 'Nova', modelId: 'hauler', home: 'factory' };
  world.robots.push(r);
  staff(firm, r.id);
  arrive(r, 'b:factory');
  arrive(r, 'b:enterprise-parts');
  tickEconomy(90);
  const prices = { ...economy.prices };
  persistRoster();
  restoreEconomy(null);
  world.robots.length = 0;
  world.buildings.length = initial;
  assert.ok(restoreRoster((f) => world.buildings.push(businessDef(f))));
  assert.deepEqual(economy.prices, prices);
  assert.equal(world.robots[0].wages, 5);
  assert.equal(economy.firms[0].worker, r.id);
  removeRobot(r.id);
  assert.equal(economy.firms[0].worker, null);
});

test('adviser only selects an allowed action and cannot spend credits', async () => {
  economy.stock.medicine = 0;
  const snapshot = marketSnapshot();
  assert.equal(snapshot.choices[0].id, 'buy-medicine');
  const choice = await askAdviser(snapshot, async () => ({
    ok: true,
    text: '{"id":"buy-medicine","quantity":999,"reason":"Low stock"}',
  }));
  assert.equal(choice.quantity, 5);
  await assert.rejects(
    askAdviser(snapshot, async () => ({ ok: true, text: '{"id":"build","reason":"No"}' })),
  );
  assert.equal(economy.credits, 600);
  assert.equal(economy.stock.medicine, 0);
});

test('a hired street robot physically completes repeated deliveries to the new graph leaf', async (t) => {
  const THREE = await import('three');
  const { initCrowd, updateCrowd } = await import('../src/town/crowd.js');
  const { connectToGraph, rng } = await import('../src/town/data.js');
  t.mock.method(Math, 'random', rng(34));
  const firm = openShop();
  const robot = { id: 'rb-10', name: 'Ash', modelId: 'courier', home: 'power', speed: 3, color: '#ffffff' };
  world.robots.push(robot);
  connectToGraph('b:enterprise-parts', firm.x, firm.z);
  assert.equal(staff(firm, robot.id), null);
  initCrowd(new THREE.Scene());
  const camera = new THREE.PerspectiveCamera();
  for (let i = 0; i < 3000 && firm.wages < 10; i++) updateCrowd(0.05, i * 50, camera);
  assert.equal(firm.wages, 10);
  assert.equal(robot.wages, 10);
  assert.equal(economy.delivered, 2);
  assert.equal(economy.credits, 600 - 210 + firm.sales - firm.wages);
});
