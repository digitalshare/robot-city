import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { world } from '../src/town/world.js';
import { economy, restoreEconomy } from '../src/town/economy.js';
import { arrive, dispatch, jobFor, target, requestCharge } from '../src/town/jobs.js';
import { restoreRoster, persistRoster, removeRobot } from '../src/town/robots.js';
import {
  chooseVisit,
  meetNearby,
  noteReply,
  restoreSocial,
  setSocietyTime,
  societyReport,
} from '../src/town/society.js';
import { chatWithRobot } from '../src/ai/robotAgent.js';

let a, b, walkers;
beforeEach(() => {
  restoreEconomy(null);
  setSocietyTime(1100);
  const robot = (id, name, home) => ({
    id,
    name,
    home,
    agentKey: 'robot:' + id,
    modelId: 'courier',
    source: 'deploy',
    speed: 2,
    scale: 1,
    color: '#00aaaa',
  });
  a = robot('rb-1', 'Iris', 'warehouse');
  b = robot('rb-2', 'Pip', 'hospital');
  world.robots.splice(0, world.robots.length, a, b);
  walkers = world.robots.map((rec, i) => ({ rec, id: rec.id, x: i * 2, z: 0 }));
});
function befriend() {
  meetNearby(walkers, 0);
  meetNearby(walkers, 30);
  economy.elapsed = 30;
}
test('nearby robots share a conversation with cooldowns and form reciprocal ties', () => {
  walkers[1].z = 10;
  meetNearby(walkers, 0);
  assert.equal(societyReport(a).relationships.length, 0);
  walkers[1].z = 0;
  befriend();
  meetNearby(walkers, 31);
  assert.equal(societyReport(a).relationships[0].count, 2);
  assert.equal(societyReport(b).relationships[0].level, 'Friend');
  assert.deepEqual(societyReport(a).memories, societyReport(b).memories);
  for (let i = 2; i < 18; i++) meetNearby(walkers, i * 30);
  assert.equal(societyReport(a).memories.length, 12);
  assert.equal(societyReport(a).relationships[0].level, 'Close friend');
  removeRobot(b.id);
  assert.equal(societyReport(a).relationships.length, 0);
});
test('evening visits use a friend’s home, pay nothing and resume work', () => {
  befriend();
  assert.ok(dispatch(a, 'mall'));
  arrive(a, 'b:warehouse');
  arrive(a, 'b:mall');
  const balance = economy.credits;
  assert.ok(a.job.visit);
  assert.equal(target(a.job), 'b:hospital');
  arrive(a, 'b:hospital');
  assert.equal(economy.credits, balance);
  assert.equal(a.job.completed, 1);
  assert.equal(target(a.job), 'b:warehouse');
  assert.match(societyReport(a).memories[0].text, /Hospital/);
});
test('daily routines respect battery, cargo, work contracts and dispatch', () => {
  const job = jobFor(a);
  job.completed = 1;
  job.to = 'mall';
  setSocietyTime(500);
  assert.equal(chooseVisit(a), null);
  setSocietyTime(1380);
  assert.equal(chooseVisit(a).to, a.home);
  job.battery = 30;
  assert.equal(chooseVisit(a), null);
  job.battery = 60;
  job.cargo = 'parts';
  assert.equal(chooseVisit(a), null);
  delete job.cargo;
  job.contract = 'parts';
  assert.equal(chooseVisit(a), null);
  delete job.contract;
  Object.assign(job, { visit: true, delivery: false, to: 'park', phase: 'travel' });
  requestCharge(a, { x: 0, z: 60 });
  assert.equal(target(job), 'g0');
  assert.ok(dispatch(a, 'hospital'));
  assert.equal(job.visit, undefined);
  assert.equal(job.to, 'hospital');
  assert.equal(target(job), 'g0');
});
test('local notes and contacts survive reload, clean up stale data, and stay scoped', (t) => {
  const store = new Map();
  globalThis.localStorage = { setItem: (k, v) => store.set(k, v), getItem: (k) => store.get(k) };
  t.after(() => delete globalThis.localStorage);
  befriend();
  const before = societyReport(a);
  noteReply(a, 'remember our picnic');
  persistRoster();
  world.robots.length = 0;
  assert.ok(restoreRoster());
  const [restored, other] = world.robots;
  assert.deepEqual(societyReport(restored), before);
  assert.match(noteReply(restored, 'notes'), /picnic/);
  assert.doesNotMatch(noteReply(other, 'notes'), /picnic/);
  noteReply(restored, 'forget notes');
  assert.doesNotMatch(noteReply(restored, 'notes'), /picnic/);
  restored.social = { links: [null, { id: 'ghost', count: 5, at: 0 }], notes: [5], memories: [false] };
  restoreSocial(restored, new Set([restored.id]));
  assert.deepEqual(restored.social, { links: [], notes: [], memories: [] });
});
test('social prompts work offline and the general agent does not receive the journal', async (t) => {
  befriend();
  const robot = { id: a.id, society: societyReport(a) };
  let posted;
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    posted = JSON.parse(opts.body);
    return Response.json({ reply: 'Hello' });
  });
  for (const prompt of ['friends', 'memories', 'routine', 'personality']) {
    assert.equal((await chatWithRobot(robot, prompt)).provider, 'local');
  }
  assert.equal(posted, undefined);
  await chatWithRobot(robot, 'Hello');
  assert.equal(posted.robot.society, undefined);
  assert.ok(posted.robot.personality);
  assert.doesNotMatch(JSON.stringify(posted), /Pip/);
});
