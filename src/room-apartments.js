import * as THREE from 'three';
import { apartments } from './room-citizens.js';

export function buildApartments(scene) {
  const lots = apartments.map((lot, i) => {
    const group = new THREE.Group();
    group.position.set(lot.pos[0], 0.1, lot.pos[1]);
    group.rotation.y = i ? -Math.PI / 2 : Math.PI / 2;
    scene.add(group);
    const frame = new THREE.Group(), finished = new THREE.Group();
    group.add(frame, finished);
    const accent = i ? 0xe67763 : 0x268d86;
    const steel = 0x304a63;
    function box(parent, color, x, y, z, w, h, d) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color }));
      mesh.position.set(x, y, z);
      parent.add(mesh);
    }
    box(group, 0xaac1cc, 0, 0.1, 0, 6.5, 0.2, 6.5);
    for (const x of [-2.8, 2.8]) for (const z of [-2.8, 2.8]) {
      box(group, 0xffb53e, x, 0.5, z, 0.25, 0.75, 0.25);
      box(frame, steel, x, 3.7, z, 0.22, 7.4, 0.22);
    }
    box(finished, 0xffefca, 0, 3.8, 0, 5.8, 7.4, 5.8);
    box(finished, steel, 0, 1.25, 3, 1.2, 2.3, 0.2);
    box(finished, accent, 0, 7.6, 0, 6.3, 0.4, 6.3);
    box(finished, steel, 1.5, 8.2, -1.2, 1.4, 1, 1.7);
    for (let y = 1.5; y < 7; y += 2.4) {
      box(frame, 0xf3b144, 0, y, 0, 6, 0.2, 6);
      box(finished, accent, 0, y - 1, 0, 6, 0.2, 6);
      for (const x of [-1.8, 1.8]) {
        box(finished, 0x427799, x, y, 0, 1.35, 1.2, 5.9);
        box(finished, 0x427799, 0, y, x, 5.9, 1.2, 1.35);
      }
    }
    return { lot, frame, finished };
  });
  return housing => {
    for (const { lot, frame, finished } of lots) {
      const block = housing?.[lot.id];
      frame.visible = !!block && !block.open;
      finished.visible = !!block?.open;
    }
  };
}
