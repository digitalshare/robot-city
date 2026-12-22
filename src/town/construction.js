import * as THREE from 'three';
import { M, add, box, cyl, buildBuilding } from './buildings.js';
import { graphNode, sectorPointAt, sectorBuildingDef, SECTOR_SPOKE_NODES } from './data.js';
import { buildSectorLand } from './terrain.js';
import { world, disposeGroup } from './world.js';
import { nextSector, development, progress } from './development.js';
import { economy } from './economy.js';

const clamp = (t) => Math.max(0, Math.min(1, t));
export function projectLocation(key) {
  if (key === 'district') return nextSector()?.offset;
  return world.buildings.find((b) => b.id === (key === 'grid' ? 'power' : 'factory')).pos;
}

// The temporary roadbed is visual only. Routing and driving become available
// together when buildSectorRoads installs the finished roads and junctions.
function roadbed(rig, sector) {
  const [x, z] = sector.offset;
  const gravel = M(0xc6ac87),
    asphalt = M(0x6b7685),
    edging = M(0xe6d4b0);
  const lane = (a, b, width) => {
    const dx = b.x - a.x,
      dz = b.z - a.z;
    add(
      rig,
      box(width, 0.04, Math.hypot(dx, dz)),
      gravel,
      (a.x + b.x) / 2,
      0.05,
      (a.z + b.z) / 2,
      0,
      Math.atan2(dx, dz),
      0,
    );
  };
  const at = (k, r) => sectorPointAt(sector, k, r);
  lane(graphNode(sector.anchor), at(0, sector.ring), 7);
  for (const k of SECTOR_SPOKE_NODES) lane(at(k, sector.round), at(k, sector.ring), 6);
  for (const b of sector.buildings) {
    const p = at(b.k, b.lr);
    lane(at(b.k, sector.ring), p, 4);
    add(rig, box(b.footprint * 1.8, 0.05, b.footprint * 1.8), edging, p.x, 0.05, p.z);
  }
  function ring(r, width, y, material) {
    const geo = new THREE.RingGeometry(r - width / 2, r + width / 2, 96);
    add(rig, geo, material, x, y, z, -Math.PI / 2);
    return geo;
  }
  ring(sector.round - 3, 6, 0.08, gravel);
  ring(sector.ring, 8, 0.08, edging);
  const paved = ring(sector.ring, 6, 0.09, asphalt);
  return (t) => paved.setDrawRange(0, 6 * Math.floor(96 * clamp((t - 0.12) / 0.74)));
}

function tower(container, x, z, height) {
  const yellow = M(0xffad29),
    steel = M(0x283747),
    white = M(0xe4eeee);
  const base = new THREE.Group();
  base.position.set(x, 0, z);
  container.add(base);
  add(base, box(3, 0.6, 3), steel, 0, 0.3, 0);
  for (const i of [-1, 1]) {
    add(base, box(0.23, height, 0.5), yellow, 0.65 * i, height / 2, 0);
  }
  for (let i = 0; i < height - 1; i += 2)
    add(base, box(0.14, 2.4, 0.18), yellow, 0, i + 1, 0, 0, 0, i % 4 ? 0.58 : -0.58);
  const arm = new THREE.Group();
  base.add(arm);
  arm.position.y = height;
  add(arm, box(19, 0.45, 0.64), yellow, 5, 0, 0);
  add(arm, box(3, 1.4, 1.3), steel, -3.1, -0.6, 0);
  add(arm, box(1.7, 1.4, 1.4), white, 1.1, -0.8, 0);
  add(arm, box(1.8, 0.8, 1.45), steel, 1.1, -0.7, 0);
  add(arm, box(0.25, 3, 0.25), yellow, 0, 1.5, 0);
  add(arm, box(14, 0.09, 0.09), steel, 6.8, 1.58, 0, 0, 0, -0.2);
  const cable = add(arm, cyl(0.055, 0.055, 1, 6), steel);
  const pallet = add(arm, box(2.6, 0.7, 1.6), yellow);
  return (t) => {
    const swing = (1 - Math.cos(t * Math.PI * 6)) / 2;
    arm.rotation.y = 0.65 + 1.6 * swing;
    const drop = 2 + (height - 6) * (0.5 + 0.5 * Math.cos(t * Math.PI * 12)) * (1 - 0.55 * t);
    cable.position.set(7 + 5 * swing, -drop / 2, 0);
    cable.scale.y = drop;
    pallet.position.set(cable.position.x, -drop, 0);
  };
}

function upgrade(scene, key) {
  const group = new THREE.Group();
  const [x, z] = projectLocation(key);
  group.position.set(x, 0, z);
  scene.add(group);
  const steel = M(0x24415d),
    white = M(0xe7f3f5),
    blue = M(0x24bcae);
  if (key === 'grid') {
    add(group, cyl(0.27, 0.58, 8), white, 0, 13.5, 0);
    add(group, box(1.4, 1.3, 2.8), steel, 0, 17.5, -0.45);
    const hub = new THREE.Group();
    hub.position.set(0, 17.5, 1.14);
    group.add(hub);
    add(hub, cyl(0.55, 0.55, 0.7), blue, 0, 0, 0, Math.PI / 2);
    for (let i = 0; i < 3; i++) {
      const a = (i * 2 * Math.PI) / 3;
      add(hub, cyl(0.11, 0.41, 5, 5), white, -Math.sin(a) * 2.8, Math.cos(a) * 2.8, 0, 0, 0, a);
    }
    group.userData.rotor = hub;
  } else {
    const factory = world.byId.factory;
    group.rotation.copy(factory.rotation);
    add(group, box(7.6, 0.42, 7.6), steel, 9, 5.21, 3);
    add(group, box(7.2, 3.6, 7.2), white, 9, 7.15, 3);
    for (let i = 0; i < 5; i++) {
      add(group, box(1, 1.65, 0.14), steel, 6.4 + 1.3 * i, 7.3, 6.61);
      add(group, box(0.14, 1.65, 1), blue, 12.62, 7.3, 0.4 + 1.3 * i);
    }
    add(group, box(7.6, 0.44, 7.6), blue, 9, 9.15, 3);
    for (const offset of [-1.6, 1.6]) add(group, box(2.6, 0.68, 4.8), steel, 9 + offset, 9.7, 3);
  }
  return group;
}

// Lower each prefab section into place, bottom to top. Finished meshes become
// the actual neighborhood when the transport graph and staffing go live.
function assemble(group) {
  const sections = group.children
    .map((child) => ({ child, base: child.position.y, bottom: new THREE.Box3().setFromObject(child).min.y }))
    .sort((a, b) => a.bottom - b.bottom);
  return (t) =>
    sections.forEach(({ child, base }, i) => {
      const phase = clamp(t * 4 - (3 * i) / sections.length);
      child.visible = phase > 0;
      child.position.y = base + 4 * (1 - phase) ** 2;
    });
}
export function initConstruction(scene) {
  let active = null;
  const upgrades = new Map();
  for (const key of economy.upgrades) upgrades.set(key, upgrade(scene, key));
  function start(key) {
    const rig = new THREE.Group();
    scene.add(rig);
    const site = { rig, groups: new Map(), steps: [] };
    if (key === 'district') {
      const sector = nextSector();
      site.land = buildSectorLand(scene, sector);
      site.steps.push(roadbed(rig, sector));
      for (const [i, b] of sector.buildings.entries()) {
        const def = sectorBuildingDef(sector, b);
        const model = buildBuilding(scene, def);
        site.groups.set(def.id, model);
        const lower = assemble(model);
        const crane = tower(rig, def.pos[0] - def.footprint - 1, def.pos[1], def.labelHeight + 6);
        site.steps.push((t) => {
          crane(t);
          lower(clamp((t - 0.1 * i) / 0.7));
        });
      }
    } else {
      const [x, z] = projectLocation(key);
      const model = upgrade(scene, key);
      upgrades.set(key, model);
      site.steps.push(tower(rig, x - 7, z, key === 'grid' ? 26 : 18), assemble(model));
    }
    return site;
  }
  return {
    get site() {
      return active;
    },
    update() {
      if (development.project) {
        active ??= start(development.project.key);
        const t = progress();
        for (const step of active.steps) step(t);
      } else if (active) {
        scene.remove(active.rig);
        disposeGroup(active.rig);
        active = null;
      }
      const rotor = upgrades.get('grid')?.userData.rotor;
      if (rotor && economy.upgrades.includes('grid')) rotor.rotation.z = economy.elapsed * 0.8;
    },
  };
}
