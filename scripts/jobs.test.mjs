import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { rng, graphNode } from '../src/town/data.js';
import { world } from '../src/town/world.js';
import { buildProps } from '../src/town/props.js';
import { buildVegetation } from '../src/town/vegetation.js';
import { seedCrews, persistRoster, restoreRoster } from '../src/town/robots.js';
import { initCrowd, updateCrowd, crowdStats } from '../src/town/crowd.js';
import { arrive, dispatch, jobFor, jobReport, target, updateBattery } from '../src/town/jobs.js';
import { chatWithRobot } from '../src/ai/robotAgent.js';

test('parcel stays assigned across a low battery detour and resumes after charging', () => {
  const rec = { id: 'rb-18', modelId: 'courier', home: 'warehouse' };
  assert.equal(dispatch(rec, 'warehouse'), false);
  assert.ok(dispatch(rec, 'hospital'));
  arrive(rec, 'b:warehouse');
  const job = jobFor(rec);
  assert.equal(job.phase, 'travel');
  assert.equal(dispatch(rec, 'mall'), false);
  job.battery = 24;
  updateBattery(rec, graphNode('g4'), 1, 1);
  assert.equal(target(job), 'g4');
  arrive(rec, 'g4');
  assert.equal(job.charging, true);
  updateBattery(rec, graphNode('g4'), 8, 0);
  assert.equal(job.battery, 100);
  assert.equal(target(job), 'b:hospital');
  arrive(rec, 'b:hospital');
  assert.equal(job.completed, 1);
  assert.match(job.history[0], /Delivered to Hospital/);
});

test('status and history use only the selected shift and require no network', async (t) => {
  t.mock.method(globalThis, 'fetch', () => {
    throw new Error('unexpected network');
  });
  const rec = { id: 'rb-1', modelId: 'courier', home: 'warehouse' };
  dispatch(rec, 'hospital');
  const robot = { job: jobReport(rec) };
  assert.match((await chatWithRobot(robot, 'Status?')).reply, /Warehouse/);
  assert.match((await chatWithRobot(robot, 'history')).reply, /Hospital/);
  assert.equal(globalThis.fetch.mock.callCount(), 0);
});

test('a seeded city completes autonomous shifts without collisions and persists per-robot journals', (t) => {
  const saved = new Map();
  globalThis.localStorage = { setItem: (key, v) => saved.set(key, v), getItem: (key) => saved.get(key) };
  t.after(() => {
    delete globalThis.localStorage;
  });
  t.mock.method(Math, 'random', rng(17));
  seedCrews(world.buildings);
  const scene = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera();
  buildProps(scene);
  buildVegetation(scene);
  initCrowd(scene);
  for (let i = 0; i < 3000; i++) {
    updateCrowd(0.1, i * 100, camera);
    if (i % 100 === 0) assert.ok(crowdStats().minClearance >= 0);
  }
  assert.ok(world.robots.length >= 56);
  assert.ok(world.robots.every((r) => r.job.completed > 0));
  assert.ok(world.robots.some((r) => r.job.history.some((h) => h.startsWith('Recharged'))));
  const before = world.robots.map(jobReport);
  persistRoster();
  world.robots.length = 0;
  assert.ok(restoreRoster());
  assert.deepEqual(
    world.robots.map((r) => r.job.history),
    before.map((r) => r.history),
  );
  assert.deepEqual(
    world.robots.map((r) => r.job.completed),
    before.map((r) => r.completed),
  );
});

test('the Strands adapter passes live activity once and reads the scoped reply', async (t) => {
  const { robotAgentPlugin } = await import('./robot-agent-plugin.js');
  const { Readable } = await import('node:stream');
  const original = process.env.STRANDS_AGENT_URL;
  process.env.STRANDS_AGENT_URL = 'http://localhost:8787/chat';
  t.after(() => {
    if (original === undefined) delete process.env.STRANDS_AGENT_URL;
    else process.env.STRANDS_AGENT_URL = original;
  });
  let handler;
  robotAgentPlugin().configureServer({
    middlewares: {
      use(fn) {
        handler = fn;
      },
    },
  });
  const request = {
    robotId: 'robot:rb-1',
    robot: { id: 'rb-1', job: { status: 'Collect at Warehouse' } },
    message: 'What will you pick up?',
  };
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    calls.push(JSON.parse(opts.body));
    return Response.json({ robotId: request.robotId, reply: 'Supplies.' });
  });
  const req = Object.assign(Readable.from([Buffer.from(JSON.stringify(request))]), {
    method: 'POST',
    url: '/__robot-chat',
  });
  const result = await new Promise((resolve) =>
    handler(req, {
      setHeader() {},
      end(data) {
        resolve(JSON.parse(data));
      },
    }),
  );
  assert.equal(result.reply, 'Supplies.');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].message, request.message);
  assert.deepEqual(JSON.parse(calls[0].robot.activity), request.robot.job);
});
