import * as THREE from 'three';
import { routes, voyage } from './room-freight.js';

function box(parent, color, x, y, z, w, h, d) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color }));
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function vessel(ship) {
  const hull = new THREE.Group();
  const navy = 0x163453, white = 0xf3faf2, orange = 0xff9e38;
  box(hull, navy, 0, 0.4, 0, 12, 1.7, 4.6);
  box(hull, 0xd64b39, 0, 0.24, 0, 12.1, 0.4, 4.7);
  box(hull, 0x829ca4, 0, 1.32, 0, 12.2, 0.16, 4.7);
  const bow = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 1.7, 1.8, 16),
    new THREE.MeshStandardMaterial({ color: navy }));
  bow.position.set(5.9, 0.5, 0);
  hull.add(bow);
  box(hull, white, -4.3, 2.5, 0, 2.6, 2.4, 3.6);
  box(hull, navy, -4.3, 3.2, 0, 2.7, 0.6, 3.7);
  box(hull, white, -4.3, 3.8, 0, 3.2, 0.3, 4.1);
  box(hull, navy, -4.5, 4.8, 0, 0.16, 2, 0.16);
  box(hull, orange, -4.5, 5.9, 0, 0.4, 0.4, 0.4);
  const paint = { supplies: orange, parts: 0x297cbd, medicine: 0xdb4956 };
  for (let i = 0; i < (ship.quantity === 10 ? 8 : ship.quantity === 5 ? 4 : 1); i++) {
    const x = -0.7 + (i % 2) * 4.2, z = i % 4 < 2 ? -1 : 1, y = 2.25 + Math.floor(i / 4) * 1.8;
    box(hull, paint[ship.key], x, y, z, 4, 1.7, 1.85);
    for (const dx of [-1.8, 1.8]) box(hull, white, x + dx, y, z, 0.1, 1.74, 1.88);
  }
  const wake = new THREE.Group();
  for (const sign of [-1, 1]) {
    box(wake, 0xbde9ed, -6, 0.16, sign * 3.5, 13, 0.06, 0.33).rotation.y = sign * 0.18;
  }
  hull.add(wake);
  return { hull, wake };
}

export function harbor(scene, dispose) {
  const ships = new Map();
  let offset = 0;
  for (const side of [-1, 1]) {
    box(scene, 0x566b7e, side * 98, -0.9, 0, 14, 1.2, 80);
    for (let i = 0; i < 6; i++) {
      const z = (i - 2.5) * 13;
      box(scene, 0xd3a677, side * 111, -0.9, z + 5, 20, 1.1, 2);
      for (const x of [105, 119]) box(scene, 0xffba48, side * x, -0.05, z + 5, 0.7, 0.8, 0.7);
    }
  }
  function sync(manifest, serverTime) {
    offset = serverTime - performance.now();
    for (const [id, actor] of ships) {
      if (manifest.some(s => s.id === id)) continue;
      scene.remove(actor.hull);
      dispose(actor.hull);
      ships.delete(id);
    }
    for (const ship of manifest) {
      if (ships.has(ship.id)) continue;
      const { side } = routes.find(r => r.key === ship.route);
      const actor = vessel(ship);
      actor.hull.rotation.y = (ship.incoming ? -side : side) < 0 ? Math.PI : 0;
      scene.add(actor.hull);
      ships.set(ship.id, { ...actor, side, ship });
    }
  }
  function render(now, tracking, camera) {
    for (const { hull, wake, side, ship } of ships.values()) {
      const { progress } = voyage(ship, now + offset);
      const x = side * (114 + 112 * (ship.incoming ? 1 - progress : progress));
      hull.position.set(x, -2 + Math.sin(now / 620) * 0.07, (ship.berth - 2.5) * 13);
      hull.rotation.x = Math.sin(now / 900) * 0.025;
      wake.visible = progress > 0 && progress < 1;
      if (tracking === ship.id) {
        camera.position.set(x + side * 14, 10, hull.position.z + 21);
        camera.lookAt(x, 0, hull.position.z);
      }
    }
  }
  return { sync, render };
}
