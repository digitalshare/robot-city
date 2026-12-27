import * as THREE from 'three';
import { plaza, programs } from './room-events.js';

const navy = 0x203253, white = 0xfff5d8;
function mesh(parent, geometry, color, x, y, z) {
  const object = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color }));
  object.position.set(x, y, z);
  parent.add(object);
  return object;
}
function box(parent, color, x, y, z, w, h, d) {
  return mesh(parent, new THREE.BoxGeometry(w, h, d), color, x, y, z);
}
function orb(parent, color, x, y, z, radius) {
  return mesh(parent, new THREE.SphereGeometry(radius, 12, 8), color, x, y, z);
}

function booth(parent, x, z, tint) {
  box(parent, navy, x, 0.85, z, 3.4, 1.4, 1.8);
  for (const side of [-1, 1]) box(parent, white, x + side * 1.5, 2, z, 0.14, 3, 0.14);
  for (let i = -3; i <= 3; i++) {
    const color = i % 2 ? tint : white;
    box(parent, color, x + i * 0.56, 3.5, z, 0.56, 0.24, 2.6).rotation.x = 0.19;
    box(parent, color, x + i * 0.56, 3.08, z + 1.24, 0.56, 0.46, 0.14);
    orb(parent, i % 2 ? 0x75dea4 : 0xff935e, x + i * 0.44, 1.74, z + 0.43, 0.24);
  }
}

export function buildPlaza(scene) {
  const root = new THREE.Group();
  root.position.set(plaza.pos[0], 0.12, plaza.pos[1]);
  scene.add(root);
  mesh(root, new THREE.CylinderGeometry(8.8, 8.9, 0.2, 40), 0xbac8d1, 0, 0, 0);
  const setup = new THREE.Group();
  root.add(setup);
  const lamps = [];
  for (const z of [-3.8, 3.8]) {
    for (const x of [-7, 7]) box(setup, navy, x, 3.35, z, 0.19, 6.6, 0.19);
    for (let i = -6; i <= 6; i++) {
      const y = 5.6 + i * i / 42;
      const light = orb(setup, programs[(i + 6) % 4].color, i, y, z, 0.23);
      lamps.push(light);
      box(setup, navy, i, y + 0.26, z, 1.14, 0.055, 0.06).rotation.z = i / 21;
    }
  }
  const sets = {}, bars = [], lanterns = [];
  let ball;
  for (const program of programs) {
    const set = sets[program.id] = new THREE.Group();
    setup.add(set);
    if (program.id === 'market') {
      booth(set, 0, -5, program.color);
      for (const sign of [-1, 1]) booth(set, sign * 4.7, -2, sign < 0 ? 0xff806a : 0xffc551);
    } else if (program.id === 'concert') {
      box(set, navy, 0, 0.65, -3, 11, 1.1, 4);
      box(set, navy, 0, 3.2, -4.5, 10, 4.5, 0.35);
      for (let i = -7; i <= 7; i++) {
        const height = 1.5 + Math.cos(i * 2);
        bars.push(box(set, programs[(i + 7) % 4].color, i * 0.55, 2 + height / 2, -4.25, 0.38, height, 0.14));
      }
      for (const x of [-4.5, 4.5]) {
        box(set, navy, x, 2.6, -1.65, 1.8, 3, 1);
        for (const y of [2, 3.3]) mesh(set, new THREE.CylinderGeometry(0.56, 0.56, 0.2, 16), 0x9164d7, x, y, -1.1).rotation.x = Math.PI / 2;
      }
      box(set, program.color, 0, 1.85, -1.7, 4, 1.4, 1);
      box(set, white, 0, 3.15, -2, 1.4, 1.15, 1.2);
      box(set, navy, 0, 3.2, -1.37, 1.1, 0.4, 0.12);
    } else if (program.id === 'cup') {
      box(set, 0x24996f, 0, 0.18, -2, 12, 0.12, 6);
      box(set, white, 0, 0.26, -2, 0.12, 0.04, 6);
      for (const x of [-5.6, 5.6]) {
        for (const z of [-3.6, -0.4]) box(set, white, x, 1.4, z, 0.16, 2.4, 0.16);
        box(set, white, x, 2.6, -2, 0.18, 0.18, 3.4);
        box(set, x < 0 ? 0xff7053 : 0x4284ff, x * 0.51, 1, -2, 1.4, 1.5, 1.4);
        box(set, navy, x * 0.51, 1.3, -1.27, 1, 0.35, 0.1);
      }
      ball = orb(set, white, 0, 0.87, -2, 0.62);
    } else {
      for (const x of [-5, -2.5, 0, 2.5, 5]) {
        const h = 4 - Math.abs(x) * 0.32;
        box(set, navy, x, h / 2, -3, 0.2, h, 0.2);
        const lantern = orb(set, x % 5 ? 0xff7356 : program.color, x, h, -3, 1);
        lantern.scale.y = 1.3;
        lanterns.push(lantern);
        for (const y of [h - 1.2, h + 1.2]) box(set, navy, x, y, -3, 0.95, 0.22, 0.95);
      }
    }
  }
  const visitors = Array.from({ length: 18 }, (_, i) => {
    const person = new THREE.Group();
    setup.add(person);
    person.position.set((i % 6 - 2.5) * 1.7, 0, 2 + Math.floor(i / 6) * 1.55);
    box(person, programs[i % 4].color, 0, 0.7, 0, 0.67, 1, 0.63);
    box(person, white, 0, 1.53, 0, 0.95, 0.75, 0.8);
    box(person, navy, 0, 1.56, -0.41, 0.8, 0.26, 0.06);
    return person;
  });
  let live = false;
  setup.visible = false;
  return {
    sync(event, active) {
      setup.visible = !!event;
      live = active;
      if (!live) lanterns.forEach(lantern => lantern.material.emissiveIntensity = 0);
      for (const [id, set] of Object.entries(sets)) set.visible = id === event?.key;
      visitors.forEach((person, i) => person.visible = active && i < event.visitors);
    },
    render(now, tracking, camera) {
      if (tracking === plaza.id) {
        camera.position.set(root.position.x + 5, 12, root.position.z + 18);
        camera.lookAt(root.position.x, 2.3, root.position.z);
      }
      if (!setup.visible) return;
      lamps.forEach((lamp, i) => {
        lamp.material.emissive.copy(lamp.material.color);
        lamp.material.emissiveIntensity = live ? 0.5 + 0.45 * Math.sin(now / 300 + i) : 0;
      });
      if (!live) return;
      if (sets.cup.visible) {
        // A pass between the two robots, with a parabolic arc between touches.
        const t = (now / 950) % 2;
        const f = t < 1 ? t : 2 - t;
        ball.position.set(3 * f - 1.5, 0.87 + 5 * f * (1 - f), -2);
      }
      if (sets.concert.visible) bars.forEach((bar, i) => {
        bar.scale.y = 0.8 + 0.4 * Math.sin(now / 180 + i);
        bar.position.y = 2 + bar.geometry.parameters.height * bar.scale.y / 2;
      });
      if (sets.lantern.visible) lanterns.forEach((lantern, i) => {
        lantern.material.emissive.copy(lantern.material.color);
        lantern.material.emissiveIntensity = 0.4 + 0.35 * Math.sin(now / 600 + i);
      });
      visitors.forEach((person, i) => {
        person.position.y = 0.1 + 0.35 * Math.max(0, Math.sin(now / 210 + i * 3));
      });
    },
  };
}
