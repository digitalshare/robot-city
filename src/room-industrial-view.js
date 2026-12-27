import { facilities } from './room-utilities.js';
import * as THREE from 'three';
import { plants } from './room-industry.js';

const steel = 0x304861, silver = 0xc5d5dd, glass = 0x306486, ivory = 0xf4f5eb;
function part(parent, geometry, color, x, y, z) {
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color }));
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}
function box(parent, color, x, y, z, w, h, d) {
  return part(parent, new THREE.BoxGeometry(w, h, d), color, x, y, z);
}
function cylinder(parent, color, x, y, z, r, h) {
  return part(parent, new THREE.CylinderGeometry(r, r, h, 16), color, x, y, z);
}

function site(scene, plant) {
  const root = new THREE.Group(), shell = new THREE.Group(), extra = new THREE.Group();
  root.position.set(plant.pos[0], 0.1, plant.pos[1]);
  scene.add(root);
  root.add(shell);
  shell.add(extra);
  const tint = plant.color;
  box(root, 0xa9bbc5, 0, 0.05, 0, 7.7, 0.18, 7.7);
  for (const x of [-3.55, 3.55]) {
    for (const z of [-3.55, 3.55]) {
      box(root, steel, x, 0.52, z, 0.25, 0.9, 0.25);
      box(root, tint, x, 0.8, z, 0.28, 0.26, 0.28);
    }
  }
  if (plant.id === 'pump') {
    for (const x of [-1.4, 1.4]) {
      for (const z of [-1.4, 1.4]) cylinder(shell, steel, x, 2.35, z, 0.22, 4.5);
      box(shell, silver, x, 2.35, 0, 0.18, 0.17, 4.9).rotation.x = 0.95;
    }
    cylinder(shell, tint, 0, 5.8, 0, 2.5, 3.2);
    for (const y of [4.3, 5.2, 7.3]) cylinder(shell, ivory, 0, y, 0, 2.56, 0.22);
    part(shell, new THREE.ConeGeometry(2.7, 1.1, 24), steel, 0, 7.95, 0);
    cylinder(shell, tint, 0, 2.2, 0, 0.45, 4.2);
  } else if (plant.id === 'treatment') {
    for (const x of [-1.8, 1.8]) {
      cylinder(shell, silver, x, 1.1, 1.25, 1.75, 2);
      cylinder(shell, x < 0 ? 0x447276 : tint, x, 2.11, 1.25, 1.52, 0.04);
      cylinder(shell, steel, x, 2.25, 1.25, 0.21, 0.4);
      box(shell, ivory, x, 2.32, 1.25, 3.4, 0.15, 0.22).rotation.y = x * 0.4;
    }
    box(shell, ivory, 0, 1.9, -2, 6.7, 3.6, 2.5);
    box(shell, glass, 0, 2.8, -2, 6.8, 0.9, 2.6);
    box(shell, tint, 0, 3.8, -2, 7, 0.25, 2.8);
  } else if (plant.id === 'recycler') {
    box(shell, steel, 0, 2.25, -1.3, 6.7, 4.3, 4);
    box(shell, tint, 0, 4.5, -1.3, 7, 0.35, 4.3);
    for (const x of [-2.2, 0, 2.2]) {
      box(shell, glass, x, 2.1, 0.75, 1.85, 3, 0.15);
      box(shell, silver, x, 0.8, 2.4, 1.9, 1.3, 1.9);
      box(shell, x < 0 ? 0xffbd66 : x ? 0x72ccff : tint, x, 1.5, 2.4, 2, 0.26, 2);
    }
    for (let i = 0; i < 3; i++) {
      const angle = i * 2 * Math.PI / 3;
      const arrow = new THREE.ArrowHelper(new THREE.Vector3(Math.cos(angle), Math.sin(angle), 0),
        new THREE.Vector3(-Math.cos(angle)-Math.sin(angle)*0.6, 5.8-Math.sin(angle)+Math.cos(angle)*0.6, 0), 2, tint, 1.2, 0.86);
      shell.add(arrow);
    }
  } else if (plant.id === 'mine') {
    for (const x of [-1.6, 1.6]) {
      box(shell, steel, x, 3.1, 0, 0.45, 6, 0.6);
      for (let y = 1; y <= 5; y += 2) box(shell, tint, 0, y, 0, 3.6, 0.26, 0.4);
      cylinder(shell, steel, x, 1, 2.3, 1.1, 1.6);
      part(shell, new THREE.IcosahedronGeometry(1.05), x < 0 ? 0xb27553 : 0xbcf6ff, x, 1.55, 2.3);
    }
    cylinder(shell, tint, 0, 6, 0, 1.37, 0.75).rotation.x = Math.PI / 2;
    cylinder(shell, steel, 0, 6, 0, 0.85, 0.8).rotation.x = Math.PI / 2;
  } else {
    const clinic = plant.id === 'medical';
    box(shell, clinic ? ivory : 0x627b91, 0, 2, 0, 6.8, 3.8, 6.4);
    box(shell, steel, 0, 4, 0, 7.1, 0.3, 6.7);
    box(shell, tint, 0, 3.55, 0, 6.95, 0.4, 6.5);
    box(shell, steel, 0, 1.55, 3.25, 2.4, 2.8, 0.15);
    for (let i = 0; i < 5; i++) box(shell, silver, 0, 0.48 + i * 0.5, 3.35, 2.15, 0.41, 0.08);
    for (const x of [-2.3, 2.3]) {
      box(shell, glass, x, 2.35, 0, 1.45, 1.15, 6.5);
      box(shell, glass, 0, 2.35, x, 6.9, 1.15, 1.2);
    }
    if (plant.id === 'foundry') {
      for (const x of [-1.7, 1.7]) {
        cylinder(shell, steel, x, 6.2, -1.4, 0.8, 4.2);
        for (const y of [6.9, 7.9]) cylinder(shell, tint, x, y, -1.4, 0.84, 0.52);
      }
    } else if (clinic) {
      box(shell, tint, 0, 5.3, -1.1, 3.6, 2.6, 0.5);
      box(shell, ivory, 0, 5.3, -0.8, 2.1, 0.6, 0.12);
      box(shell, ivory, 0, 5.3, -0.8, 0.6, 2.1, 0.12);
    } else {
      for (const x of [-2, 0, 2]) {
        box(shell, tint, x, 4.55, -0.8, 1.9, 0.35, 4).rotation.z = 0.37;
        box(shell, glass, x - 0.8, 4.38, -0.8, 0.2, 0.6, 4);
      }
    }
  }
  if (facilities.includes(plant)) {
    return (_, network) => { shell.visible = !!network?.installed[plant.id]; };
  }
  for (const x of [-2.9, 2.9]) {
    cylinder(extra, silver, x, 2.9, -2.8, 0.72, 5.6);
    cylinder(extra, tint, x, 5.4, -2.8, 0.75, 0.46);
  }
  return state => {
    const line = state?.plants[plant.id];
    shell.visible = !!line;
    extra.visible = line?.level === 2;
  };
}

export function industrialDistrict(scene) {
  const updates = [...plants, ...facilities].map(p => site(scene, p));
  return (state, network) => updates.forEach(update => update(state, network));
}
