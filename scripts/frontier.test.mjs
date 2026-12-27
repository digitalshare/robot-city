import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { generateIslands, frontier, islands, restoreFrontier, setSeed, startSurvey, finishSurvey,
  dronePosition, surveyProgress, settleIsland, collectIslandOutput } from '../src/town/frontier.js';
import { economy, restoreEconomy, tickEconomy } from '../src/town/economy.js';
import { graphConnected, graphNode, sectorBuildingDef, sectorRadiusAt, sectorPointAt, EXPANSIONS } from '../src/town/data.js';
import { world, dockSector, bounds } from '../src/town/world.js';
import { buildRoads, buildSectorRoads } from '../src/town/roads.js';
import { buildBridge, initFrontierView } from '../src/town/frontier-view.js';
import { driveSurface } from '../src/town/traffic.js';
import { persistRoster, restoreRoster, seedCrews } from '../src/town/robots.js';
import { addIslandChargers } from '../src/town/crowd.js';
import { createTransit } from '../src/town/transit.js';
import { nextHop, requestCharge, target } from '../src/town/jobs.js';

beforeEach(() => {
  restoreEconomy(null);
  restoreFrontier();
  economy.productionEnabled = false;
});

test('world seeds reproduce coastlines, districts and non-overlapping land across the southern sea', () => {
  assert.deepEqual(generateIslands(1), generateIslands(1));
  assert.notDeepEqual(generateIslands(1), generateIslands(2));
  for (let seed = 0; seed < 200; seed++) {
    const group = generateIslands(seed);
    assert.equal(new Set(group.map(s => s.kind)).size, 3);
    for (const s of group) {
      for (const other of [...group, ...EXPANSIONS]) {
        if (s === other) continue;
        const distance = Math.hypot(s.offset[0] - other.offset[0], s.offset[1] - other.offset[1]);
        assert.ok(distance > Math.max(...s.radii) + (other.radii ? Math.max(...other.radii) : 104 * other.scale));
      }
      assert.equal(new Set(s.buildings.map(b => b.k)).size, 3);
      for (const b of s.buildings) {
        const { pos } = sectorBuildingDef(s, b);
        const angle = Math.atan2(pos[1] - s.offset[1], pos[0] - s.offset[0]);
        assert.ok(b.lr + b.footprint < sectorRadiusAt(angle, s));
      }
    }
  }
});

test('survey locks seed, charges once and resumes the drone at the saved coordinates', () => {
  assert.equal(setSeed(-1), false);
  assert.ok(setSeed(42));
  assert.equal(startSurvey(4), false);
  assert.ok(startSurvey(0));
  assert.equal(startSurvey(1), false);
  assert.equal(setSeed(43), false);
  tickEconomy(12);
  assert.equal(surveyProgress(), 0.5);
  const position = dronePosition();
  assert.equal(finishSurvey(), null);
  restoreFrontier(structuredClone(frontier));
  assert.deepEqual(dronePosition(), position);
  tickEconomy(12);
  assert.equal(finishSurvey(), islands[0]);
  assert.equal(finishSurvey(), null);
  assert.equal(startSurvey(0), false);
  assert.equal(economy.spent, 25);
  assert.equal(setSeed(43), false);
});

test('air freight speeds surveys and settlement gates prevent partial or duplicate payments', () => {
  economy.research.discoveries = ['electric', 'logistics', 'air'];
  let count = 0;
  const found = () => settleIsland(1, () => count++);
  assert.equal(found(), false);
  economy.credits = 24;
  assert.equal(startSurvey(1), false);
  economy.credits = 364;
  assert.ok(startSurvey(1));
  tickEconomy(18);
  assert.equal(finishSurvey(), islands[1]);
  assert.equal(found(), false);
  economy.credits++;
  economy.stock.parts = 4;
  assert.equal(found(), false);
  economy.stock.parts++;
  assert.ok(found());
  assert.equal(found(), false);
  assert.equal(count, 1);
  assert.equal(economy.credits, 100);
  assert.equal(economy.stock.parts, 0);
  assert.equal(economy.stock.supplies, 40);
});

test('settlement output respects storage capacity and old saves start unexplored', () => {
  restoreFrontier({ surveyed: [1, 2, 0], settled: [1, 2, 0, 0, 99] });
  collectIslandOutput();
  assert.equal(economy.power, 89);
  assert.equal(economy.stock.parts, 34);
  assert.equal(economy.research.points, 4);
  economy.power = 119;
  economy.stock.parts = 59;
  collectIslandOutput();
  assert.equal(economy.power, 120);
  assert.equal(economy.stock.parts, 60);
  restoreFrontier({ settled: [1], mission: { index: 1, start: Infinity, duration: 24 } });
  assert.equal(frontier.mission, null);
  assert.deepEqual(frontier.settled, []);
  restoreFrontier();
  assert.deepEqual(frontier.surveyed, []);
});

test('every generated settlement has a rendered bridge, drivable surface and connected graph', () => {
  const scene = new THREE.Scene();
  const view = initFrontierView(scene);
  buildRoads(scene);
  for (const s of islands) {
    const land = view.reveal(s);
    assert.equal(view.reveal(s), land);
    assert.ok(land.geometry.attributes.position.count > 0);
    dockSector(s);
    buildSectorRoads(s);
    assert.ok(buildBridge(scene, s).children.length > 6);
    addIslandChargers(scene, s);
    const rec = { id: 'rb-1', modelId: 'courier', home: 'warehouse' };
    requestCharge(rec, { x: s.offset[0], z: s.offset[1] });
    assert.equal(target(rec.job), 's:' + s.id + ':in');
    assert.equal(createTransit().stops.length, 4);
    const a = graphNode('br2'), b = sectorPointAt(s, 0, s.ring);
    for (let j = 0; j <= 100; j++) {
      assert.equal(driveSurface(a.x + (b.x - a.x) * j / 100, a.z + (b.z - a.z) * j / 100), 'road');
    }
    for (const def of s.buildings) {
      assert.ok(graphConnected('g0', 'b:' + def.id));
      assert.equal(nextHop('br2', 'b:' + def.id), 's:' + s.id + ':in');
    }
  }
  assert.ok(bounds().maxZ > 360);
  assert.equal(world.expansionIndex, 0);
});

test('roster reload mounts island buildings before validating crew homes', t => {
  let data;
  globalThis.localStorage = { setItem: (_, json) => data = json, getItem: () => data };
  t.after(() => delete globalThis.localStorage);
  setSeed(42);
  startSurvey(2);
  tickEconomy(24);
  finishSurvey();
  function mount(s) {
    const defs = s.buildings.map(b => sectorBuildingDef(s, b));
    world.buildings.push(...defs);
    return defs;
  }
  const initial = world.buildings.length;
  settleIsland(2, s => seedCrews(mount(s)));
  const ids = world.robots.map(r => r.id);
  assert.ok(ids.length);
  persistRoster();
  world.buildings.length = initial;
  world.robots.length = 0;
  restoreFrontier();
  assert.ok(restoreRoster(null, null, null, mount));
  assert.equal(frontier.seed, 42);
  assert.deepEqual(frontier.settled, [2]);
  assert.deepEqual(world.robots.map(r => r.id), ids);
  assert.equal(economy.spent, 265);
});
