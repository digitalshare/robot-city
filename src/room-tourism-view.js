import * as THREE from 'three';
import { checkIn, coast, itinerary, siteFor, tourKey } from './room-tourism.js';

const navy = 0x1b384b, ivory = 0xfff5db, glass = 0x276889;
const angle = Math.atan2(12, 8);
function mesh(parent, geometry, color, x, y, z) {
  const m = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color }));
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}
function box(parent, color, x, y, z, w, h, d) {
  return mesh(parent, new THREE.BoxGeometry(w, h, d), color, x, y, z);
}
function drum(parent, color, x, y, z, radius, height) {
  return mesh(parent, new THREE.CylinderGeometry(radius, radius, height, 24), color, x, y, z);
}

function building(scene, site) {
  const lot = new THREE.Group(), shell = new THREE.Group();
  scene.add(lot);
  lot.position.set(site.pos[0], 0.13, site.pos[1]);
  lot.rotation.y = angle;
  lot.add(shell);
  const tint = site.color;
  box(lot, 0xb0bdc4, 0, 0, 0, 8.4, 0.22, 8.4);
  box(lot, tint, 0, 0.12, 3.96, 8.4, 0.12, 0.45);
  if (site.rooms) {
    const floors = site.rooms / 2;
    box(shell, ivory, 0, 1.3, 0, 7.6, 2.5, 6);
    box(shell, glass, 0, 1.2, 3, 2, 2.3, 0.1);
    box(shell, tint, 0, 2.24, 3.45, 3.6, 0.3, 1.5);
    for (let i = 0; i < floors; i++) {
      const y = 3.65 + i * 2.2;
      box(shell, glass, 0, y, 0, 7.4, 2.2, 5.8);
      box(shell, ivory, 0, y + 1, 0, 7.9, 0.22, 6.6);
      for (const x of [-3.5, 0, 3.5]) box(shell, ivory, x, y, 3, 0.32, 2, 0.55);
      box(shell, tint, 0, y - 0.66, 3.23, 7.6, 0.44, 0.12);
    }
    box(shell, tint, 0, 2.7 + floors * 2.2, 0, 8, 0.38, 6.7);
    for (const x of [-3, 3]) {
      drum(shell, 0xae6540, x, 0.8, 3.65, 0.34, 1.5);
      mesh(shell, new THREE.IcosahedronGeometry(0.85), 0x39a77e, x, 1.95, 3.65);
    }
  } else if (site.id === 'reef') {
    drum(shell, navy, 0, 0.6, 0, 4, 1);
    drum(shell, 0x1395c2, 0, 2.65, 0, 3.83, 3.2);
    for (const y of [1.12, 4.18]) drum(shell, ivory, 0, y, 0, 4, 0.26);
    mesh(shell, new THREE.SphereGeometry(3.75, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), tint, 0, 4.3, 0).scale.y = 0.56;
    for (let i = 0; i < 8; i++) {
      const fish = new THREE.Group();
      shell.add(fish);
      fish.rotation.y = i * Math.PI / 4;
      mesh(fish, new THREE.SphereGeometry(0.52, 10, 8), 0xffbd55, 0, 2.2 + i % 2, 3.8).scale.set(1.6, 0.85, 0.55);
      mesh(fish, new THREE.ConeGeometry(0.46, 0.64, 3), ivory, -0.9, 2.2 + i % 2, 3.88).rotation.z = -Math.PI / 2;
    }
  } else {
    drum(shell, navy, 0, 0.5, 0, 3.5, 0.9);
    mesh(shell, new THREE.CylinderGeometry(0.85, 2, 9, 16), ivory, 0, 5, 0);
    drum(shell, glass, 0, 9.5, 0, 3.35, 2.1);
    for (const y of [8.4, 10.6]) drum(shell, tint, 0, y, 0, 3.72, 0.42);
    mesh(shell, new THREE.ConeGeometry(2.5, 2.6, 16), navy, 0, 12, 0);
    drum(shell, tint, 0, 13.45, 0, 0.18, 2.1);
  }
  return shell;
}

export function waterfront(scene) {
  const buildings = coast.map(site => building(scene, site));
  const walk = new THREE.Group();
  scene.add(walk);
  walk.rotation.y = angle;
  walk.position.set(68, 0.1, 46);
  box(walk, 0xe6c9a4, 0, 0, 6.5, 51, 0.14, 4.8);
  for (const z of [4.3, 8.7]) box(walk, ivory, 0, 0.09, z, 51, 0.08, 0.28);
  // Reception sits between the two attractions at the start of each walk.
  box(walk, navy, 0, 0.95, 2.8, 3.6, 1.75, 1.8);
  for (const x of [-1.5, 1.5]) box(walk, ivory, x, 2.3, 2.8, 0.14, 2.5, 0.14);
  for (let i = -3; i <= 3; i++) {
    box(walk, i % 2 ? ivory : 0xf98665, i * 0.6, 3.45, 2.8, 0.6, 0.22, 2.4).rotation.x = 0.16;
  }
  const groups = [0, 1].map(i => {
    const party = new THREE.Group();
    walk.add(party);
    for (let j = 0; j < 6; j++) {
      const bot = new THREE.Group();
      party.add(bot);
      bot.position.set((j % 3 - 1) * 0.88, 0.08, Math.floor(j / 3) * 0.86);
      for (const x of [-0.14, 0.14]) box(bot, navy, x, 0.08, 0, 0.18, 0.16, 0.38);
      box(bot, 0xd49a51, 0, 0.56, 0.27, 0.4, 0.56, 0.19);
      box(bot, i ? 0xfc866c : 0x67dbbd, 0, 0.53, 0, 0.52, 0.9, 0.49);
      box(bot, ivory, 0, 1.24, 0, 0.69, 0.58, 0.62);
      box(bot, navy, 0, 1.27, -0.33, 0.53, 0.2, 0.07);
    }
    return party;
  });
  // Groups enter on alternating boundaries. Retain the same lane through checkout.
  const lane = group => (group.start / checkIn) % 2;
  let state, time, stamp;
  function sync(tourism, elapsed) {
    state = tourism;
    if (time !== elapsed) stamp = performance.now();
    time = elapsed;
    buildings.forEach((shell, i) => shell.visible = !!state?.built[coast[i].id]);
    groups.forEach((party, i) => {
      const group = state?.groups.find(g => lane(g) === i);
      party.visible = !!group && group.route !== 'rest';
      if (group) party.children.forEach((bot, j) => bot.visible = j < group.count);
    });
  }
  const target = new THREE.Vector3();
  function render(now, tracking, camera) {
    const site = siteFor(tracking);
    if (site) {
      const [x, z] = site.pos;
      const tall = site.rooms === 10 || site.id === 'spire';
      camera.position.set(x + (tall ? 14 : 11), tall ? 13 : 9, z + (tall ? 11 : 9));
      camera.lookAt(x, tall ? 6 : 3, z);
    }
    if (!state) return;
    const elapsed = time + THREE.MathUtils.clamp((now - stamp) / 1000, 0, 1);
    state.groups.forEach(group => {
      const i = lane(group);
      const party = groups[i];
      if (!party.visible) return;
      const { index } = itinerary(group, elapsed);
      party.position.set((1.5 - index) * Math.hypot(8, 12), 0, 5.15 + i * 2);
      const change = itinerary(group, elapsed + 0.1).index - index;
      for (const bot of party.children) {
        bot.rotation.y = Math.sign(change) * Math.PI / 2;
        bot.position.y = 0.08 + (change ? Math.abs(Math.sin(elapsed * 6 + bot.position.x)) * 0.07 : 0);
      }
      if (tracking === tourKey(group)) {
        party.getWorldPosition(target);
        camera.position.set(target.x + 10, 8, target.z + 8);
        camera.lookAt(target.x - 3, 2, target.z - 2);
      }
    });
  }
  return { render, sync };
}
