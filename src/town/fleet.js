import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { sharedPart } from './custom.js';
import { robotParts, robotTypeById } from './robots.js';

const shells = new Map();
const dark = '#253444';
const steel = '#99afc4';

// Keep the roster's part dimensions and tint. Additional fittings only appear at close range.
export function fleetParts(id, color) {
  const parts = robotParts(robotTypeById(id), color);
  function box(size, pos, color = dark, material = 'metal') {
    parts.push({ shape: 'box', size, pos, color, material });
  }
  function band(radius, height, y, color = steel) {
    parts.push({ shape: 'cylinder', size: [radius, height], pos: [0, y, 0], color, material: 'metal' });
  }
  if (id === 'sentinel') {
    for (const [x, z] of [
      [0, 0.14],
      [0.12, -0.07],
      [-0.12, -0.07],
    ]) {
      box([0.14, 0.09, 0.14], [x, 0, z]);
      box([0.114, 0.08, 0.114], [x, 0.39, z], steel);
    }
    band(0.21, 0.04, 0.82);
  } else {
    const track = { hauler: 0.35, courier: 0.12, medic: 0.17, scholar: 0.14, citizen: 0.18 }[id];
    if (track) {
      for (const sign of [-1, 1]) {
        box([0.115, 0.15, track * 1.2 + 0.18], [sign * track, 0, 0]);
        for (const z of [-track * 0.56, track * 0.56]) {
          box([0.025, 0.075, 0.08], [sign * (track + 0.06), 0.04, z], steel);
        }
      }
    }
  }
  switch (id) {
    case 'medic':
      band(0.267, 0.045, 0.17);
      band(0.285, 0.035, 0.64);
      for (const x of [-0.11, 0.11]) box([0.06, 0.038, 0.055], [x, 0.81, 0.205], '#51dcff', 'glow');
      break;
    case 'scholar':
      band(0.248, 0.05, 0.2);
      band(0.246, 0.024, 0.62);
      for (const x of [-0.07, 0.07]) box([0.125, 0.115, 0.038], [x, 0.817, 0.154]);
      break;
    case 'courier':
      box([0.32, 0.042, 0.19], [0, 0.51, -0.2]);
      box([0.052, 0.26, 0.18], [0, 0.26, -0.2], steel);
      box([0.24, 0.156, 0.05], [0, 0.66, 0.103]);
      break;
    case 'hauler':
      for (const x of [-0.49, 0.49]) {
        box([0.1, 0.052, 0.45], [x, 0.08, 0.24], steel);
        box([0.11, 0.055, 0.12], [x, 0.45, 0], '#ffad34', 'glow');
      }
      break;
    case 'citizen':
      box([0.267, 0.127, 0.031], [0, 0.756, 0.116]);
      box([0.32, 0.31, 0.06], [0, 0.285, -0.15], steel);
      for (let i = 0; i < 4; i++) box([0.2, 0.018, 0.015], [0, 0.37 + i * 0.044, -0.18]);
      break;
  }
  return parts;
}

export function buildFleetMesh(group, id, color, detailed) {
  const parts = detailed ? fleetParts(id, color) : robotParts(robotTypeById(id), color);
  for (const part of parts) {
    const built = sharedPart(part);
    if (!built) continue;
    let geometry = built.geo;
    if (detailed && part.shape === 'box') {
      const key = part.size.join(',');
      if (!shells.has(key)) {
        const shell = new RoundedBoxGeometry(...part.size, 1, Math.min(0.04, Math.min(...part.size) * 0.25));
        shell.userData.shared = true;
        shells.set(key, shell);
      }
      geometry = shells.get(key);
    }
    const mesh = new THREE.Mesh(geometry, built.mat);
    mesh.position.set(part.pos[0], part.pos[1] + built.lift, part.pos[2]);
    mesh.rotation.y = part.rot ?? 0;
    mesh.castShadow = mesh.receiveShadow = detailed;
    group.add(mesh);
  }
}
