import { transit, vehicleBodies } from './transit.js';
import { streetTraffic } from './crowd.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import citizenUrl from '../assets/Citizen.glb?url';
import { world, reach, subscribe } from './world.js';
import { createDrivePhysics } from './drive-physics.js';

let asset;
export async function loadDriver() {
  asset ??= new GLTFLoader().loadAsync(citizenUrl).catch((error) => {
    asset = null;
    throw error;
  });
  const robot = (await asset).scene.clone();
  const wheels = [];
  robot.traverse((part) => {
    if (part.isMesh) part.castShadow = part.receiveShadow = true;
    if (part.name.startsWith('Wheel') && part.isGroup) wheels.push(part);
  });
  const physics = await createDrivePhysics(world.buildings, reach());
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(0.7, 0.7, 0.7),
    new THREE.MeshStandardMaterial({ color: 0xf89a36, roughness: 0.55 }),
  );
  box.castShadow = box.receiveShadow = true;
  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.705, 0.705),
    new THREE.MeshStandardMaterial({ color: 0x293543 }),
  );
  box.add(stripe);
  const unsubscribe = subscribe(physics.sync);
  function update(dt, keys, camera) {
    const pressed = (a, b) => Number(keys.has(a) || keys.has(b));
    physics.syncTraffic([...streetTraffic(), ...vehicleBodies(transit)]);
    const state = physics.advance(
      dt,
      pressed('KeyW', 'ArrowUp') - pressed('KeyS', 'ArrowDown'),
      pressed('KeyA', 'ArrowLeft') - pressed('KeyD', 'ArrowRight'),
      pressed('ShiftLeft', 'ShiftRight'),
    );
    const { x, y, z, yaw, turn, distance } = state;
    robot.position.set(x, y, z);
    robot.rotation.y = yaw;
    for (const wheel of wheels) wheel.rotation.x += (distance - turn * wheel.position.x) / 0.085;
    box.position.copy(physics.cargo.translation());
    box.quaternion.copy(physics.cargo.rotation());
    const view = keys.has('KeyR') ? yaw + Math.PI : yaw;
    const dx = Math.sin(view),
      dz = Math.cos(view);
    camera.position.set(x - dx * 3.4 + dz * 0.85, y + 1.8, z - dz * 3.4 - dx * 0.85);
    camera.lookAt(x + dx * 1.4, y + 0.65, z + dz * 1.4);
    return state;
  }
  function dispose() {
    unsubscribe();
    physics.dispose();
    robot.removeFromParent();
    box.removeFromParent();
    for (const mesh of [box, stripe]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }
  return { robot, box, update, dispose };
}
