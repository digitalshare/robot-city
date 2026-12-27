import * as THREE from 'three';
import { RING_R } from './town/data.js';
import { lines, stops, stationAngle, platformRadius, leg } from './room-transit.js';

const navy = 0x183049, white = 0xf4f9f4, glass = 0x2c5974;
function box(parent, color, x, y, z, w, h, d) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color }));
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function shuttle(parent, line) {
  const body = new THREE.Group();
  parent.add(body);
  box(body, line.color, 0, 1.45, 0, 2.05, 2.1, 6);
  box(body, white, 0, 2.53, 0, 2.12, 0.18, 6.04);
  box(body, navy, 0, 2.68, -0.4, 1.43, 0.15, 3.1);
  box(body, glass, 0, 1.81, 0, 1.91, 1.06, 6.04);
  box(body, navy, 0, 0.55, 0, 2.12, 0.25, 6.1);
  for (const side of [-1, 1]) {
    for (let i = -2; i <= 2; i++) box(body, glass, side * 1.03, 1.8, i * 1.13, 0.04, 1.05, 1.04);
    box(body, white, side * 1.04, 1.15, 0, 0.04, 0.15, 6);
    box(body, 0xfff29e, side * 0.74, 0.9, 3.03, 0.42, 0.19, 0.08);
    box(body, 0xfa4242, side * 0.74, 0.9, -3.03, 0.42, 0.19, 0.08);
    for (const z of [-1.95, 1.95]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.43, 0.28, 16).rotateZ(Math.PI / 2),
        new THREE.MeshStandardMaterial({ color: 0x192633 }));
      wheel.position.set(side * 0.96, 0.43, z);
      box(wheel, white, 0, 0, 0, 0.3, 0.33, 0.11);
      wheel.name = 'wheel';
      body.add(wheel);
    }
  }
  return { body, line, start: 0, end: 0, time: 0 };
}

function shelter(parent, index) {
  const group = new THREE.Group();
  parent.add(group);
  const angle = stationAngle(index);
  group.rotation.y = angle;
  group.position.set(platformRadius * Math.sin(angle), 0.1, platformRadius * Math.cos(angle));
  box(group, navy, 0, 0.1, 0, 6, 0.2, 2.6);
  for (const x of [-2.6, 2.6]) box(group, white, x, 1.6, 0.8, 0.18, 3, 0.18);
  box(group, glass, 0, 1.65, 0.88, 5, 2.5, 0.1);
  box(group, white, 0, 0.68, 0.42, 4, 0.22, 0.68);
  lines.forEach((line, i) => box(group, line.color, i * 3 - 1.5, 3.18, 0, 3, 0.28, 2.55));
  return Array.from({ length: 6 }, (_, i) => {
    const person = new THREE.Group();
    group.add(person);
    person.position.set(i * 0.84 - 2.1, 0.2, -0.6);
    box(person, i % 2 ? 0xffb248 : 0x6ce5bf, 0, 0.43, 0, 0.44, 0.8, 0.42);
    box(person, white, 0, 1.1, 0, 0.6, 0.53, 0.51);
    box(person, navy, 0, 1.1, -0.26, 0.5, 0.25, 0.05);
    return person;
  });
}

export function busNetwork(scene) {
  const group = new THREE.Group();
  scene.add(group);
  group.visible = false;
  const platforms = stops.map((_, i) => shelter(group, i));
  const fleet = lines.map(line => shuttle(group, line));
  function sync(network) {
    group.visible = !!network;
    if (!network) return;
    platforms.forEach((people, i) => people.forEach((person, j) => person.visible = j < network.waiting[i]));
    for (const v of fleet) {
      const bus = network.buses[v.line.id];
      v.body.visible = !!bus;
      if (!bus || bus.distance === v.end) continue;
      v.start = bus.distance - v.end > 2 ? bus.distance : v.end;
      v.end = bus.distance;
      v.time = performance.now();
    }
  }
  function render(now, tracking, camera) {
    if (!group.visible) return;
    for (const { body, line, start, end, time } of fleet) {
      if (!body.visible) continue;
      const distance = start + (end - start) * THREE.MathUtils.clamp((now - time) / 1000, 0, 1);
      const a = stationAngle(line.start + line.direction * distance / leg);
      const r = RING_R + line.direction * 1.5;
      const x = Math.sin(a), z = Math.cos(a);
      body.position.set(r * x, 0.07, r * z);
      body.rotation.y = a + line.direction * Math.PI / 2;
      for (const wheel of body.children) {
        if (wheel.name === 'wheel') wheel.rotation.x = distance * Math.PI * r / (2 * leg * 0.43);
      }
      if (tracking === line.id) {
        camera.position.set((r - 9) * x - 8 * z * line.direction, 7, (r - 9) * z + 8 * x * line.direction);
        camera.lookAt(r * x, 1.5, r * z);
      }
    }
  }
  return { sync, render };
}
