import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { daylight } from '../src/town/atmosphere.js';
import { fixtureIndex } from '../src/town/traffic.js';
import { ROBOT_TYPES, seedCrews } from '../src/town/robots.js';
import { buildFleetMesh } from '../src/town/fleet.js';
import { initCrowd, crowdStats, updateCrowd } from '../src/town/crowd.js';
import { world } from '../src/town/world.js';
import { rng } from '../src/town/data.js';

test('daylight, twilight and lamps follow a repeating solar cycle', () => {
  assert.equal(daylight(720).day, 1);
  assert.equal(daylight(720).lamps, 0);
  assert.equal(daylight(360).dusk, 1);
  assert.equal(daylight(0).lamps, 1);
  assert.equal(daylight(1440).day, 0);
});

test('fixtures remain discoverable across cell boundaries', () => {
  const trunk = { x: 7.95, z: -0.02, radius: 0.35 };
  const lookup = fixtureIndex(new Map([['trees', [trunk]]]));
  assert.equal(lookup(8.01, 0.2)[0], trunk);
  assert.equal(lookup(40, 40).length, 0);
});

test('all six fleet models have extra close-up fittings, shadows and shared geometry', () => {
  for (const type of ROBOT_TYPES) {
    const near = new THREE.Group(),
      far = new THREE.Group();
    buildFleetMesh(near, type.id, type.color, true);
    buildFleetMesh(far, type.id, type.color, false);
    assert.ok(near.children.length > far.children.length, type.id);
    assert.ok(near.children.every((mesh) => mesh.castShadow && mesh.geometry.userData.shared));
    assert.ok(
      near.children.some((mesh) => mesh.material.emissiveIntensity > 0 && mesh.material.emissive.getHex()),
    );
    assert.ok(far.children.every((mesh) => !mesh.castShadow));
  }
});

test('street traffic moves without overlaps and switches to close-up models', (t) => {
  const random = rng(17);
  t.mock.method(Math, 'random', random);
  for (const b of world.buildings) world.byId[b.id] = new THREE.Group();
  seedCrews(world.buildings);
  const scene = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera();
  const pool = initCrowd(scene);
  camera.position.set(0, 100, 120);
  updateCrowd(0.05, 0, camera);
  const before = crowdStats();
  assert.equal(before.visible, 24);
  assert.ok(pool.children.every((g) => !g.userData.key.endsWith('|near')));
  camera.position.copy(pool.children[0].position);
  for (let i = 0; i < 180; i++) updateCrowd(0.05, i * 50, camera);
  const after = crowdStats();
  assert.ok(pool.children.some((g) => g.userData.key.endsWith('|near')));
  assert.notDeepEqual(after.sample, before.sample);
  assert.ok(after.minClearance >= 0, String(after.minClearance));
});
