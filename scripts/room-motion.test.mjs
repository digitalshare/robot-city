import test from 'node:test';
import assert from 'node:assert/strict';
import { roomTerrain, spawn, input, step } from './room-motion.js';
import { BUILDINGS, graphNode } from '../src/town/data.js';
import { generateIslands } from '../src/town/frontier.js';

test('all twelve players spawn on land with distinct locations and colors', () => {
  const inside = roomTerrain(123);
  const players = new Map();
  for (let i = 0; i < 12; i++) {
    const p = spawn(players, String(i));
    assert.ok(inside(p.x, p.z));
    players.set(i, p);
  }
  assert.equal(new Set([...players.values()].map(p => p.color)).size, 12);
  assert.equal(new Set([...players.values()].map(p => [p.x, p.z].join())).size, 12);
});

test('streets exclude buildings and open water but include the pier and bridges', () => {
  const inside = roomTerrain(123);
  for (const b of BUILDINGS) assert.ok(!inside(...b.pos));
  assert.ok(!inside(500, 500));
  assert.ok(inside(0, 125));
  const pier = graphNode('br2');
  for (const { offset: [x, z] } of generateIslands(123))
    assert.ok(inside(x / 2, (z + pier.z) / 2));
});

test('driving has a speed limit, stops after input loss and cannot cross another player', () => {
  const players = new Map();
  const p = spawn(players, 'Ada');
  players.set('Ada', p);
  const drive = { turn: 0, throttle: 1, drive: true };
  const inside = () => true;
  for (let i = 0; i < 60; i++) {
    input(p, drive, i * 50);
    step(players, inside, i * 50);
  }
  assert.equal(p.speed, 18);
  for (let i = 60; i < 100; i++) step(players, inside, i * 50);
  assert.equal(p.speed, 0);
  const b = { ...spawn(players, 'Bo'), x: p.x, z: p.z - 2 };
  players.set('Bo', b);
  input(p, { ...drive, drive: false }, 5000);
  step(players, inside, 5000);
  assert.equal(p.z, b.z + 2);
  assert.equal(p.speed, 0);
});

test('south pier construction lots block entry while the approach remains open', () => {
  const inside = roomTerrain(123);
  assert.ok(!inside(-10, 70));
  assert.ok(!inside(10, 70));
  assert.ok(inside(0, 70));
});
