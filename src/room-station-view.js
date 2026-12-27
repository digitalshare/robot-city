import * as THREE from 'three';
import { stations } from './room-safety.js';

function precinct(scene, station) {
  const lot = new THREE.Group(), building = new THREE.Group();
  scene.add(lot);
  lot.position.set(station.pos[0], 0.12, station.pos[1]);
  lot.add(building);
  const navy = 0x143459, blue = 0x328ff0, white = 0xe4f4ff, gold = 0xffca42;
  function box(color, x, y, z, w, h, d, parent = building) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color }));
    parent.add(mesh);
    mesh.position.set(x, y, z);
    return mesh;
  }
  box(0xa3b6c9, 0, 0, 0, 10, 0.22, 9, lot);
  for (const x of [-4, 4]) box(blue, x, 0.14, 0, 0.3, 0.1, 9, lot);
  box(white, 0, 2.2, -0.6, 8, 4.2, 6);
  box(navy, 0, 4.35, -0.6, 8.5, 0.4, 6.5);
  for (const y of [1.4, 3.4]) box(0x23557b, 0, y, -0.6, 8.08, 1.15, 6.1);
  box(navy, 0, 3, 2.5, 2.9, 5.8, 0.8);
  box(blue, 0, 2.7, 3, 3.5, 0.28, 1.6);
  for (const side of [-1, 1]) {
    box(0x91dcff, side * 0.52, 1.3, 2.96, 0.93, 2.25, 0.14);
    box(blue, side * 2.8, 2.4, 2.5, 2.75, 0.35, 0.24);
    box(white, side * 3.5, 0.58, 3.6, 0.32, 1, 0.32);
  }
  box(gold, 0, 4.3, 3, 1.36, 1.36, 0.22).rotation.z = Math.PI / 4;
  box(navy, 0, 4.3, 3.14, 0.78, 0.78, 0.12).rotation.z = Math.PI / 4;
  box(navy, -3, 5.8, -2, 0.12, 3, 0.12);
  const lamp = box(blue, -3, 7.4, -2, 0.45, 0.45, 0.45);
  return state => {
    const beat = state?.units[station.id];
    building.visible = beat !== undefined;
    lamp.material.emissive.setHex(!beat ? 0 : state.cases[beat]?.investigating ? gold : blue);
  };
}

export function buildStations(scene) {
  const updates = stations.map(station => precinct(scene, station));
  return state => updates.forEach(update => update(state));
}
