import { knows } from './research.js';
import { roadConditions, weatherState } from './weather.js';
import { scenarios } from './emergencies.js';
import { BUILDINGS, RING_R } from './data.js';
import { drawCharge, economy, record } from './economy.js';
import { stations } from './jobs.js';

export const radius = RING_R + 1.5;
export const loop = 2 * Math.PI * radius;
export const ahead = (from, to) => (((to - from) % loop) + loop) % loop;
export const point = (s, r = radius) => ({ x: r * Math.sin(s / radius), z: r * Math.cos(s / radius) });
export function createTransit() {
  const stops = Object.values(stations).map((name, i) => ({ name, s: (i * loop) / 4 + 11, waiting: 3 + i }));
  const signals = stops.map((_, i) => ({ s: ((i + 0.5) * loop) / 4, phase: 'green', index: i }));
  const fleet = Array.from({ length: 10 }, (_, i) => ({
    id: 'road-' + i,
    kind: i % 5 === 0 ? 'Bus' : 'Car',
    length: i % 5 === 0 ? 6 : 3.8,
    s: ((i + 0.1) * loop) / 10,
    speed: 0,
    limit: i % 5 === 0 ? 8 : 10 + (i % 3),
    riders: 0,
    battery: 75,
    dwell: 0,
    station: null,
    reason: '',
    committed: null,
  }));
  return {
    fleet,
    stops,
    signals,
    time: 0,
    delivered: 0,
    energy: 0,
    responses: 0,
    call: null,
    nextCall: 65,
    rescue: { id: 'rescue', kind: 'Rescue', length: 4.6, s: loop * 0.75, speed: 0 },
  };
}
export const transit = createTransit();

export function repairBlocker(state) {
  const job = economy.incident;
  if (!job) return 'No damage reported';
  if (job.position !== null) return 'Crew dispatched';
  if (state.call) return 'Van on roadside call · retry when free';
  const plan = scenarios[job.site];
  if (economy.credits < plan.credits) return 'Insufficient credits';
  if (economy.stock.parts < plan.parts) return 'Buy machine parts in Economy';
  return '';
}

export function dispatchRepair(state) {
  if (repairBlocker(state)) return false;
  const job = economy.incident;
  const plan = scenarios[job.site];
  economy.stock.parts -= plan.parts;
  record(plan.name + ' · repair · ' + plan.parts + ' parts', -plan.credits);
  job.position = state.rescue.s / loop;
  resumeRepair(state);
  return true;
}

export function resumeRepair(state) {
  const job = economy.incident;
  if (!job || job.position === null || state.call) return;
  // Stop on the inner lane alongside the damaged building.
  const [x, z] = BUILDINGS.find((b) => b.id === job.site).pos;
  const s = ahead(0, Math.atan2(x, z) * radius);
  state.rescue.s = job.position * loop;
  state.call = { target: { s, speed: 0 }, service: job.service, job };
}

export function dispatch(state) {
  if (state.call) return false;
  const target = state.fleet
    .filter((v) => v.kind === 'Car')
    .sort(
      (a, b) => Math.abs(ahead(state.rescue.s, a.s) - 100) - Math.abs(ahead(state.rescue.s, b.s) - 100),
    )[0];
  state.call = { target, service: 0 };
  return true;
}

// Distances along the centre of the outer lane. Integrate bounded acceleration
// and brake to zero using v² = 2ad, reserving one substep for reaction time.
function drive(v, limit, gap, dt, conditions, scale = 1) {
  const brake = 6 * conditions.grip,
    free = Math.max(0, gap * scale);
  const safe = Math.max(0, Math.sqrt(2 * brake * free) - brake * dt);
  const target = Math.min(limit * conditions.speed, safe);
  const next = Math.max(v.speed - brake * dt, Math.min(v.speed + 3 * conditions.grip * dt, target));
  const moved = Math.min(free, ((v.speed + next) * dt) / 2);
  v.braking = next < v.speed;
  v.speed = moved >= free ? 0 : next;
  v.travel = (v.travel || 0) + moved;
  v.s = (v.s + moved / scale) % loop;
  return moved;
}
function emergency(state, dt, blockers, conditions) {
  const { rescue, call } = state;
  if (!call) return;
  const gap = ahead(rescue.s, call.target.s);
  const limit = obstacleDistance(rescue, blockers, radius - 3);
  if (call.target.speed === 0 && gap < 0.12) {
    rescue.speed = 0;
    call.service += dt;
    if (call.job) call.job.service = call.service;
    const plan = call.job && scenarios[call.job.site];
    if (call.service >= (plan ? plan.seconds : 4)) {
      if (plan) {
        economy.incident = null;
        record(plan.name + ' · service restored');
      } else state.responses++;
      state.call = null;
      state.nextCall = state.time + 65;
    }
  } else drive(rescue, 16, Math.min(limit, gap), dt, conditions, (radius - 3) / radius);
}
function obstacleDistance(v, blockers, r) {
  let gap = Infinity;
  for (const b of blockers) {
    if (Math.abs(Math.hypot(b.x, b.z) - r) > 1.45) continue;
    const d = ahead(v.s, Math.atan2(b.x, b.z) * radius);
    if (d < 30) gap = Math.min(gap, d - v.length / 2 - 1);
  }
  return gap;
}
function advance(state, dt, blockers, adaptive, conditions) {
  const before = state.time;
  state.time += dt;
  if (state.time >= state.nextCall && !state.call) dispatch(state);
  for (const stop of state.stops) {
    if (Math.floor(before / 5) !== Math.floor(state.time / 5)) stop.waiting = Math.min(24, stop.waiting + 1);
  }
  for (const light of state.signals) {
    const t = (state.time + light.index * 4) % 18;
    const priority =
      state.call &&
      ahead(state.rescue.s, light.s) < 32 &&
      ahead(state.rescue.s, light.s) < ahead(state.rescue.s, state.call.target.s);
    const queue = adaptive && state.fleet.filter((v) => ahead(v.s, light.s) < 30 && v.speed < 2).length >= 2;
    light.phase = priority || t < 10 || (queue && t > 15) ? 'green' : t < 12 ? 'amber' : 'red';
  }
  for (const [i, v] of state.fleet.entries()) {
    const leader = state.fleet[(i + 1) % state.fleet.length];
    let gap = ahead(v.s, leader.s) - (v.length + leader.length) / 2 - 1.3;
    let reason = 'Queue';
    const constrain = (d, why) => {
      if (d < gap) {
        gap = d;
        reason = why;
      }
    };
    constrain(obstacleDistance(v, blockers, radius), 'Crossing');
    for (const light of state.signals) {
      const d = ahead(v.s, light.s) - v.length / 2 - 1;
      if (v.committed === light && d > loop / 2) v.committed = null;
      if (light.phase === 'green' || d < 0 || d > 35 || v.committed === light) continue;
      if (d < (v.speed * v.speed) / (12 * conditions.grip) - 0.01) {
        v.committed = light;
        continue;
      }
      constrain(d, 'Signal');
    }
    const bus = v.kind === 'Bus';
    const stop = state.stops.find((s) => ahead(v.s, s.s) < 35);
    if (bus && stop && v.station !== stop) constrain(ahead(v.s, stop.s), 'Platform');
    if (v.station && ahead(v.station.s, v.s) > 4) v.station = null;
    if (v.dwell > 0 || v.holdForCharge) {
      v.dwell = Math.max(0, v.dwell - dt);
      const charge = drawCharge(Math.min(12 * dt, 100 - v.battery));
      v.battery += charge;
      state.energy += charge / 100;
      v.holdForCharge = v.battery < 14;
      constrain(0, v.dwell > 0 ? 'Boarding' : 'Charging');
    }
    if (state.call?.target === v) constrain((v.speed * v.speed) / (12 * conditions.grip), 'Emergency');

    const moved = drive(v, v.limit, gap, dt, conditions);
    v.reason = v.speed < 0.5 && gap < 1 ? reason : '';
    if (bus) {
      v.battery = Math.max(0, v.battery - moved * (knows(economy, 'electric') ? 0.09 : 0.12));
      if (stop && v.station !== stop && ahead(v.s, stop.s) < 0.05 && reason === 'Platform') {
        v.s = stop.s;
        v.speed = 0;
        v.station = stop;
        v.dwell = 3;
        state.delivered += v.riders;
        v.riders = Math.min(12, stop.waiting);
        stop.waiting -= v.riders;
      }
    }
  }
  emergency(state, dt, blockers, conditions);
  if (state.call?.job) state.call.job.position = state.rescue.s / loop;
}
export function tickTransit(state, dt, blockers = [], adaptive = false, weather = weatherState) {
  const conditions = roadConditions(weather);
  if (!Number.isFinite(dt)) return;
  while (dt > 1e-9) {
    const step = Math.min(dt, 0.025);
    advance(state, step, blockers, adaptive, conditions);
    dt -= step;
  }
}
export function vehicleBodies(state) {
  return [...state.fleet, state.rescue].flatMap((v) => {
    const r = v === state.rescue ? radius - 3 : radius;
    const count = Math.ceil(v.length);
    return Array.from({ length: count }, (_, i) => ({
      id: v.id + '-' + i,
      radius: 0.96,
      ...point(v.s + (i / (count - 1) - 0.5) * (v.length - 1.8), r),
    }));
  });
}
