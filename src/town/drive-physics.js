import { roadConditions, weatherState } from './weather.js';
import RAPIER from '@dimforge/rapier3d-compat';
import { ROUND_IN } from './data.js';
import { driveSurface } from './traffic.js';
import { world } from './world.js';

const ready = RAPIER.init();
const STEP = 1 / 60;
const ROAD = 0.065;
const HEIGHT = 0.59;

export async function createDrivePhysics(buildings, reach) {
  await ready;
  const physics = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  physics.timestep = STEP;
  const { ColliderDesc, RigidBodyDesc } = RAPIER;
  // Allow the pier and newly docked sectors to share the same level surface.
  const extent = Math.max(reach + 5, 1000);
  physics.createCollider(ColliderDesc.cuboid(extent, 1, extent).setTranslation(0, ROAD - 1, 0));
  const walls = [];
  function sync() {
    for (const wall of walls) physics.removeCollider(wall, true);
    walls.length = 0;
    function block(x, z, radius) {
      walls.push(physics.createCollider(ColliderDesc.cylinder(3, radius).setTranslation(x, 3, z)));
    }
    block(0, 0, ROUND_IN);
    for (const fixtures of world.fixtures.values()) {
      for (const { x, z, radius } of fixtures) block(x, z, radius);
    }
    for (const b of buildings) block(...b.pos, b.footprint);
  }
  sync();
  const body = physics.createRigidBody(
    RigidBodyDesc.dynamic()
      .setTranslation(1, ROAD + HEIGHT, 42)
      .lockRotations()
      .setCcdEnabled(true),
  );
  physics.createCollider(ColliderDesc.cylinder(HEIGHT, 0.32).setMass(18).setFriction(0), body);
  const cargo = physics.createRigidBody(RigidBodyDesc.dynamic().setTranslation(1, ROAD + 0.35, 35));
  physics.createCollider(ColliderDesc.cuboid(0.35, 0.35, 0.35).setMass(4).setFriction(0.55), cargo);

  const traffic = new Map();
  function syncTraffic(walkers) {
    const seen = new Set();
    for (const w of walkers) {
      seen.add(w.id);
      let collider = traffic.get(w.id);
      if (!collider) {
        collider = physics.createCollider(ColliderDesc.cylinder(0.6, w.radius));
        traffic.set(w.id, collider);
      }
      collider.setTranslation({ x: w.x, y: ROAD + 0.6, z: w.z });
      if (Math.abs(collider.radius() - w.radius) > 0.0001) collider.setRadius(w.radius);
    }
    for (const [id, collider] of traffic) {
      if (seen.has(id)) continue;
      physics.removeCollider(collider, true);
      traffic.delete(id);
    }
  }

  let yaw = Math.PI;
  let accumulator = 0;
  function advance(dt, throttle, steering, boost, weather = weatherState) {
    const { grip, speed } = roadConditions(weather);
    accumulator += Math.min(dt, 0.1);
    let distance = 0;
    const initialYaw = yaw;
    while (accumulator >= STEP) {
      accumulator -= STEP;
      yaw += steering * 2.2 * STEP;
      const dx = Math.sin(yaw),
        dz = Math.cos(yaw);
      const v = body.linvel();
      const before = body.translation();
      const grass = driveSurface(before.x, before.z) === 'grass';
      const target = throttle * (boost ? 9 : 5) * (grass ? 0.72 : 1) * speed;
      // Bound motor force so reversing and braking preserve momentum.
      const ax = dx * target - v.x,
        az = dz * target - v.z;
      const gain = 18 * Math.min(1, (STEP * 12 * grip) / (Math.hypot(ax, az) || 1));
      body.applyImpulse({ x: ax * gain, y: 0, z: az * gain }, true);
      physics.step();
      const p = body.translation();
      if (driveSurface(p.x, p.z) === 'water') {
        body.setTranslation(before, true);
        body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      } else {
        distance += dx * (p.x - before.x) + dz * (p.z - before.z);
      }
    }
    const { x, y, z } = body.translation();
    const v = body.linvel();
    return { x, y: y - HEIGHT, z, yaw, turn: yaw - initialYaw, distance, speed: Math.hypot(v.x, v.z) };
  }
  return { advance, cargo, sync, syncTraffic, dispose: () => physics.free() };
}
