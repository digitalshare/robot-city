import test from 'node:test';
import assert from 'node:assert/strict';
import { createDrivePhysics } from '../src/town/drive-physics.js';
import { BUILDINGS } from '../src/town/data.js';

import { world } from '../src/town/world.js';
import { driveSurface, skirt } from '../src/town/traffic.js';

// Representative paved test course without the browser renderer.
world.obstacles.segments.push(
  { ax: 0, az: 13, bx: 0, bz: 60, halfW: 6 },
  { ax: -20, az: 42, bx: 20, bz: 42, halfW: 6 },
);

async function setup(t) {
  const physics = await createDrivePhysics([...BUILDINGS], 110);
  t.after(physics.dispose);
  function run(frames, throttle, steering = 0, boost = false) {
    let state;
    for (let i = 0; i < frames; i++) state = physics.advance(1 / 60, throttle, steering, boost);
    return state;
  }
  return { run, cargo: physics.cargo };
}

test('drive accelerates, pushes cargo, coasts to a stop and reverses', async (t) => {
  const { run, cargo } = await setup(t);
  const moving = run(120, 1);
  assert.ok(moving.speed > 4 && moving.speed < 5.1);
  assert.ok(cargo.translation().z < 33);
  const stopped = run(60, 0);
  assert.ok(stopped.speed < 0.01 && stopped.z < moving.z);
  assert.ok(run(60, -1).z > stopped.z);
});

test('turning left points west and boost increases speed', async (t) => {
  const { run } = await setup(t);
  run(43, 0, 1);
  const state = run(60, 1, 0, true);
  assert.ok(state.x < -3 && state.speed > 8);
  assert.ok(Math.abs(state.z - 42) < 0.1);
});

test('Citizen and cargo stop at the central island', async (t) => {
  const { run, cargo } = await setup(t);
  const state = run(360, 1, 0, true);
  assert.ok(Math.hypot(state.x, state.z) >= 13.3);
  assert.ok(state.z < 16);
  assert.ok(Math.hypot(cargo.translation().x, cargo.translation().z) >= 13);
});

test('a new building blocks reverse travel until removed', async (t) => {
  const buildings = [];
  const physics = await createDrivePhysics(buildings, 110);
  t.after(physics.dispose);
  buildings.push({ pos: [1, 47], footprint: 2 });
  physics.sync();
  let state;
  for (let i = 0; i < 120; i++) state = physics.advance(1 / 60, -1, 0, false);
  assert.ok(state.z > 44.5 && state.z < 44.8);
  buildings.pop();
  physics.sync();
  for (let i = 0; i < 60; i++) state = physics.advance(1 / 60, -1, 0, false);
  assert.ok(state.z > 48);
});

test('pier, open water and a grass verge have different surface responses', () => {
  assert.equal(driveSurface(0, 130), 'road');
  assert.equal(driveSurface(10, 130), 'water');
  assert.equal(driveSurface(12, 30), 'grass');
});

test('traffic skirts fixtures and blocks the driver until the lane clears', async (t) => {
  const walker = { id: 'courier', x: 1, z: 39, rot: Math.PI, radius: 0.3 };
  const physics = await createDrivePhysics([], 110);
  t.after(physics.dispose);
  physics.syncTraffic([walker]);
  let state;
  for (let i = 0; i < 90; i++) state = physics.advance(1 / 60, 1, 0, false);
  assert.ok(state.z > 39.5 && state.z < 39.8);
  skirt(walker, [{ x: 1, z: 39, radius: 1 }]);
  assert.ok(Math.abs(walker.x - 1) > 1.3);
  physics.syncTraffic([walker]);
  for (let i = 0; i < 40; i++) state = physics.advance(1 / 60, 1, 0, false);
  assert.ok(state.z < 39);
});

test('wet pavement increases Drive stopping distance at equal speed', async (t) => {
  async function distance(wet) {
    const physics = await createDrivePhysics([], 110);
    t.after(physics.dispose);
    const rolling = physics.advance(0.1, 1, 0, false);
    physics.advance(0.1, 0, 0, false, { wet, fog: 0 });
    const end = physics.advance(0.1, 0, 0, false, { wet, fog: 0 });
    assert.ok(end.speed < 0.01);
    return rolling.z - end.z;
  }
  assert.ok((await distance(1)) > (await distance(0)) * 1.4);
});
