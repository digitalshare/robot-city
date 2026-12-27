import * as THREE from 'three';
import { sites } from './room-sites.js';

// Build each stage once so economic snapshots only switch visibility.
export function construction(scene) {
  const lots = sites.map(site => {
    const lot = new THREE.Group();
    const clinic = site.id === 'clinic';
    lot.position.set(site.pos[0], 0.1, site.pos[1]);
    lot.rotation.y = clinic ? -Math.PI / 2 : Math.PI / 2;
    scene.add(lot);
    const stages = [new THREE.Group(), new THREE.Group(), new THREE.Group()];
    lot.add(...stages);
    const [empty, frame, open] = stages;
    const accent = clinic ? 0xef5360 : 0xffac3d;
    const steel = 0x344963;
    function box(parent, color, x, y, z, w, h, d) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color }));
      mesh.position.set(x, y, z);
      parent.add(mesh);
    }
    box(lot, 0x98aabd, 0, 0.05, 0, 6.6, 0.15, 6.6);
    for (const x of [-2.8, 2.8]) {
      for (const z of [-2.8, 2.8]) {
        box(empty, 0xffbc37, x, 0.55, z, 0.24, 1, 0.24);
        box(empty, steel, x, 0.7, z, 0.25, 0.23, 0.25);
        box(frame, steel, x, 1.95, z, 0.24, 3.8, 0.24);
      }
      box(frame, accent, x, 3.8, 0, 0.28, 0.3, 5.8);
      box(frame, accent, 0, 3.8, x, 5.8, 0.3, 0.28);
      box(empty, 0xffbc37, x, 0.8, 0, 0.1, 0.18, 5.6);
    }
    for (const x of [-1.5, 0, 1.5]) {
      box(frame, 0xc88445, x, 0.8, 1, 1.4, 1.4, 1.4);
      box(frame, 0xffdb98, x, 0.8, 1, 0.16, 1.43, 1.43);
    }
    box(open, clinic ? 0xfffaf4 : 0x5285a1, 0, 2, 0, 5.9, 3.8, 5.9);
    box(open, steel, 0, 4, 0, 6.4, 0.3, 6.4);
    box(open, accent, 0, 3.65, 0, 6, 0.4, 6);
    box(open, steel, 0, 1.4, 3, 2, 2.6, 0.1);
    for (const x of [-2, 2]) {
      box(open, 0x87dafa, x, 2, 3, 1.3, 1.5, 0.1);
      box(open, 0x87dafa, Math.sign(x) * 3, 2, 0, 0.1, 1.5, 4);
    }
    if (clinic) {
      box(open, accent, 0, 4.2, 0, 3, 0.1, 1);
      box(open, accent, 0, 4.2, 0, 1, 0.1, 3);
    } else {
      for (let i = 0; i < 4; i++) box(open, 0xadc6d3, 0, 0.5 + i * 0.6, 3.1, 1.9, 0.5, 0.1);
    }
    return { site, stages };
  });
  return jobs => {
    for (const { site, stages } of lots) {
      const job = jobs?.[site.id];
      const stage = job?.engineer ? 2 : job ? 1 : 0;
      stages.forEach((group, i) => { group.visible = i === stage; });
    }
  };
}
