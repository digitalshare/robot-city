import assert from 'node:assert/strict';
import test, { beforeEach } from 'node:test';
import { world } from '../src/town/world.js';
import { economy, restoreEconomy } from '../src/town/economy.js';
import { reportDamage, restored } from '../src/town/management.js';
import { arrive, dispatch, jobFor, updateBattery } from '../src/town/jobs.js';
import { persistRoster, restoreRoster } from '../src/town/robots.js';
import { chatWithRobot } from '../src/ai/robotAgent.js';
import { goal, highlight, mind, mood, restoreMind } from '../src/town/intelligence.js';
import { chooseVisit, meetNearby, personality, setSocietyTime, societyReport } from '../src/town/society.js';

let a, b;
function robot(trait) {
  for (let i = 1; i <= 100; i++) {
    const rec = { id: 'rb-' + i, name: trait, modelId: 'courier', home: 'warehouse',
      source: 'deploy', speed: 2, scale: 1, color: '#00aaaa' };
    if (personality(rec) === trait) return rec;
  }
  throw Error('Missing personality');
}
beforeEach(() => {
  restoreEconomy(null);
  setSocietyTime(800);
  a = robot('Explorer');
  b = robot('Neighbor');
  b.home = 'hospital';
  world.robots.splice(0, world.robots.length, a, b);
  for (const rec of world.robots) jobFor(rec).battery = 90;
});

function deliver(rec) {
  assert.ok(dispatch(rec, 'mall'));
  arrive(rec, 'b:' + rec.home);
  arrive(rec, 'b:mall');
}

test('completed visits guide exploration, interrupted visits earn no progress', () => {
  deliver(a);
  assert.equal(a.job.to, 'university');
  deliver(a);
  assert.equal(goal(a, personality(a)).current, 0);
  deliver(a);
  arrive(a, 'b:university');
  assert.equal(goal(a, personality(a)).current, 1);
  deliver(a);
  deliver(a);
  assert.equal(a.job.to, 'cafe');
  assert.match(mind(a).highlights.join(' '), /5 assignments/);
  assert.equal(mind(b).visits.university, 0);
});

test('friendship highlights outlive the journal and a friend visit advances the goal', () => {
  const walkers = world.robots.map((rec, x) => ({ id: rec.id, rec, x, z: 0 }));
  for (let i = 0; i < 20; i++) {
    economy.elapsed = 30 * i;
    meetNearby(walkers);
  }
  assert.equal(mood(b), 'Cheerful');
  assert.equal(b.social.memories.length, 12);
  assert.match(mind(b).highlights.join(' '), /Became close friends/);
  deliver(b);
  assert.equal(b.job.to, a.home);
  arrive(b, 'b:' + a.home);
  assert.equal(goal(b, 'Neighbor').current, 1);
});

test('city events change decisions and conversations without displacing manual work', () => {
  reportDamage('power');
  assert.equal(mood(a), 'Concerned');
  meetNearby(world.robots.map((rec, x) => ({ id: rec.id, rec, x, z: 0 })));
  assert.match(a.social.memories[0].text, /Grid outage/);
  deliver(a);
  assert.ok(!a.job.visit);
  assert.match(mind(a).decisions[0], /Stay on shift/);
  assert.ok(dispatch(a, 'hospital'));
  restored('power');
  assert.match(mind(b).highlights[0], /restored/);
});

test('low battery, inventory delays and paid work affect priorities', () => {
  a.job.battery = 30;
  assert.equal(mood(a), 'Tired');
  assert.equal(chooseVisit(a), null);
  assert.match(mind(a).decisions[0], /battery/);
  a.job.battery = 80;
  a.job.waiting = true;
  assert.equal(mood(a), 'Frustrated');
  a.job.contract = 'parts';
  a.wages = 20;
  assert.equal(goal(a, 'Explorer').target, 25);
  assert.equal(chooseVisit(a), null);
});

test('memory survives a roster reload, with legacy defaults and bounded storage', t => {
  let saved;
  globalThis.localStorage = { setItem: (_, data) => saved = data, getItem: () => saved };
  t.after(() => delete globalThis.localStorage);
  for (let i = 0; i < 35; i++) {
    highlight(a, 'entry ' + i);
    chooseVisit(a);
  }
  deliver(a);
  arrive(a, 'b:university');
  const before = societyReport(a).intelligence;
  assert.equal(before.highlights.length, 24);
  assert.equal(before.decisions.length, 6);
  persistRoster();
  world.robots.length = 0;
  assert.ok(restoreRoster());
  assert.deepEqual(societyReport(world.robots[0]).intelligence, before);
  assert.equal(mind(world.robots[1]).highlights.length, 0);
  assert.deepEqual(restoreMind({ highlights: [42], reunions: -1, visits: { park: -1 } }), restoreMind());
});

test('offline questions and optional agent context keep private records local', async t => {
  highlight(a, 'private memory');
  mind(a).decisions.push('private choice');
  const robot = { id: a.id, society: societyReport(a) };
  let payload;
  t.mock.method(globalThis, 'fetch', async (_, opts) => {
    payload = opts.body;
    return Response.json({ reply: 'Hello' });
  });
  for (const prompt of ['Goal', 'Mood', 'Why', 'Milestones'])
    assert.equal((await chatWithRobot(robot, prompt)).provider, 'local');
  assert.equal(payload, undefined);
  await chatWithRobot(robot, 'Hello');
  assert.match(payload, /Explore different venues/);
  assert.doesNotMatch(payload, /private|highlights|decisions/);
});

test('a low battery detour teaches only that robot to require more charge on later breaks', () => {
  deliver(a);
  a.job.battery = 25;
  updateBattery(a, { x: 0, z: 60 }, 1, 10);
  assert.equal(mind(a).breakReserve, 46);
  assert.equal(mind(b).breakReserve, 38);
  arrive(a, a.job.station);
  updateBattery(a, { x: 0, z: 60 }, 10, 0);
  arrive(a, 'b:university');
  assert.equal(mind(a).breakReserve, 46);
  a.job.battery = 42;
  deliver(a);
  deliver(a);
  assert.ok(!a.job.visit);
  assert.match(mind(a).decisions[0], /46%/);
  a.job.battery = 80;
  deliver(a);
  deliver(a);
  arrive(a, 'b:cafe');
  assert.equal(mind(a).breakReserve, 44);
});
