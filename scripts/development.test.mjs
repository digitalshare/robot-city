import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { world } from '../src/town/world.js';
import { economy, restoreEconomy, tickEconomy } from '../src/town/economy.js';
import {
  ballot,
  development,
  finishProject,
  fundWinner,
  plans,
  progress,
  restoreDevelopment,
} from '../src/town/development.js';
import { initConstruction } from '../src/town/construction.js';
import { persistRoster, restoreRoster } from '../src/town/robots.js';
import { EXPANSIONS, graphNode, sectorBuildingDef, sectorPointAt } from '../src/town/data.js';

const core = world.buildings.length;
beforeEach(() => {
  world.buildings.length = core;
  world.expansionIndex = 0;
  world.robots = Array.from({ length: 56 }, (_, i) => ({
    id: 'rb-' + (i + 1),
    modelId: 'citizen',
    home: 'park',
    job: { battery: 80, history: [], completed: 0 },
  }));
  restoreEconomy(null);
  restoreDevelopment();
});

test('each robot casts one ballot and shortages change the winning project', () => {
  const initial = ballot();
  assert.equal(initial.winner.key, 'district');
  assert.equal(
    initial.rows.reduce((n, row) => n + row.votes, 0),
    56,
  );
  for (const r of world.robots) r.job.battery = 10;
  assert.equal(ballot().winner.key, 'grid');
  economy.stock.parts = 5;
  assert.equal(ballot().winner.key, 'factory');
  economy.stock.supplies = 3;
  assert.equal(ballot().winner, null);
});

test('funding protects reserves, consumes shared inventory once and never overlaps', () => {
  economy.credits = 284;
  const before = structuredClone(economy);
  assert.ok(fundWinner());
  assert.deepEqual(economy, before);
  economy.credits = 285;
  assert.equal(fundWinner(), null);
  assert.equal(development.project.key, 'grid');
  assert.equal(economy.credits, 100);
  assert.equal(economy.stock.parts, 24);
  assert.equal(economy.stock.supplies, 44);
  assert.ok(fundWinner());
  assert.equal(economy.ledger.length, 1);
  assert.equal(finishProject(), false);
});

test('ongoing work survives atomic roster save, then opens one road network', (t) => {
  const storage = new Map();
  globalThis.localStorage = { getItem: (k) => storage.get(k), setItem: (k, v) => storage.set(k, v) };
  t.after(() => delete globalThis.localStorage);
  development.auto = true;
  assert.equal(fundWinner(), null);
  tickEconomy(12);
  persistRoster();
  restoreEconomy(null);
  restoreDevelopment();
  assert.ok(restoreRoster());
  assert.equal(development.auto, true);
  assert.equal(progress(), 0.5);
  assert.equal(economy.credits, 325);
  tickEconomy(12);
  const mount = () => {
    const sector = EXPANSIONS[world.expansionIndex++];
    world.buildings.push(...sector.buildings.map((b) => sectorBuildingDef(sector, b)));
    return sector;
  };
  assert.equal(finishProject(mount), true);
  assert.equal(finishProject(mount), false);
  assert.equal(world.expansionIndex, 1);
  world.robots[0].home = 'quay-homes';
  persistRoster();
  world.buildings.length = core;
  world.expansionIndex = 0;
  world.robots.length = 0;
  assert.ok(restoreRoster(null, null, mount));
  assert.equal(world.robots[0].home, 'quay-homes');
  assert.equal(world.expansionIndex, 1);
  assert.equal(world.buildings.length, core + 4);
  assert.equal(development.project, null);
});

test('finished infrastructure boosts generation and part output within stock and power limits', () => {
  world.expansionIndex = 4;
  world.byId.factory = new THREE.Group();
  const scene = new THREE.Scene();
  const construction = initConstruction(scene);
  for (let i = 0; i < 2; i++) {
    assert.equal(fundWinner(), null);
    const key = development.project.key;
    construction.update();
    assert.ok(construction.site.rig.children.length);
    tickEconomy(plans[key].duration);
    construction.update();
    assert.ok(finishProject());
    construction.update();
    assert.equal(construction.site, null);
  }
  assert.equal(ballot().winner, null);
  assert.equal(scene.children.length, 2);
  restoreEconomy(structuredClone(economy));
  economy.power = 50;
  economy.stock.parts = 10;
  economy.stock.supplies = 80;
  economy.stock.medicine = 40;
  tickEconomy(10);
  assert.equal(economy.power, 53);
  assert.equal(economy.stock.parts, 12);
  economy.stock.parts = 59;
  tickEconomy(10);
  assert.equal(economy.stock.parts, 60);
  assert.equal(economy.power, 56.5);
});

test('stale sectors, unknown upgrades and replayed projects cannot open', () => {
  const saved = structuredClone(economy);
  saved.upgrades = ['exploit', 'grid', 'grid'];
  restoreEconomy(saved);
  assert.deepEqual(economy.upgrades, ['grid']);
  for (const project of [
    { key: 'district', start: 0, sector: 'north-ridge' },
    { key: 'factory', start: 9 },
    { key: 'grid', start: 0 },
    { key: 'invalid', start: 0 },
  ]) {
    restoreDevelopment({ sectors: 100, project }, () => assert.fail());
    assert.equal(development.project, null);
  }
});

test('all district building footprints clear the six-unit entrance roads', () => {
  for (const sector of EXPANSIONS) {
    const a = graphNode(sector.anchor);
    const b = sectorPointAt(sector, 0, sector.ring);
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    for (const building of sector.buildings) {
      const { pos: [x, z], footprint } = sectorBuildingDef(sector, building);
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)));
      assert.ok(Math.hypot(x - a.x - t * dx, z - a.z - t * dz) > footprint + 3, building.id);
    }
  }
});
