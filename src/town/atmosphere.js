import { weatherState as w, updateWeather, roadConditions } from './weather.js';
import { initWetRoads } from './wet-roads.js';
import { initThunder } from './thunder.js';
import * as THREE from 'three';
import { PALETTE, RING_R, SPOKE_ANGLES, rng } from './data.js';
import { world, subscribe, reach } from './world.js';
import { materials } from './roads.js';

const smooth = THREE.MathUtils.smoothstep;
export function daylight(minutes) {
  const phase = (minutes / 720 - 0.5) * Math.PI;
  const elevation = Math.sin(phase);
  return {
    phase,
    elevation,
    day: smooth(elevation, -0.14, 0.34),
    dusk: 1 - smooth(Math.abs(elevation), 0, 0.38),
    lamps: 1 - smooth(elevation, -0.05, 0.19),
  };
}

function surfaceMap(repeat, waves) {
  const n = 128,
    data = new Uint8Array(n * n);
  const random = rng(220);
  for (let i = 0; i < data.length; i++) {
    const u = ((i % n) * 2 * Math.PI) / n,
      v = (Math.floor(i / n) * 2 * Math.PI) / n;
    data[i] = waves
      ? 128 + 64 * Math.sin(6 * v + 2 * Math.sin(u * 3)) + 42 * Math.cos(3 * u + 9 * v)
      : random() * 255;
  }
  const tex = new THREE.DataTexture(data, n, n, THREE.RedFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.repeat.set(...repeat);
  tex.needsUpdate = true;
  return tex;
}

// Instanced poles, bulbs and soft pools avoid one dynamic light per street lamp.
function streetlights(scene) {
  const points = [];
  const add = (x, z) => points.push({ x, z, radius: 0.12 });
  for (const a of SPOKE_ANGLES) {
    for (const d of [25, 39, 53])
      add(Math.sin(a) * d + 3.8 * Math.cos(a), Math.cos(a) * d - 3.8 * Math.sin(a));
  }
  for (let i = 0; i < 24; i++) {
    const a = ((i + 0.5) * Math.PI) / 12;
    add((RING_R + 4) * Math.sin(a), (RING_R + 4) * Math.cos(a));
  }
  for (let z = 69; z < 140; z += 14) add(3.8, z);
  world.fixtures.set('lights', points);
  function instances(geometry, material, y) {
    const mesh = new THREE.InstancedMesh(geometry, material, points.length);
    const m = new THREE.Matrix4();
    points.forEach(({ x, z }, i) => mesh.setMatrixAt(i, m.makeTranslation(x, y, z)));
    scene.add(mesh);
    return mesh;
  }
  const steel = new THREE.MeshStandardMaterial({ color: 0x35465c, metalness: 0.6, roughness: 0.38 });
  instances(new THREE.CylinderGeometry(0.06, 0.1, 3.6, 8), steel, 1.8).castShadow = true;
  instances(new THREE.CylinderGeometry(0.36, 0.4, 0.11, 12), steel, 3.68);
  const bulb = new THREE.MeshStandardMaterial({ color: 0xfff3d7, emissive: 0xffd399 });
  instances(new THREE.CylinderGeometry(0.19, 0.22, 0.32, 12), bulb, 3.46);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const ramp = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  ramp.addColorStop(0, 'white');
  ramp.addColorStop(0.45, 'rgba(255,255,255,.38)');
  ramp.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = ramp;
  ctx.fillRect(0, 0, 128, 128);
  const glow = new THREE.MeshBasicMaterial({
    color: 0xffbd6f,
    map: new THREE.CanvasTexture(canvas),
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const pools = instances(new THREE.PlaneGeometry(11, 11).rotateX(-Math.PI / 2), glow, 0.081);
  // Only the closest lamps need specular highlights on vehicles and wet pavement.
  const local = Array.from({ length: 2 }, () => new THREE.PointLight(0xffbe78, 0, 12, 2));
  scene.add(...local);
  return (intensity, camera) => {
    const active = intensity > 0.01 && camera.position.y < 16;
    for (const lamp of local) lamp.visible = active;
    if (active) {
      const distance = (p) => (p.x - camera.position.x) ** 2 + (p.z - camera.position.z) ** 2;
      points.sort((a, b) => distance(a) - distance(b));
      local.forEach((lamp, i) => {
        const p = points[i];
        lamp.position.set(p.x, 3.32, p.z);
        lamp.intensity = intensity * 38 * (1 - smooth(distance(p), 64, 225));
      });
    }
    bulb.emissiveIntensity = intensity * 4;
    pools.visible = intensity > 0.01;
    glow.opacity = intensity * 0.52;
  };
}

function rainfall(scene) {
  const random = rng(89);
  const positions = new Float32Array(1800 * 6);
  for (let i = 0; i < positions.length; i += 6) {
    positions[i] = random() * 48 - 24;
    positions[i + 1] = random() * 24;
    positions[i + 2] = random() * 48 - 24;
    positions[i + 3] = positions[i] - 0.08;
    positions[i + 4] = positions[i + 1] + 0.48;
    positions[i + 5] = positions[i + 2];
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const rain = new THREE.LineSegments(
    geometry,
    new THREE.LineBasicMaterial({
      color: 0xbadfff,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
    }),
  );
  scene.add(rain);
  return (camera, dt, intensity, wind) => {
    rain.visible = intensity > 0.015;
    if (!rain.visible) return;
    rain.material.opacity = 0.18 + intensity * 0.32;
    geometry.setDrawRange(0, 2 * Math.floor(1800 * intensity));
    rain.position.copy(camera.position);
    rain.position.y = Math.max(0, camera.position.y - 16);
    for (let i = 1; i < positions.length; i += 6) {
      const speed = 14 + intensity * 7;
      positions[i] = (positions[i] + 24 - dt * speed) % 24;
      positions[i - 1] = ((positions[i - 1] + 24 + dt * wind) % 48) - 24;
      positions[i + 2] = positions[i - 1] - wind * 0.03;
      positions[i + 3] = positions[i] + speed * 0.03;
    }
    geometry.attributes.position.needsUpdate = true;
  };
}

export function initAtmosphere(scene, sun, water) {
  const fill = scene.children.find((o) => o.isHemisphereLight);
  const road = materials().road;
  road.bumpMap = surfaceMap([4, 14], false);
  road.bumpScale = 0.016;
  water.material.bumpMap = surfaceMap([58, 100], true);
  water.material.bumpScale = 0.18;
  water.material.roughness = 0.21;
  water.material.metalness = 0.33;
  const reflect = initWetRoads(scene, road);
  const lights = streetlights(scene);
  const rain = rainfall(scene);
  const windows = new Set();
  function collectWindows() {
    windows.clear();
    for (const group of world.groups)
      group.traverse((o) => {
        if (!o.isMesh) return;
        for (const m of [].concat(o.material)) if (m.emissiveMap) windows.add(m);
      });
  }
  collectWindows();
  subscribe(collectWindows);
  const hour = document.querySelector('#city-hour');
  const clock = document.querySelector('#city-clock');
  const cycle = document.querySelector('#city-cycle');
  const weather = document.querySelector('#city-weather');
  const conditions = document.querySelector('#city-conditions');
  const flash = document.querySelector('#city-flash');
  const thunder = initThunder(document.querySelector('#city-thunder'));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  flash.checked = !reduced.matches;
  reduced.addEventListener('change', () => {
    if (reduced.matches) flash.checked = false;
  });
  let elapsed = 0;
  let minutes = Number(hour.value);
  hour.oninput = () => {
    minutes = Number(hour.value);
  };
  const night = new THREE.Color(0x091631),
    sky = new THREE.Color(PALETTE.sky);
  const sunset = new THREE.Color(0xf69268),
    grey = new THREE.Color(0x96afc5);
  const amber = new THREE.Color(0xff9454);
  let lastMinute = -1;
  return (camera, dt) => {
    if (cycle.checked) minutes = (minutes + dt * 3) % 1440;
    const minute = Math.floor(minutes);
    if (minute !== lastMinute) {
      hour.value = minute;
      clock.value = [Math.floor(minute / 60), minute % 60].map((n) => String(n).padStart(2, '0')).join(':');
      hour.setAttribute('aria-valuetext', clock.value);
      lastMinute = minute;
    }
    const { day, dusk, phase, elevation, lamps } = daylight(minutes);
    elapsed += dt;
    const strike = w.strike;
    updateWeather(w, weather.value, dt, lamps);
    if (strike !== w.strike) thunder();
    const lightning = flash.checked ? w.flash : 0;
    const visibility = Math.max(w.rain * 0.72, w.fog);
    const grip = Math.round(100 * roadConditions(w).grip);
    const report =
      w.condition[0].toUpperCase() +
      w.condition.slice(1) +
      ' · ' +
      grip +
      '% grip · ' +
      (w.light > 0.05 ? 'Lights on' : 'Lights off');
    if (conditions.value !== report) conditions.value = report;
    scene.background
      .copy(night)
      .lerp(sky, day)
      .lerp(sunset, dusk * 0.66)
      .lerp(grey, visibility * day)
      .multiplyScalar(1 - 0.55 * w.storm)
      .lerp(grey, lightning * 0.42);
    scene.fog.color.copy(scene.background);
    scene.fog.near = 260 - 252 * Math.min(1, visibility * 2);
    scene.fog.far = Math.max(reach() * 4, 620) * (1 - 0.56 * visibility);
    scene.environmentIntensity = 0.17 + 0.28 * day * (1 - visibility * 0.55);
    fill.intensity = 0.43 + 0.45 * day + lightning * 1.4;
    sun.position
      .set(-Math.cos(phase), Math.max(0.16, elevation), 0.38)
      .normalize()
      .multiplyScalar(reach() + 70);
    sun.color.setHex(0xfff2df).lerp(amber, dusk);
    sun.intensity = day * (2.8 - Math.max(w.rain * 2.45, w.fog * 1.5)) + lightning * 2;
    lights(w.light, camera);
    for (const m of windows) {
      m.userData.baseEmissiveIntensity = lamps * 1.8;
      if (m.emissive.getHex() === m.userData.baseEmissive) m.emissiveIntensity = lamps * 1.8;
    }
    road.roughness = 0.89 - w.wet * 0.73;
    road.metalness = 0.05 + w.wet * 0.28;
    water.material.bumpMap.offset.y += dt * 0.032;
    reflect(w.wet, camera);
    rain(camera, dt, w.rain, 2 + w.storm * (7 + 3 * Math.sin(elapsed)));
    return minute;
  };
}
