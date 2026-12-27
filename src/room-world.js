import { stations } from './room-safety.js';
import { buildStations } from './room-station-view.js';
import { hospital } from './room-health.js';
import { buildCampuses } from './room-campus-view.js';
import { campuses, campusFor, course } from './room-education.js';
import { waterfront } from './room-tourism-view.js';
import { coast as hotels } from './room-tourism.js';
import { buildPlaza } from './room-event-view.js';
import { plaza } from './room-events.js';
import { busNetwork } from './room-bus-view.js';
import { facilities } from './room-utilities.js';
const lots = [...stations, ...plants, ...facilities];
import { plants } from './room-industry.js';
import { industrialDistrict } from './room-industrial-view.js';
import { harbor } from './room-ships.js';
import { buildApartments } from './room-apartments.js';
import { apartments, profileOf, location as citizenPoint } from './room-citizens.js';
import { calls, radius } from './room-rescue.js';
import { sites } from './room-sites.js';
import { construction } from './room-buildings.js';
import * as THREE from 'three';
import { buildTerrain } from './town/terrain.js';
import { buildRoads, buildSectorRoads } from './town/roads.js';
import { buildBuildings, buildBuilding } from './town/buildings.js';
import { buildVegetation, buildSectorVegetation } from './town/vegetation.js';
import { generateIslands } from './town/frontier.js';
import { buildBridge, initFrontierView } from './town/frontier-view.js';
import { BUILDINGS, sectorBuildingDef } from './town/data.js';
import { world } from './town/world.js';
import { buildFleetMesh } from './town/fleet.js';
import { car } from './town/props.js';

function populate(scene, seed) {
  // This entry point has its own scene. No single-player roster or save is loaded.
  world.buildings = [...BUILDINGS];
  world.fixtures.clear();
  world.obstacles = { circles: [], rings: [], segments: [] };
  buildTerrain(scene);
  buildRoads(scene);
  buildBuildings(scene);
  // Keep trees clear of the inspection cameras south of the industrial lots.
  world.buildings.push(...sites, ...apartments, ...lots.map(p => ({
    ...p, pos: [p.pos[0] + 2, p.pos[1] + 4], footprint: 10,
  })));
  world.buildings.push({ ...plaza, footprint: 14 });
  world.buildings.push(...hotels.map(site => ({ ...site, footprint: 14 })));
  world.buildings.push(...stations.map(s => ({ ...s, footprint: 11 })));
  world.buildings.push(...campuses.filter(c => c.cost).map(c => ({ ...c, footprint: 11 })));
  buildVegetation(scene);
  const coast = initFrontierView(scene);
  const islands = generateIslands(seed);
  for (const island of islands) {
    coast.reveal(island);
    buildBridge(scene, island);
    buildSectorRoads(island, false);
    for (const b of island.buildings) {
      const def = sectorBuildingDef(island, b);
      world.buildings.push(def);
      buildBuilding(scene, def);
    }
    buildSectorVegetation(scene, island, island.trees);
  }
  document.getElementById('locations').textContent = 'South pier branches · ' + islands.map(s => s.name).join(' / ');
}

function dispose(root) {
  root.traverse(part => {
    if (part.isInstancedMesh) part.dispose();
    if (part.geometry && !part.geometry.userData.shared) part.geometry.dispose();
    for (const mat of [part.material].flat()) {
      if (!mat || mat.userData.shared) continue;
      mat.map?.dispose();
      mat.emissiveMap?.dispose();
      mat.dispose();
    }
  });
}

export function createWorld(seed, name) {
  const viewport = document.getElementById('viewport');
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  viewport.prepend(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(58, 1, 0.12, 700);
  scene.background = new THREE.Color(0xb9e4ff);
  scene.fog = new THREE.Fog(0xb9e4ff, 100, 330);
  const sun = new THREE.DirectionalLight(0xfff1d1, 2.1);
  sun.position.set(65, 100, 30);
  scene.add(sun, new THREE.HemisphereLight(0xe2f6ff, 0x8eb589, 2));
  populate(scene, seed);
  const resort = waterfront(scene);
  const festival = buildPlaza(scene);
  const buses = busNetwork(scene);
  const port = harbor(scene, dispose);
  let tracking;
  const resize = new ResizeObserver(() => {
    const { clientWidth: w, clientHeight: h } = viewport;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  });
  resize.observe(viewport);
  const beacon = new THREE.Group();
  const glow = new THREE.MeshBasicMaterial({ color: 0xff813d, transparent: true, opacity: 0.5, depthWrite: false });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(2, 2, 44, 16), glow);
  beam.position.y = 22;
  const ring = new THREE.Mesh(new THREE.RingGeometry(radius - 0.6, radius, 80), glow);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.22;
  beacon.add(beam, ring);
  beacon.visible = false;
  scene.add(beacon);
  const actors = new Map();
  const locals = [];
  const housing = buildApartments(scene);
  function addResident(profile) {
    const group = new THREE.Group();
    buildFleetMesh(group, profile.model, profile.color, true);
    group.scale.setScalar(1.45);
    scene.add(group);
    const badge = document.createElement('span');
    badge.className = 'local';

    document.getElementById('badges').append(badge);
    return { group, badge };
  }

  function residents(bots, blocks) {
    housing(blocks);
    bots.forEach((bot, i) => {
      const profile = profileOf(bot);
      const actor = locals[i] ??= addResident(profile);
      actor.label = profile.name + ' · ' + (bot.visit ? 'Patient' : bot.study ? 'Student' : course(bot.career)?.role ?? profile.job);
      actor.badge.textContent = overhead ? profile.name : actor.label;
      const { x, z } = citizenPoint(bot.bearing);
      actor.group.visible = !bot.commute?.line;
      if (!actor.target || !actor.group.visible) actor.group.position.set(x, 0.12, z);
      if (actor.target && (x !== actor.target.x || z !== actor.target.z))
        actor.group.rotation.y = Math.atan2(x - actor.target.x, z - actor.target.z);
      actor.target = { x, z };
    });
  }
  let overhead = false, previous = performance.now();

  function add(p) {
    const group = new THREE.Group(), robot = new THREE.Group();
    buildFleetMesh(robot, 'citizen', p.color, true);
    robot.scale.setScalar(1.55);
    const vehicle = car(p.color);
    vehicle.scale.setScalar(0.62);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.88, 0.98, 32), new THREE.MeshBasicMaterial({ color: p.color }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;
    group.add(robot, vehicle, ring);
    group.position.set(p.x, 0.12, p.z);
    group.rotation.y = p.yaw;
    scene.add(group);
    const badge = document.createElement('span');
    badge.textContent = p.name + (p.name === name ? ' · You' : '');

    badge.style.borderColor = p.color;
    document.getElementById('badges').append(badge);
    actors.set(p.name, { group, robot, vehicle, badge });
  }

  function update(players) {
    for (const [id, actor] of actors) {
      if (players.some(p => p.name === id)) continue;
      scene.remove(actor.group);
      dispose(actor.group);
      actor.badge.remove();
      actors.delete(id);
    }
    for (const p of players) {
      if (!actors.has(p.name)) add(p);
      const actor = actors.get(p.name);
      if (actor.target?.trip?.aboard && !p.trip) actor.group.position.set(p.x, 0.12, p.z);
      actor.group.visible = !p.trip?.aboard;
      actor.target = p;
      actor.vehicle.visible = p.drive;
      actor.robot.visible = !p.drive;
    }
  }

  const point = new THREE.Vector3();
  function render(now) {
    const self = actors.get(name);
    if (!self) return;
    const dt = Math.min((now - previous) / 1000, 0.2);
    previous = now;
    const blend = 1 - Math.exp(-dt * 18);
    for (const { group, target, vehicle } of actors.values()) {
      const dx = (target.x - group.position.x) * blend;
      const dz = (target.z - group.position.z) * blend;
      group.position.x += dx;
      group.position.z += dz;
      group.rotation.y += (target.yaw - group.rotation.y) * blend;
      if (vehicle.visible) {
        const distance = dx * Math.sin(target.yaw) + dz * Math.cos(target.yaw);
        for (const child of vehicle.children) if (child.name === 'wheel') child.rotation.x += distance / 0.26;
      }
    }
    for (const { group, target } of locals) {
      const dx = target.x - group.position.x, dz = target.z - group.position.z;
      const fraction = Math.min(1, dt * 4.7 / (Math.hypot(dx, dz) || 1));
      group.position.x += dx * fraction;
      group.position.z += dz * fraction;
    }
    const { x, z } = self.group.position;
    const yaw = self.group.rotation.y;
    const back = self.target.drive ? 9 : 6;
    if (overhead) camera.position.set(x, 55, z + 14);
    else camera.position.set(x - Math.sin(yaw) * back, back * 0.65, z - Math.cos(yaw) * back);
    camera.lookAt(x, 1, z);
    port.render(now, tracking, camera);
    const trip = self.target.trip;
    buses.render(now, tracking || (trip?.aboard && trip.key), camera);
    const plant = tracking && lots.find(p => p.id === tracking);
    if (plant) {
      const [px, pz] = plant.pos;
      camera.position.set(px + 6, 10.5, pz + 14);
      camera.lookAt(px, 3, pz);
    }
    if (tracking === hospital.id) {
      const [hx, hz] = hospital.pos;
      camera.position.set(hx - 9, 15, hz + 21);
      camera.lookAt(hx, 4, hz);
    }
    const campus = tracking && campusFor(tracking);
    if (campus) {
      const [cx, cz] = campus.pos;
      const scale = campus.id === 'university' ? 2 : 1;
      camera.position.set(cx + 3 * scale, 9 * scale, cz + 14 * scale);
      camera.lookAt(cx, 3.5 * scale, cz);
    }
    festival.render(now, tracking, camera);
    resort.render(now, tracking, camera);
    camera.updateMatrixWorld();
    const placed = [];
    const width = viewport.clientWidth, height = viewport.clientHeight;
    for (const { group, badge } of [...actors.values(), ...locals]) {
      point.copy(group.position);
      point.y += 1.85;
      point.project(camera);
      const local = badge.className === 'local';
      badge.hidden = !group.visible || !!trip?.aboard || !!tracking || Math.abs(point.z) > 1 || Math.abs(point.x) > 1 || Math.abs(point.y) > 1 ||
        group.position.distanceTo(self.group.position) > (local ? 32 : 65);
      if (badge.hidden) continue;
      const left = (point.x + 1) * width / 2;
      let top = (1 - point.y) * height / 2;
      const half = (local ? 4 : 5) * badge.textContent.length + 11;
      while (placed.some(p => Math.abs(left - p.left) < half + p.half && Math.abs(top - p.top) < 28))
        top -= 28;
      badge.hidden = top < 26;
      if (!badge.hidden) placed.push({ left, top, half });
      badge.style.left = left + 'px';
      badge.style.top = top + 'px';
    }
    if (beacon.visible) glow.opacity = 0.55 + 0.22 * Math.sin(now / 340);
    renderer.render(scene, camera);
  }
  renderer.setAnimationLoop(render);
  return {
    update, residents, stations: buildStations(scene), campuses: buildCampuses(scene), waterfront: resort.sync, celebrate: festival.sync, freight: port.sync, transit: buses.sync,
    track(id) { tracking = id; },
    build: construction(scene),
    industry: industrialDistrict(scene),
    alert(event) {
      beacon.visible = !!event;
      if (!event) return;
      const { pos } = calls.find(c => c.site === event.site);
      beacon.position.set(pos[0], 0, pos[1]);
      glow.color.set(event.first ? 0x39dfff : 0xff813d);
    },
    toggle() {
      overhead = !overhead;
      locals.forEach(actor => {
        actor.badge.textContent = overhead ? actor.label.split(' · ')[0] : actor.label;
      });
      return overhead;
    },
    destroy() {
      renderer.setAnimationLoop(null);

      resize.disconnect();
      dispose(scene);
      renderer.dispose();
      renderer.domElement.remove();
      document.getElementById('badges').replaceChildren();
    },
  };
}
