import { train, knows } from './research.js';
import { decide, highlight, mind } from './intelligence.js';
import { chooseVisit, finishVisit } from './society.js';
import { employer, firmId } from './business.js';
import { economy, commodity, goods, loadCargo, returnCargo, settleJob, drawCharge } from './economy.js';
import { graphNeighbors, graphNode, ROAD_GRAPH } from './data.js';
import { world } from './world.js';

export const stations = { g0: 'South', g4: 'East', g8: 'North', g12: 'West' };
// The bus loop uses the four original stations. Remote pads serve robots only.
export const chargers = { ...stations };
const duties = {
  citizen: 'Supply run',
  courier: 'Parcel delivery',
  medic: 'Medical supplies',
  hauler: 'Freight delivery',
  sentinel: 'Safety inspection',
  scholar: 'Research visit',
};

// One breadth-first tree per destination. Invalidate when a sector or driveway is added.
const routes = new Map();
let graphSize = 0;
export function nextHop(from, to) {
  if (graphSize !== ROAD_GRAPH.edges.length) {
    routes.clear();
    graphSize = ROAD_GRAPH.edges.length;
  }
  if (!routes.has(to)) {
    const tree = new Map([[to, to]]);
    const queue = [to];
    for (const id of queue) {
      for (const neighbor of graphNeighbors(id)) {
        if (tree.has(neighbor)) continue;
        tree.set(neighbor, id);
        queue.push(neighbor);
      }
    }
    routes.set(to, tree);
  }
  return routes.get(to).get(from);
}

function name(id) {
  return world.buildings.find((b) => b.id === id)?.name;
}

function log(job, event) {
  job.history.unshift(event);
  job.history.length = Math.min(6, job.history.length);
}

function plan(rec, job, destination) {
  delete job.visit;
  delete job.friendVisit;
  delete job.lowOnVisit;
  returnCargo(job);
  job.waiting = false;
  const options = world.buildings.filter((b) => b.id !== rec.home && graphNode('b:' + b.id));
  const seed = Number(rec.id.split('-').pop()) || 0;
  job.from = rec.home;
  job.model = rec.modelId;
  job.contract = employer(rec.id)?.key;
  if (job.contract) destination = firmId(job.contract);
  job.to = destination || options[(seed + job.completed) % options.length]?.id;
  job.duty = destination ? 'Parcel delivery' : duties[rec.modelId];
  if (job.contract) job.duty = 'Paid delivery';
  job.delivery = !!destination || !['sentinel', 'scholar'].includes(rec.modelId);
  job.phase = job.delivery ? 'pickup' : 'travel';
}

export function jobFor(rec) {
  if (!rec.job) {
    const seed = Number(rec.id.split('-').pop()) || 0;
    rec.job = { battery: 40 + ((seed * 17) % 61), completed: 0, history: [], station: null, charging: false };
  }
  const job = rec.job;
  if ((job.station && !Object.hasOwn(chargers, job.station)) || (!job.station && job.charging)) {
    job.station = null;
    job.charging = false;
  }
  if (
    job.contract !== employer(rec.id)?.key ||
    (!job.delivery && job.model !== rec.modelId) ||
    !name(job.to) ||
    job.from !== rec.home ||
    !['pickup', 'travel'].includes(job.phase)
  ) {
    plan(rec, job);
  }
  return job;
}

export function dispatch(rec, destination) {
  if (employer(rec.id)) return false;
  if (destination === rec.home || !name(destination) || !graphNode('b:' + destination)) return false;
  const job = jobFor(rec);
  if (job.delivery && job.phase === 'travel') return false;
  plan(rec, job, destination);
  log(job, 'Assigned delivery to ' + name(destination));
  return true;
}

export function requestCharge(rec, position) {
  const job = jobFor(rec);
  if (job.station) return;
  const distance = (id) => Math.hypot(graphNode(id).x - position.x, graphNode(id).z - position.z);
  job.waiting = false;
  job.station = Object.keys(chargers).sort((a, b) => distance(a) - distance(b))[0];
  log(job, 'Routing to ' + chargers[job.station] + ' charger');
}

export function target(job) {
  return job.station || 'b:' + (job.phase === 'pickup' ? job.from : job.to);
}

// Only commit an arrival after the traffic system accepts the move.
export function arrive(rec, node) {
  const job = jobFor(rec);
  if (target(job) !== node) return;
  if (job.station) {
    job.charging = true;
  } else if (job.phase === 'pickup') {
    job.waiting = !loadCargo(job);
    if (job.waiting) return;
    job.phase = 'travel';
    log(job, 'Collected at ' + name(job.from));
  } else if (job.visit) {
    finishVisit(rec);
    plan(rec, job);
  } else {
    settleJob(rec, name(job.to));
    job.completed++;
    train(economy, rec);
    if (job.completed % 5 === 0) highlight(rec, 'Completed ' + job.completed + ' assignments');
    if (job.contract && rec.wages && rec.wages % 25 === 0) highlight(rec, 'Earned ' + rec.wages + ' cr in wages');
    log(job, (job.delivery ? 'Delivered to ' : job.duty + ' at ') + name(job.to));
    const visit = chooseVisit(rec);
    if (visit) {
      Object.assign(job, { visit: true, friendVisit: !!visit.friend, duty: visit.reason, to: visit.to, phase: 'travel', delivery: false });
    } else plan(rec, job);
  }
}

export function updateBattery(rec, position, dt, distance) {
  const job = jobFor(rec);
  if (job.charging) {
    job.battery = Math.min(100, job.battery + drawCharge(Math.min(100 - job.battery, dt * 10)));
    if (job.battery >= 100) {
      log(job, 'Recharged at ' + chargers[job.station]);
      job.station = null;
      job.charging = false;
    }
  } else {
    // Keep enough reserve for the longest cross-sector trip to a charger.
    const drain = (job.station ? 0.035 : 0.18) * (knows(economy, 'battery') ? 0.8 : 1);
    job.battery = Math.max(0, job.battery - distance * drain);
    if (job.battery <= 24 && !job.station) {
      if (job.visit && !job.lowOnVisit) {
        job.lowOnVisit = true;
        const state = mind(rec);
        state.breakReserve = Math.min(70, state.breakReserve + 8);
        decide(rec, 'Needed a charger on a break. Next break needs ' + state.breakReserve + '% battery.');
      }
      requestCharge(rec, position);
    }
  }
}

export function jobReport(rec) {
  const job = jobFor(rec);
  const action =
    job.phase === 'pickup'
      ? 'Collect at ' + name(job.from)
      : (job.delivery ? 'Deliver to ' : 'Visit ') + name(job.to);
  const item = job.delivery ? goods[job.cargo || job.contract || commodity(job.model)].label : null;
  const status = job.waiting
    ? 'Waiting for ' + item
    : job.station
      ? (job.charging ? 'Charging at ' : 'Heading to ') + chargers[job.station] + ' station'
      : action;
  return {
    item,
    employer: job.contract ? name(job.to) : null,
    destinationId: job.to,
    wages: rec.wages || 0,
    duty: job.duty,
    status,
    pickup: job.phase === 'pickup',
    destination: name(job.to),
    next: action,
    battery: Math.round(job.battery),
    charging: !!job.station,
    carrying: job.delivery && job.phase === 'travel',
    completed: job.completed,
    history: [...job.history],
  };
}
