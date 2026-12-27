import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { economy, restoreEconomy, tickEconomy, record, generationRate, settleJob } from '../src/town/economy.js';
import { discover, train, researchMeeting, restoreResearch, restoreSkills, newResearch } from '../src/town/research.js';
import { createTransit, tickTransit } from '../src/town/transit.js';
import { send, transitTime } from '../src/town/region.js';
import { arrive, jobFor, updateBattery, dispatch } from '../src/town/jobs.js';
import { setSocietyTime } from '../src/town/society.js';
import { world } from '../src/town/world.js';
import { persistRoster, restoreRoster } from '../src/town/robots.js';

let robot;
beforeEach(() => {
  restoreEconomy(null);
  setSocietyTime(500);
  robot = { id: 'rb-21', name: 'Juniper', modelId: 'courier', home: 'warehouse', source: 'deploy',
    speed: 2, scale: 1, color: '#00aaaa' };
  world.robots.splice(0, world.robots.length, robot);
  jobFor(robot).battery = 80;
});

function unlock(...keys) {
  economy.research.points = 1000;
  for (const key of keys) assert.ok(discover(economy, key));
}

test('only completed assignments grant XP, promotions increase output and specializations are distinct', () => {
  dispatch(robot, 'mall');
  economy.stock.supplies = 0;
  arrive(robot, 'b:warehouse');
  assert.equal(economy.research.points, 0);
  economy.stock.supplies = 20;
  arrive(robot, 'b:warehouse');
  assert.equal(economy.research.points, 0);
  arrive(robot, 'b:mall');
  assert.equal(robot.skills.delivery, 1);
  for (let i = 1; i < 15; i++) train(economy, robot);
  assert.equal(economy.research.points, 4 + 20 + 3);
  assert.equal(economy.research.history.length, 2);
  robot.modelId = 'scholar';
  robot.job.delivery = false;
  train(economy, robot);
  assert.equal(economy.research.points, 30);
  assert.equal(robot.skills.research, 1);
  robot.modelId = 'sentinel';
  train(economy, robot);
  assert.equal(robot.skills.inspection, 1);
});

test('research requires prerequisite and available points, spending once per unlock', () => {
  const state = economy.research;
  state.points = 89;
  assert.equal(discover(economy, 'solar'), false);
  assert.ok(discover(economy, 'battery'));
  assert.equal(discover(economy, 'battery'), false);
  assert.equal(discover(economy, 'solar'), false);
  assert.equal(state.points, 59);
  assert.equal(state.history.length, 1);
});

test('autonomous meetings select one affordable technology by city need and respect opt out', () => {
  const state = economy.research;
  state.points = 300;
  economy.power = 5;
  economy.stock.parts = 1;
  researchMeeting(economy, []);
  assert.deepEqual(state.discoveries, []);
  state.auto = true;
  assert.equal(researchMeeting(economy, []), 'battery');
  economy.power = 80;
  assert.equal(researchMeeting(economy, []), 'smart');
  economy.stock.parts = 20;
  send(economy, record, 'iron', 'parts', 'import');
  assert.equal(researchMeeting(economy, []), 'electric');
  state.points = 30;
  assert.equal(researchMeeting(economy, []), 'learning');
  assert.equal(state.points, 0);
});

test('energy research cuts movement drain and stacks with the turbine while respecting outages', () => {
  unlock('battery');
  updateBattery(robot, { x: 0, z: 0 }, 1, 100);
  assert.equal(robot.job.battery, 65.6);
  unlock('solar');
  assert.equal(generationRate(), 21);
  unlock('fusion');
  economy.upgrades.push('grid');
  assert.equal(generationRate(), 42);
  economy.incident = { site: 'power' };
  assert.equal(generationRate(), 0);
});

test('industry research conserves the reserve and stacks with the assembly annex', () => {
  unlock('smart', 'automation', 'replication');
  economy.upgrades.push('factory');
  tickEconomy(10);
  assert.deepEqual(economy.stock, { supplies: 50, parts: 35, medicine: 25 });
  assert.ok(Math.abs(economy.production - 2.4) < 1e-8);
  economy.power = 10.4;
  economy.incident = { site: 'power' };
  tickEconomy(10);
  assert.equal(economy.stock.supplies, 51);
  assert.equal(economy.power, 10);
});

test('transport advances reduce bus drain and shorten only newly dispatched freight', () => {
  const normal = createTransit(), upgraded = createTransit();
  tickTransit(normal, 1);
  unlock('electric');
  tickTransit(upgraded, 1);
  const drain = state => 75 - state.fleet[0].battery;
  assert.ok(drain(normal) > 0);
  assert.ok(Math.abs(drain(upgraded) / drain(normal) - 0.75) < 1e-8);
  unlock('logistics');
  send(economy, record, 'iron', 'parts', 'import');
  assert.equal(economy.region.iron.trip.due, 16);
  unlock('air');
  restoreEconomy(structuredClone(economy));
  assert.equal(transitTime(economy, 'iron'), 12);
  assert.equal(economy.region.iron.trip.duration, 16);
  tickEconomy(15);
  assert.equal(economy.region.iron.delivered, 0);
  tickEconomy(1);
  assert.equal(economy.region.iron.delivered, 1);
});

test('intelligence improves training, collaboration and service rewards', () => {
  unlock('learning', 'collective', 'reasoning');
  economy.research.points = 0;
  for (let i = 0; i < 5; i++) train(economy, robot);
  assert.equal(economy.research.points, 11);
  researchMeeting(economy, [robot, {}]);
  assert.equal(economy.research.points, 12);
  robot.job.delivery = false;
  settleJob(robot, 'University');
  assert.equal(economy.credits, 610);
});

test('skills, discoveries, points and history survive roster reload with legacy defaults', t => {
  let saved;
  globalThis.localStorage = { setItem: (_, value) => saved = value, getItem: () => saved };
  t.after(() => delete globalThis.localStorage);
  unlock('battery', 'solar');
  economy.research.auto = true;
  for (let i = 0; i < 5; i++) train(economy, robot);
  const before = structuredClone(economy.research);
  persistRoster();
  world.robots.length = 0;
  restoreEconomy(null);
  assert.ok(restoreRoster());
  assert.deepEqual(economy.research, before);
  assert.equal(world.robots[0].skills.delivery, 5);
  assert.deepEqual(restoreResearch(undefined, 0), newResearch());
  assert.deepEqual(restoreResearch({ points: -5, discoveries: ['fusion', null, 'bad'] }, 0), newResearch());
  assert.deepEqual(restoreSkills({ research: -1, inspection: 1.2 }), restoreSkills());
});

test('the history stays bounded without evicting the discovery timeline', () => {
  unlock('battery');
  for (let i = 0; i < 30; i++) {
    const trainee = { name: 'Robot ' + i, job: { delivery: true } };
    for (let n = 0; n < 15; n++) train(economy, trainee);
  }
  restoreEconomy(structuredClone(economy));
  const history = economy.research.history;
  assert.equal(history.length, 50);
  assert.match(history.at(-1).text, /Advanced batteries/);
  assert.match(history[0].text, /Robot 29/);
});
