import { world } from './world.js';
import { onLand } from './sites.js';

// The south pier and the paved links between sectors extend past the shoreline.
export function driveSurface(x, z) {
  if (Math.abs(x) < 4 && z >= 58 && z <= 139.5) return 'road';
  for (const s of world.obstacles.segments) {
    const dx = s.bx - s.ax,
      dz = s.bz - s.az;
    const t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / (dx * dx + dz * dz || 1)));
    if (Math.hypot(x - s.ax - t * dx, z - s.az - t * dz) <= s.halfW - 3) return 'road';
  }
  for (const ring of world.obstacles.rings) {
    if (Math.abs(Math.hypot(x - ring.x, z - ring.z) - ring.r) <= 3) return 'road';
  }
  return onLand(x, z) ? 'grass' : 'water';
}

// Project the lane target around a circular obstacle, favoring the current side of the lane.
export function skirt(w, obstacles) {
  const dx = Math.sin(w.rot),
    dz = Math.cos(w.rot);
  for (const o of obstacles) {
    const rx = w.x - o.x,
      rz = w.z - o.z;
    const clearance = w.radius + o.radius + 0.12;
    if (Math.abs(rx) > clearance + 1 || Math.abs(rz) > clearance + 1) continue;
    const along = Math.abs(rx * dx + rz * dz);
    const cross = rz * dx - rx * dz;
    if (along >= clearance + 1 || Math.abs(cross) >= clearance) continue;
    const shift =
      (Math.sign(cross) || 1) * (clearance - Math.abs(cross)) * Math.min(1, clearance + 1 - along);
    w.x -= dz * shift;
    w.z += dx * shift;
  }
}

// Index static obstacles once. Duplicate references across the padded cell boundary
// so each lane proposal needs just one lookup, even after sector expansion.
export function fixtureIndex(fixtures) {
  const buckets = new Map();
  const cell = (n) => Math.floor(n / 8);
  for (const list of fixtures.values())
    for (const obstacle of list) {
      const pad = obstacle.radius + 4;
      for (let x = cell(obstacle.x - pad); x <= cell(obstacle.x + pad); x++) {
        for (let z = cell(obstacle.z - pad); z <= cell(obstacle.z + pad); z++) {
          const key = x + ',' + z;
          if (!buckets.has(key)) buckets.set(key, []);
          buckets.get(key).push(obstacle);
        }
      }
    }
  const empty = [];
  return (x, z) => buckets.get(cell(x) + ',' + cell(z)) ?? empty;
}
