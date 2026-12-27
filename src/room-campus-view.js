import * as THREE from 'three';
import { campuses } from './room-education.js';

function building(scene, campus) {
  const base = new THREE.Group(), shell = new THREE.Group();
  scene.add(base);
  base.position.set(campus.pos[0], 0.12, campus.pos[1]);
  base.add(shell);
  const school = campus.id === 'school';
  const ivory = 0xfff3d9, slate = 0x294360, glass = 0x346585, tint = school ? 0x63ceef : 0xffac59;
  function block(color, x, y, z, w, h, d, parent = shell) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color }));
    parent.add(mesh);
    mesh.position.set(x, y, z);
    return mesh;
  }
  block(0xb5c8cd, 0, 0, 0, 8.6, 0.24, 8.6, base);
  block(tint, 0, 0.14, 3.95, 8.6, 0.1, 0.56, base);
  block(ivory, 0, 2.6, 0, 7.6, 5, 6);
  for (const y of [1.5, 3.85]) {
    for (const side of [-1, 1]) {
      block(glass, side * 2.45, y, 0, 2.1, 1.5, 6.08);
      block(glass, 0, y, side * 1.5, 7.7, 1.5, 1.8);
      block(tint, side * 2.45, y - 0.8, 3.1, 2.4, 0.18, 0.38);
    }
  }
  block(slate, 0, 1.45, 3, 2.1, 2.7, 0.2);
  block(tint, 0, 2.85, 3.3, 2.6, 0.22, 1.1);
  block(slate, 0, 5.2, 0, 8, 0.32, 6.5);
  if (school) {
    for (const side of [-1, 1]) block(tint, side * 2, 6.07, 0, 4.5, 0.25, 6.8).rotation.z = -side * 0.37;
    block(slate, 0, 7.8, 0, 0.1, 2, 0.1);
    block(0xff8964, 0.8, 8.37, 0, 1.6, 0.9, 0.12);
    for (const side of [-1, 1]) block(slate, side * 0.46, 4.1, 3.1, 0.97, 0.8, 0.15).rotation.z = side * 0.23;
  } else {
    for (const x of [-2.6, 0, 2.6]) block(tint, x, 5.86, 0, 2.5, 0.28, 5.8).rotation.z = 0.38;
    for (let i = 0; i < 5; i++) block(0x94b5c6, 0, 0.46 + i * 0.49, 3.14, 1.85, 0.39, 0.08);
    for (let i = 0; i < 3; i++) block(slate, 0, 4.07, 3.08, 0.4, 1.78, 0.14).rotation.z = i * Math.PI / 3;
    block(tint, 0, 4.07, 3.18, 0.67, 0.67, 0.14);
  }
  return state => { shell.visible = !!state?.[campus.id]; };
}

export function buildCampuses(scene) {
  const updates = campuses.filter(c => c.cost).map(c => building(scene, c));
  return state => updates.forEach(update => update(state));
}
