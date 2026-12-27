import * as THREE from 'three';
import { graphNode, rng, sectorPointAt, sectorRadiusAt } from './data.js';
import { buildSectorLand } from './terrain.js';
import { dronePosition, frontier, islands } from './frontier.js';

function rocks(scene, island) {
  const rand = rng(island.trees);
  const mesh = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1),
    new THREE.MeshStandardMaterial({ flatShading: true }), 72);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < mesh.count; i++) {
    const a = (i + rand()) * Math.PI / 36;
    const radius = sectorRadiusAt(a, island) + 3 + rand() * 6;
    dummy.position.set(Math.cos(a) * radius, -2.3, Math.sin(a) * radius);
    dummy.scale.set(1 + rand() * 3, 1.2 + rand() * 3, 1 + rand() * 2);
    dummy.rotation.y = a;
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    mesh.setColorAt(i, new THREE.Color().setHSL(0.55, 0.18, 0.4 + rand() * 0.3));
  }
  mesh.position.set(island.offset[0], 0, island.offset[1]);
  scene.add(mesh);
  return mesh;
}

export function buildBridge(scene, island) {
  const a = graphNode(island.anchor), b = sectorPointAt(island, 0, island.ring);
  const length = Math.hypot(b.x - a.x, b.z - a.z);
  const span = new THREE.Group();
  span.name = 'bridge-' + island.id;
  span.position.set(a.x, 0, a.z);
  span.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
  const concrete = new THREE.MeshStandardMaterial({ color: 0x75899a });
  const steel = new THREE.MeshStandardMaterial({ color: 0x285269 });
  const beacon = new THREE.MeshStandardMaterial({ color: 0xffcd77, emissive: 0xf28926 });
  const box = new THREE.BoxGeometry();
  function beam(x, y, z, w, h, d, material) {
    const m = new THREE.Mesh(box, material);
    m.position.set(x, y, z);
    m.scale.set(w, h, d);
    span.add(m);
  }
  beam(0, -0.68, length / 2, 9, 1.3, length);
  const sea = length + island.ring - 82;
  for (const x of [-4.1, 4.1]) {
    beam(x, 0.44, sea / 2 + 4, 0.23, 0.8, sea - 8, steel);
    for (let z = 10; z < sea; z += 22) {
      beam(x, -2, z, 0.95, 6.6, 1.6, concrete);
      beam(x, 1.45, z, 0.85, 0.35, 1.15, beacon);
    }
  }
  scene.add(span);
  return span;
}

function surveyDrone() {
  const group = new THREE.Group();
  const shell = new THREE.MeshStandardMaterial({ color: 0xffad36 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x143952 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x5dfbff, emissive: 0x06889f });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(1.2, 1.4, 5, 12), shell);
  body.rotation.x = Math.PI / 2;
  const lens = new THREE.Mesh(new THREE.SphereGeometry(0.78, 12, 8), glass);
  lens.position.set(0, -0.6, 1.5);
  group.add(body, lens);
  const rotors = [];
  for (const z of [-1.1, 1.1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.35, 0.4), dark);
    arm.position.set(0, 0.3, z);
    group.add(arm);
    for (const x of [-2.6, 2.6]) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(2, 0.14, 0.24), shell);
      blade.position.set(x, 0.6, z);
      group.add(blade);
      rotors.push(blade);
    }
  }
  return { group, rotors };
}

export function initFrontierView(scene) {
  const land = new Map();
  const { group, rotors } = surveyDrone();
  group.visible = false;
  scene.add(group);
  function reveal(island) {
    if (!land.has(island.id)) {
      const mesh = buildSectorLand(scene, island);
      mesh.material = [new THREE.MeshStandardMaterial({ color: island.color }), mesh.material[1]];
      land.set(island.id, { mesh, rocks: rocks(scene, island) });
    }
    return land.get(island.id).mesh;
  }
  function update(camera, dt) {
    for (const entry of land.values()) entry.rocks.visible = camera.position.distanceTo(entry.rocks.position) < 350;
    group.visible = !!frontier.mission;
    if (!group.visible) return;
    reveal(islands[frontier.mission.index]);
    const [x, z] = dronePosition();
    if (dt > 0) group.rotation.y = Math.atan2(x - group.position.x, z - group.position.z);
    group.position.set(x, 13, z);
    for (const blade of rotors) blade.rotation.y += dt * 30;
  }
  return { reveal, update };
}
