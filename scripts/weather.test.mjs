import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createWeather, updateWeather, roadConditions } from '../src/town/weather.js';
import { createTransit, tickTransit, ahead } from '../src/town/transit.js';
import { initWetRoads } from '../src/town/wet-roads.js';
import { notify } from '../src/town/world.js';

function run(w, mode, seconds) {
  for (let i = 0; i < seconds * 20; i++) updateWeather(w, mode, 0.05, 0);
}

test('storm turns on daytime lights and roads retain water after rain clears', () => {
  const w = createWeather();
  run(w, 'storm', 12);
  assert.equal(w.strike, 1);
  assert.ok(w.light > 0.99 && w.wet > 0.95);
  assert.ok(roadConditions(w).grip < 0.63);
  run(w, 'clear', 3);
  assert.ok(w.rain < 0.01 && w.wet > 0.75);
  assert.equal(w.flash, 0);
  run(w, 'clear', 100);
  assert.ok(w.wet < 0.01);
  updateWeather(w, 'clear', 0.05, 1);
  assert.equal(w.light, 1);
});

test('automatic forecast changes gradually and yields to a manual setting', () => {
  const w = createWeather();
  run(w, 'auto', 44);
  assert.equal(w.condition, 'clear');
  run(w, 'auto', 2);
  assert.ok(w.fog > 0 && w.fog < 0.5);
  run(w, 'auto', 95);
  assert.equal(w.condition, 'storm');
  assert.ok(w.strike > 0);
  run(w, 'mist', 4);
  assert.equal(w.condition, 'mist');
  assert.ok(w.light > 0.8 && w.rain < 0.01);
});

test('emergency stops require more space on wet roads at the same initial speed', () => {
  function distance(wet) {
    const s = createTransit(),
      v = s.fleet[1];
    v.speed = 8;
    s.call = { target: v, service: 0 };
    tickTransit(s, 3, [], false, { wet, fog: 0 });
    assert.equal(v.speed, 0);
    return v.travel;
  }
  const dry = distance(0),
    storm = distance(1);
  assert.ok(Math.abs(dry - 64 / 12) < 0.1);
  assert.ok(Math.abs(storm - 64 / 7.2) < 0.1);
});

test('ring traffic maintains clearance and service through a full weather cycle', () => {
  const s = createTransit(),
    w = createWeather();
  for (let i = 0; i < 5400; i++) {
    updateWeather(w, 'auto', 0.05, 0);
    tickTransit(s, 0.05, [], true, w);
    s.fleet.forEach((v, j) => {
      const next = s.fleet[(j + 1) % s.fleet.length];
      assert.ok(ahead(v.s, next.s) > (v.length + next.length) / 2 + 1.2);
    });
  }
  assert.ok(s.responses >= 2 && s.delivered > 100);
});

test('reflection follows new paving, skips grass and turns off above the city', () => {
  const scene = new THREE.Scene(),
    road = new THREE.MeshStandardMaterial();
  const update = initWetRoads(scene, road);
  const camera = new THREE.PerspectiveCamera();
  const tile = new THREE.Mesh(new THREE.PlaneGeometry(4, 6), road);
  tile.rotation.x = -Math.PI / 2;
  scene.add(tile, new THREE.Mesh(new THREE.PlaneGeometry(80, 80)));
  update(1, camera);
  const mirror = scene.children.find((o) => o.isReflector);
  assert.equal(mirror.geometry.attributes.position.count, 6);
  scene.add(tile.clone());
  notify();
  update(1, camera);
  assert.equal(mirror.geometry.attributes.position.count, 12);
  camera.position.y = 120;
  update(1, camera);
  assert.equal(mirror.visible, false);
  mirror.dispose();
});
