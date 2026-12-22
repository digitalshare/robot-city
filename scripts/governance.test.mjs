import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { world } from '../src/town/world.js';
import { economy, restoreEconomy } from '../src/town/economy.js';
import { council, restoreCouncil, convene, buildBlock, housing } from '../src/town/governance.js';
import {
  welcomeResident,
  seedCrews,
  persistRoster,
  restoreRoster,
  deployRobot,
  updateRobot,
} from '../src/town/robots.js';
import { survey, route } from '../src/town/routing.js';
import { nextHop } from '../src/town/jobs.js';

const initial = world.buildings.length;
const mount = (d) => world.buildings.push(d);
const build = () => buildBlock({ x: 30, z: 10 }, mount);
function round() {
  economy.elapsed += 30;
  return convene(build, welcomeResident);
}
beforeEach(() => {
  world.buildings.length = initial;
  world.robots.length = 0;
  restoreEconomy(null);
  restoreCouncil();
});
test('automatic council funds services and builds once, with a protected reserve', () => {
  council.auto = true;
  economy.credits = 300;
  round();
  assert.equal(economy.credits, 248);
  assert.equal(housing().length, 0);
  economy.credits = 600;
  round();
  assert.equal(economy.credits, 328);
  assert.equal(housing()[0].count, 2);
  assert.equal(convene(build, welcomeResident), false);
  assert.equal(economy.power, 100);
  assert.equal(economy.spent, 324);
});
test('manual taxation and power control arrivals, full blocks reject overflow', () => {
  assert.equal(build(), null);
  council.requested = ['housing'];
  council.rate = 20;
  round();
  assert.equal(world.robots.length, 0);
  council.rate = 10;
  economy.power = 2;
  round();
  assert.equal(world.robots.length, 0);
  economy.power = 50;
  for (let i = 0; i < 5; i++) round();
  assert.equal(economy.earned, 20);
  assert.equal(housing()[0].count, 8);
  assert.equal(deployRobot('citizen', 'flats-0'), null);
  const extra = deployRobot('citizen', world.buildings[0].id);
  assert.equal(updateRobot(extra.id, { home: 'flats-0' }), null);
});
test('unfunded services expire and invalid sites do not debit the city', () => {
  assert.ok(buildBlock({ x: 200, z: 10 }, mount));
  assert.equal(economy.credits, 600);
  council.requested = ['traffic'];
  economy.credits = 12;
  round();
  assert.deepEqual(council.active, ['traffic']);
  round();
  assert.deepEqual(council.active, []);
  assert.equal(economy.credits, 0);
});
test('resident identities, buildings and funded services survive reload without extra crews', () => {
  globalThis.localStorage = {
    setItem(k, v) {
      this[k] = v;
    },
    getItem(k) {
      return this[k];
    },
  };
  council.auto = true;
  round();
  persistRoster();
  const keys = world.robots.map((r) => r.agentKey);
  world.robots.length = 0;
  world.buildings.length = initial;
  restoreCouncil();
  assert.ok(restoreRoster(null, mount));
  assert.deepEqual(seedCrews(world.buildings.slice(initial)), []);
  assert.deepEqual(
    world.robots.map((r) => r.agentKey),
    keys,
  );
  assert.ok(council.active.includes('traffic'));
  assert.equal(convene(build, welcomeResident), false);
});
test('busy roundabout diverts robots without adding hops', () => {
  const normal = nextHop('r0', 'r4');
  survey([{ b: { id: normal }, blocked: 1 }]);
  assert.equal(route('r0', 'r4', false), normal);
  let node = route('r0', 'r4', true);
  assert.notEqual(node, normal);
  for (let i = 1; i < 4; i++) node = route(node, 'r4', true);
  assert.equal(node, 'r4');
});

test('automatic growth stops at 32 apartments across four blocks', () => {
  const sites = [[30, 10], [-30, 10], [30, -30], [-30, -30]];
  economy.credits = 3000;
  council.auto = true;
  for (let i = 0; i < 20; i++) {
    economy.elapsed += 30;
    convene(() => {
      const [x, z] = sites[council.blocks.length] || [10, 30];
      return buildBlock({ x, z }, mount);
    }, welcomeResident);
  }
  assert.deepEqual(housing().map((home) => home.count), [8, 8, 8, 8]);
  assert.equal(new Set(world.robots.map((r) => r.agentKey)).size, 32);
  assert.equal(economy.spent, 4 * 220 + 20 * 52);
});
