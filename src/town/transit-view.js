import { weatherState } from './weather.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import models from '../assets/Transit.glb?url';
import { transit, point, radius, tickTransit, vehicleBodies } from './transit.js';
import { world } from './world.js';
import { council } from './governance.js';
import { streetTraffic } from './crowd.js';

const colors = [
  0x167fb4, 0xffb02a, 0x6e78dc, 0xff7149, 0xeef3ee, 0x148871, 0x32bca7, 0xcc3953, 0xffce54, 0x3979df,
];
const box = new THREE.BoxGeometry();
const tire = new THREE.CylinderGeometry(0.36, 0.36, 0.24, 18).rotateZ(Math.PI / 2);
const rim = new THREE.CylinderGeometry(0.205, 0.205, 0.255, 12).rotateZ(Math.PI / 2);
const dark = new THREE.MeshStandardMaterial({ color: 0x182533 });
const silver = new THREE.MeshStandardMaterial({ color: 0xb9d1db, metalness: 0.6 });
const teal = new THREE.MeshStandardMaterial({ color: 0x009e9e });
function part(g, mat, x, y, z, w, h, d, geo = box) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.scale.set(w, h, d);
  m.castShadow = true;
  g.add(m);
  return m;
}
function position(g, s, r) {
  const { x, z } = point(s, r);
  g.position.set(x, 0.065, z);
  g.rotation.y = s / radius + Math.PI / 2;
}
function vehicle(scene, v, index, asset) {
  const group = new THREE.Group();
  scene.add(group);
  const body = asset.getObjectByName(v.kind).clone();
  body.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = o.receiveShadow = true;
    if (o.material.name === 'paint') {
      o.material = o.material.clone();
      o.material.color.setHex(colors[index]);
    }
  });
  group.add(body);
  const headlight = new THREE.MeshStandardMaterial({ color: 0xd0dfeb, emissive: 0xd3ecff });
  for (const side of [-1, 1]) {
    part(group, headlight, side * 0.62, 0.92, v.length / 2 + 0.035, 0.47, 0.15, 0.025);
  }
  const wheels = [];
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) {
      const wheel = new THREE.Group();
      wheel.position.set(0.86 * side, 0.36, end * (v.length / 2 - 0.76));
      part(wheel, dark, 0, 0, 0, 1, 1, 1, tire);
      part(wheel, silver, 0, 0, 0, 1, 1, 1, rim);
      part(wheel, dark, 0, 0, 0, 0.265, 0.07, 0.37);
      wheels.push(wheel);
      group.add(wheel);
    }
  }
  const brake = new THREE.MeshBasicMaterial({ color: 0xff2820 });
  part(group, brake, 0, 0.99, -v.length / 2 - 0.02, 0.77, 0.075, 0.03);
  const bars = [];
  if (v === transit.rescue) {
    for (const side of [-1, 1])
      bars.push(part(group, new THREE.MeshBasicMaterial(), side * 0.37, 2.38, 1.3, 0.7, 0.19, 0.29));
  }
  return () => {
    position(group, v.s, v === transit.rescue ? radius - 3 : radius);
    headlight.emissiveIntensity = 0.12 + weatherState.light * 6;
    brake.color.setHex(v.braking || v.reason ? 0xff2820 : 0x71141b);
    wheels.forEach((w) => (w.rotation.x = (v.travel || 0) / 0.36));
    bars.forEach((b, i) =>
      b.material.color.setHex(
        transit.call && Math.floor(transit.time * 5) % 2 === i ? (i ? 0xff2439 : 0x288aff) : 0x293758,
      ),
    );
  };
}
// Keep the light count bounded. All vehicles have projected road pools, with
// real spotlights for the two closest pairs to illuminate nearby geometry.
function headlights(scene) {
  const fleet = [...transit.fleet, transit.rescue];
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  for (let y = 0; y < 256; y++) {
    const t = y / 256,
      width = 11 + t * 53;
    const gradient = ctx.createLinearGradient(64 - width, 0, 64 + width, 0);
    gradient.addColorStop(0, 'transparent');
    gradient.addColorStop(0.5, '#deefff');
    gradient.addColorStop(1, 'transparent');
    ctx.fillStyle = gradient;
    ctx.globalAlpha = Math.sin(Math.PI * t) ** 1.4 * (1 - t);
    ctx.fillRect(0, y, 128, 1);
  }
  const material = new THREE.MeshBasicMaterial({
    map: new THREE.CanvasTexture(canvas),
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  });
  const pools = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(5, 12).rotateX(-Math.PI / 2),
    material,
    fleet.length * 2,
  );
  pools.frustumCulled = false;
  const dummy = new THREE.Object3D();
  const lamps = Array.from({ length: 4 }, () => new THREE.SpotLight(0xd6eaff, 0, 21, 0.32, 0.7, 2));
  scene.add(pools, ...lamps, ...lamps.map((l) => l.target));
  return (camera) => {
    const intensity = weatherState.light;
    pools.visible = intensity > 0.05;
    material.opacity = intensity * 0.48;
    for (const lamp of lamps) lamp.visible = pools.visible && camera.position.y < 24;
    if (!pools.visible) return;
    const nearest = fleet
      .map((v) => {
        const p = point(v.s, v === transit.rescue ? radius - 3 : radius);
        return { v, p, d: (p.x - camera.position.x) ** 2 + (p.z - camera.position.z) ** 2 };
      })
      .sort((a, b) => a.d - b.d);
    nearest.forEach(({ v, p, d }, i) => {
      const yaw = v.s / radius + Math.PI / 2,
        dx = Math.sin(yaw),
        dz = Math.cos(yaw);
      for (let side = 0; side < 2; side++) {
        const index = 2 * i + side,
          offset = side ? 0.62 : -0.62;
        const x = p.x + dx * (v.length / 2 + 0.1) + dz * offset;
        const z = p.z + dz * (v.length / 2 + 0.1) - dx * offset;
        dummy.position.set(x + 6 * dx, 0.079, z + 6 * dz);
        dummy.rotation.y = yaw;
        dummy.updateMatrix();
        pools.setMatrixAt(index, dummy.matrix);
        const lamp = lamps[index];
        if (!lamp) continue;
        lamp.position.set(x, 0.98, z);
        lamp.target.position.set(x + 9 * dx, 0, z + 9 * dz);
        lamp.intensity = 100 * intensity * (1 - THREE.MathUtils.smoothstep(d, 225, 900));
      }
    });
    pools.instanceMatrix.needsUpdate = true;
  };
}
export function initTransit(scene) {
  const illuminate = headlights(scene);
  const updates = [];
  const fixtures = [];
  function roadside(s) {
    const group = new THREE.Group();
    position(group, s, radius + 2.65);
    scene.add(group);
    fixtures.push({ ...point(s, radius + 2.65), radius: 0.38 });
    return group;
  }
  for (const signal of transit.signals) {
    const g = roadside(signal.s);
    part(g, dark, 0, 1.3, 0, 0.13, 2.6, 0.13);
    part(g, dark, 0, 3, 0, 0.68, 1.73, 0.4);
    const lamps = ['red', 'amber', 'green'].map((phase, i) => {
      const lens = part(
        g,
        new THREE.MeshBasicMaterial(),
        0,
        3.54 - i * 0.54,
        -0.12,
        0.225,
        0.225,
        0.225,
        new THREE.SphereGeometry(1, 12, 8),
      );
      return () =>
        lens.material.color.setHex(signal.phase === phase ? [0xff2424, 0xffbe13, 0x36ff93][i] : 0x343e47);
    });
    part(g, silver, 2.65, 0.035, -1, 2.62, 0.025, 0.24);
    updates.push(...lamps);
  }
  for (const stop of transit.stops) {
    const g = roadside(stop.s);
    part(g, dark, 0, 0.8, 0, 0.58, 1.6, 0.57);
    part(g, teal, 0, 2, 0, 0.17, 1.4, 0.17);
    part(g, teal, 0, 2.93, 0, 0.36, 0.9, 1.13);
    part(g, silver, 0, 1.43, 0, 0.64, 0.13, 0.61);
    const glow = new THREE.MeshBasicMaterial({ color: 0x55edce });
    part(g, glow, 0.3, 1, 0, 0.05, 0.54, 0.38);
    for (const x of [-0.19, 0.19]) {
      part(g, silver, x, 2.94, 0, 0.04, 0.46, 0.72);
      for (const z of [-0.22, 0.22]) part(g, dark, x, 2.68, z, 0.06, 0.12, 0.12);
    }
    updates.push(() =>
      glow.color.setHex(transit.fleet.some((v) => v.station === stop && v.dwell) ? 0xffcd38 : 0x55edce),
    );
  }
  world.fixtures.set('transit', fixtures);
  new GLTFLoader().load(models, ({ scene: asset }) => {
    [...transit.fleet, transit.rescue].forEach((v, i) => updates.push(vehicle(scene, v, i, asset)));
    updates.forEach((fn) => fn());
  });
  return (dt, driver, camera) => {
    const blockers = [];
    if (driver) blockers.push(driver.robot.position, driver.box.position);
    for (const w of streetTraffic()) {
      const r = Math.hypot(w.x, w.z);
      if (r > 57 && r < 63) blockers.push(w);
    }
    tickTransit(transit, dt, blockers, council.active.includes('traffic'));
    updates.forEach((fn) => fn());
    illuminate(camera);
    return vehicleBodies(transit);
  };
}
