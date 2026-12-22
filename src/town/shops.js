import * as THREE from 'three';
import { add, box, cyl, M, glass, reg, glow } from './buildings.js';
import { signTexture } from './textures.js';
import { plans } from './business.js';

export function buildShop(group, def) {
  const key = def.id.slice('enterprise-'.length);
  const enamel = M(plans[key].color, { roughness: 0.32, metalness: 0.15 });
  const trim = M(0x19344a);
  const plaster = M(0xe5edf1);
  const light = glow(0xffedba);
  const pane = glass();
  const block = (w, h, d, m, x, y, z) => add(group, box(w, h, d), m, x, y, z);
  block(6.8, 0.24, 5.7, trim, 0, 0.12, 0);
  block(6, 3.6, 4.6, plaster, 0, 2, -0.25);
  block(6.4, 0.35, 5, enamel, 0, 3.84, -0.25);
  for (const x of [-2, -1, 0, 1, 2]) {
    block(0.95, 2, 0.08, trim, x, 1.65, 2.1);
    block(0.82, 1.8, 0.08, pane, x, 1.65, 2.16);
  }
  block(1, 2.4, 0.09, trim, 0, 1.44, 2.2);
  block(0.8, 1.9, 0.09, enamel, 0, 1.38, 2.26);
  block(6.2, 0.15, 0.9, enamel, 0, 2.83, 2.35);
  for (const x of [-3.02, 3.02]) for (const z of [-1.6, 0, 1.4]) block(0.1, 1.4, 1, trim, x, 1.95, z);
  const sign = reg(new THREE.MeshStandardMaterial({ map: signTexture(def.name), emissive: 0x092138 }));
  add(group, new THREE.PlaneGeometry(3.4, 0.82), sign, 0, 3.34, 2.1);
  if (key === 'parts') {
    for (const x of [-2, -0.8]) {
      add(group, cyl(0.36, 0.48, 1.9), trim, x, 4.95, -1);
      add(group, cyl(0.38, 0.38, 0.22), enamel, x, 5.7, -1);
    }
    for (const x of [0.6, 1.6, 2.6]) block(0.8, 0.7, 3, trim, x, 4.3, 0);
  } else if (key === 'medicine') {
    block(3, 1.9, 2, trim, 0, 4.94, 0);
    block(0.44, 1.48, 0.14, light, 0, 4.95, 1.05);
    block(1.48, 0.44, 0.14, light, 0, 4.95, 1.06);
  } else {
    for (let i = 0; i < 11; i++) block(0.54, 0.2, 0.94, i % 2 ? plaster : enamel, (i - 5) * 0.54, 2.8, 2.45);
    for (const x of [-1.8, 1.8]) block(1.8, 0.55, 0.55, enamel, x, 0.51, 2.5);
  }
}

export function buildApartments(group, def) {
  const frame = M(0x20354a),
    wall = M(0xe9e3d4),
    accent = M([0x29877b, 0xc26742, 0x7867ad, 0x3b83b4][Number(def.id.slice(-1))]);
  const window = glass(),
    warm = glow(0xffce85);
  const slab = (w, h, d, m, x, y, z) => add(group, box(w, h, d), m, x, y, z);
  slab(6, 9, 4.6, wall, 0, 4.5, 0);
  for (let i = 0; i < 4; i++) {
    const y = i * 2.2;
    slab(6.5, 0.18, 5.7, frame, 0, y + 0.12, 0.24);
    for (const side of [-1, 1]) {
      slab(2, 0.98, 0.12, i === 1 && side === 1 ? warm : window, side * 1.72, y + 1.28, 2.33);
      slab(2.2, 0.12, 0.09, accent, side * 1.72, y + 0.72, 3.03);
      for (const dx of [-1, 0, 1]) slab(0.06, 0.64, 0.06, frame, side * 1.72 + dx, y + 0.42, 3.03);
      slab(0.1, 1, 2.9, window, 3 * side, y + 1.25, 0);
      slab(2, 1, 0.1, window, side * 1.6, y + 1.25, -2.3);
    }
  }
  slab(1.2, 9, 0.5, accent, 0, 4.5, 2.4);
  slab(0.9, 1.85, 0.1, window, 0, 1.1, 2.67);
  slab(6.6, 0.32, 5.8, accent, 0, 9, 0.24);
  for (const x of [-1.5, 1.5]) slab(2.6, 0.16, 3, frame, x, 9.44, 0).rotation.x = 0.15;
}
