import { meetNearby } from './society.js';
import { council } from './governance.js';
import { transit, loop } from './transit.js';
import { route, survey } from './routing.js';
import { economy, tickEconomy } from './economy.js';
import * as THREE from 'three';
import { RING_R, ROAD_GRAPH, graphNode, graphNeighbors, nearestGraphNode } from './data.js';
import { buildFleetMesh } from './fleet.js';
import { skirt, fixtureIndex } from './traffic.js';
import { world } from './world.js';
import { arrive, chargers, jobFor, stations, target, updateBattery } from './jobs.js';
import { robotRadius, persistRoster } from './robots.js';

// The street crowd: every robot on the roster that is not standing inside a room walks the road
// graph. All of them simulate — cheap arithmetic, and it keeps their positions continuous across
// entering and leaving a building — but only the CROWD_MAX nearest the camera are meshed, out of
// one pool of groups over shared geometry and materials.
export const CROWD_MAX = 24;

// roads sit at 0.06 and walkways at 0.045
const STAND_Y = 0.07;
const LANE_OFFSET = 0.8;

let fixturesAt;
let surveyTime = 0;
let group = null;
let walkers = new Map();
const pool = [];
const order = [];
let camX = 0;
let camZ = 0;

const dist2 = (w) => (w.x - camX) ** 2 + (w.z - camZ) ** 2;

const keyOf = (rec) => `${rec.modelId}|${rec.color}|${rec.scale ?? 1}`;

function place(w) {
  const dx = w.b.x - w.a.x;
  const dz = w.b.z - w.a.z;
  const len = Math.max(0.001, Math.hypot(dx, dz));
  // Every walker keeps to the same side relative to its direction. Robots travelling opposite
  // ways therefore occupy opposite lanes instead of sharing the graph's exact centreline.
  w.x = w.a.x + dx * w.t - (dz / len) * LANE_OFFSET;
  w.z = w.a.z + dz * w.t + (dx / len) * LANE_OFFSET;
  w.rot = Math.atan2(dx, dz);
  // Follow the curved sidewalks instead of cutting chords through moving lanes.
  if (/^g\d+$/.test(w.a.id) && /^g\d+$/.test(w.b.id)) {
    const side = Math.sign(w.a.z * dx - w.a.x * dz);
    const angle = Math.atan2(w.a.x, w.a.z) + side * w.t * Math.PI / 8;
    const radius = RING_R + side * 3.85;
    w.x = radius * Math.sin(angle);
    w.z = radius * Math.cos(angle);
    w.rot = angle + side * Math.PI / 2;
  }
}

// walk on to the next edge, never straight back the way it came unless the node is a dead end
function nextEdge(w, destination) {
  const ahead = graphNeighbors(w.b.id);
  const opts = ahead.filter((id) => id !== w.a.id);
  const list = opts.length ? opts : ahead;
  if (!list.length) return false;
  const hop = destination && route(w.b.id, destination, council.active.includes('traffic'));
  const node = graphNode(hop && hop !== w.b.id ? hop : list[Math.floor(Math.random() * list.length)]);
  if (!node) return false;
  w.a = w.b;
  // Graph leaves are building centers. Stop at the entrance before turning around.
  const def = node.id.startsWith('b:') && world.buildings.find(b => b.id === node.id.slice(2));
  if (def) {
    const dx = w.a.x-node.x, dz = w.a.z-node.z;
    const length = Math.hypot(dx,dz);
    const offset = Math.min(length*.9,def.footprint+w.radius+.2) / (length || 1);
    w.b = {id:node.id, x:node.x+dx*offset, z:node.z+dz*offset};
  } else {
    w.b = node;
  }
  w.len = Math.max(0.001, Math.hypot(w.b.x - w.a.x, w.b.z - w.a.z));
  return true;
}

function makeWalker(rec, existing = []) {
  const home = world.buildings.find((b) => b.id === rec.home);
  const node = (home && nearestGraphNode(home.pos[0], home.pos[1], (n) => !n.id.startsWith('b:')))
    || ROAD_GRAPH.nodes[0];
  const w = {
    rec,
    id: rec.id,
    key: keyOf(rec),
    a: node,
    b: node,
    t: 0,
    len: 1,
    x: node.x,
    z: node.z,
    rot: 0,
    speed: rec.speed || 1.5,
    radius: robotRadius(rec),
    phase: Math.random() * Math.PI * 2,
    mesh: null,
    yields: 0,
  };
  nextEdge(w);
  // spread the crowd along their first edges instead of clustering at the nearest node
  w.t = Math.random();
  place(w);
  // New robots sharing a home should not spawn inside a robot already on that first road edge.
  for (let i = 0; i < 80; i++) {
    const clear = existing.every((other) =>
      Math.hypot(w.x - other.x, w.z - other.z) >= w.radius + other.radius + 0.2);
    if (clear) return w;
    // A short driveway may already be full. Continue onto another edge.
    if (i % 5 === 4) nextEdge(w);
    w.t = Math.random();
    place(w);
  }
  return w;
}

function trafficFactor(w, all) {
  const dx = w.b.x - w.a.x;
  const dz = w.b.z - w.a.z;
  const len = Math.max(0.001, Math.hypot(dx, dz));
  const ux = dx / len;
  const uz = dz / len;
  let factor = 1;
  for (const other of all) {
    if (other === w) continue;
    const rx = other.x - w.x;
    const rz = other.z - w.z;
    const ahead = rx * ux + rz * uz;
    const lateral = Math.abs(rx * uz - rz * ux);
    const safe = w.radius + other.radius + 0.22;
    if (ahead <= 0 || ahead > safe + 1.2 || lateral > safe) continue;

    // A trailing robot slows smoothly. At crossings, the stable id tie-break prevents both robots
    // from stopping forever while still ensuring one yields before their shells touch.
    const samePath = (w.a.id === other.a.id && w.b.id === other.b.id);
    if (samePath || w.id.localeCompare(other.id) > 0) {
      factor = Math.min(factor, THREE.MathUtils.clamp((ahead - safe) / 0.9, 0, 1));
    }
  }
  return factor;
}

function step(w, dt, all, obstacles) {
  const job = w.rec.job;
  if (job.waiting) {
    arrive(w.rec, w.b.id);
    return;
  }
  if (job.charging) {
    updateBattery(w.rec,w,dt,0);
    return;
  }
  const factor = w.blocked > 1 ? 1 : trafficFactor(w, all);
  if (factor < 0.98) w.yields++;
  const before = { a: w.a, b: w.b, t: w.t, len: w.len, x: w.x, z: w.z, rot: w.rot };
  if (w.t >= 1) {
    if (!nextEdge(w, target(job))) return;
    w.t = 0;
  }
  const distance = Math.min(w.speed * factor * dt, (1 - w.t) * w.len);
  w.t = Math.min(1, w.t + distance / w.len);
  if (w.t > .999999) w.t = 1;
  place(w);

  skirt(w, fixturesAt(w.x,w.z));
  skirt(w, obstacles);

  // Lane offsets can converge briefly where two graph edges meet. Refuse that proposed step rather
  // than allowing the shells to overlap, then try again next frame after the other robot advances.
  const collision = () => all.some((other) => other !== w &&
    Math.hypot(w.x - other.x, w.z - other.z) < w.radius + other.radius + 0.08);
  // Try alternate lanes if a queue has stopped. Evaluate traffic and fixtures
  // together so a parked car cannot push two passing walkers into the same gap.
  if (collision() && w.blocked > 1) {
    place(w);
    const centerX = w.x + Math.cos(w.rot)*LANE_OFFSET;
    const centerZ = w.z - Math.sin(w.rot)*LANE_OFFSET;
    const clear = o => Math.hypot(o.x-w.x,o.z-w.z) >= w.radius + o.radius + .08;
    let found = false;
    for (const offset of [1.4, 2, 2.6, 3.2, .2, -.4, -1, -1.6, -2.2, -2.8, -3.4]) {
      w.x = centerX - Math.cos(w.rot)*offset;
      w.z = centerZ + Math.sin(w.rot)*offset;
      if (!collision() && fixturesAt(w.x,w.z).every(clear) && obstacles.every(clear)) {
        found = true;
        break;
      }
    }
    if (!found) { Object.assign(w, before); w.yields++; return; }
  }
  if (collision() || distance < .00001) {
    w.blocked = (w.blocked || 0) + dt;
    Object.assign(w, before);
    w.yields++;
    return;
  }
  w.blocked = 0;
  updateBattery(w.rec,w,dt,distance);
  if (w.t === 1) {
    arrive(w.rec,w.b.id);
  }
}

// Re-mesh a pooled group only when the robot wearing it changed model, colour or size. Shared
// geometry and materials mean clearing the group frees nothing and costs nothing.
const parcel = new THREE.BoxGeometry(.28,.24,.22);
const wrapping = new THREE.MeshStandardMaterial({color:0xff9824, roughness:.55});
function meshInto(g, key) {
  const [modelId, color, scaleText] = key.split('|');
  g.clear();
  buildFleetMesh(g, modelId, color, key.endsWith('|near'));
  if (key.includes('|parcel')) {
    const load = new THREE.Mesh(parcel,wrapping);
    load.position.set(0,.45,modelId === 'hauler' ? -.34 : -.25);
    g.add(load);
  }
  g.scale.setScalar(Number(scaleText) || 1);
  g.userData.key = key;
}

// Roster changes come through here: existing walkers keep their position and pick up the new
// model/colour/size/speed, new records get a walker, removed ones give theirs back.
export function syncCrowd() {
  if (!group) return;
  fixturesAt = fixtureIndex(world.fixtures);
  const next = new Map();
  // Reserve existing positions before allocating any newly deployed walkers.
  const occupied = world.robots.map(rec => walkers.get(rec.id)).filter(Boolean);
  for (const rec of world.robots) {
    jobFor(rec);
    const prev = walkers.get(rec.id);
    if (prev) {
      prev.rec = rec;
      prev.key = keyOf(rec);
      prev.speed = rec.speed || 1.5;
      prev.radius = robotRadius(rec);
      next.set(rec.id, prev);
    } else {
      const w = makeWalker(rec, occupied);
      occupied.push(w);
      next.set(w.id, w);
    }
  }
  for (const w of walkers.values()) {
    if (next.has(w.id) || !w.mesh) continue;
    w.mesh.visible = false;
    w.mesh.userData.robotId = null;
    w.mesh = null;
  }
  walkers = next;
}

function assignMeshes(cam, now) {
  for (const g of pool) g.visible = false;
  order.length = 0;
  for (const w of walkers.values()) {
    w.mesh = null;
    order.push(w);
  }
  camX = cam.position.x;
  camZ = cam.position.z;
  order.sort((p, q) => dist2(p) - dist2(q));

  let visible = 0;
  const n = Math.min(CROWD_MAX, order.length);
  for (let i = 0; i < n; i++) {
    const w = order[i];
    const g = pool[i];
    const job = w.rec.job;
    const carrying = job.delivery && job.phase === 'travel';
    const key = w.key + (carrying ? '|parcel' : '') + (dist2(w) < 28 ** 2 ? '|near' : '');
    if (g.userData.key !== key) meshInto(g, key);
    g.userData.robotId = w.id;
    g.position.set(w.x, STAND_Y, w.z);
    g.rotation.y = w.rot;
    g.visible = true;
    w.mesh = g;
    visible++;
  }
  return visible;
}

export function addChargingPads(scene, pads) {
  const pad = new THREE.RingGeometry(1.65,1.85,48).rotateX(-Math.PI/2);
  const neon = new THREE.MeshBasicMaterial({color:0x2cf5bd});
  const bolt = new THREE.Shape();
  bolt.moveTo(.2,1);
  for (const [x,y] of [[-.58,-.1],[-.08,-.1],[-.25,-1],[.58,.13],[.09,.13]]) bolt.lineTo(x,y);
  const symbol = new THREE.ShapeGeometry(bolt).rotateX(-Math.PI/2);
  for (const [id,label] of Object.entries(pads)) {
    const node = graphNode(id);
    chargers[id] = label;
    const station = new THREE.Mesh(pad,neon);
    station.name = label+' charging station';
    station.add(new THREE.Mesh(symbol,neon));
    station.position.set(node.x,.14,node.z);
    scene.add(station);
  }
}

export function addIslandChargers(scene, island) {
  const pads = { ['s:' + island.id + ':in']: island.name };
  if (!chargers.br2) pads.br2 = 'South pier';
  addChargingPads(scene, pads);
}

// Added straight to the scene and never to world.groups: a robot must not be pickable as a
// building, or clicking one on the street would walk the camera into its home.
export function initCrowd(scene) {
  addChargingPads(scene, stations);
  group = new THREE.Group();
  group.name = 'crowd';
  for (let i = 0; i < CROWD_MAX; i++) {
    const g = new THREE.Group();
    g.visible = false;
    group.add(g);
    pool.push(g);
  }
  scene.add(group);
  syncCrowd();
  return group;
}

export function streetTraffic() {
  return walkers.values();
}

let lastSave = 0;
export function updateCrowd(dt, now, cam, driver, vehicles = []) {
  if (now - lastSave > 10000) {
    persistRoster();
    lastSave = now;
  }
  if (!group) return;
  const previous = economy.elapsed;
  tickEconomy(dt);
  if ((surveyTime += dt) >= 3) {
    const queues = vehicles.length ? transit.fleet.filter(v => v.reason === 'Queue')
      .map(v => 'g' + (Math.round(v.s * 16 / loop) % 16)) : [];
    survey(walkers.values(), queues);
    surveyTime = 0;
  }
  const all = [...walkers.values()];
  const obstacles = [...vehicles];
  if (driver) {
    obstacles.push({ ...driver.robot.position, radius: .35 }, { ...driver.box.position, radius: .5 });
  }
  for (const w of all) step(w, dt, all, obstacles);
  if (Math.floor(previous * 2) !== Math.floor(economy.elapsed * 2)) meetNearby(all);
  assignMeshes(cam, now);
}

// where a robot that is not standing inside a room currently is, for the UI's live readout
export function crowdRobotPos(id) {
  const w = walkers.get(id);
  return w ? { x: w.x, z: w.z } : null;
}

// Camera consumers need the simulated walker even when it is outside the limited mesh pool.
export function crowdRobotView(id) {
  const w = walkers.get(id);
  return w ? { x: w.x, y: STAND_Y, z: w.z, rot: w.rot } : null;
}

export function crowdStats() {
  const sample = [];
  let i = 0;
  for (const w of walkers.values()) {
    if (i++ >= 4) break;
    sample.push([Math.round(w.x * 100) / 100, Math.round(w.z * 100) / 100]);
  }
  const all = [...walkers.values()];
  let minClearance = Infinity;
  let yields = 0;
  for (let p = 0; p < all.length; p++) {
    yields += all[p].yields;
    for (let q = p + 1; q < all.length; q++) {
      minClearance = Math.min(
        minClearance,
        Math.hypot(all[p].x - all[q].x, all[p].z - all[q].z) - all[p].radius - all[q].radius
      );
    }
  }
  return {
    total: walkers.size,
    visible: pool.reduce((n, g) => n + (g.visible ? 1 : 0), 0),
    meshes: pool.length,
    inWorldGroups: group ? world.groups.includes(group) : null,
    yields,
    minClearance: Number.isFinite(minClearance) ? minClearance : null,
    sample,
  };
}

export function pickCrowdRobot(raycaster) {
  if (!group) return null;
  const targets = pool.filter((g) => g.visible);
  const hits = raycaster.intersectObjects(targets, true);
  if (!hits.length) return null;
  let o = hits[0].object;
  while (o && !o.userData.robotId) o = o.parent;
  return o ? o.userData.robotId : null;
}
