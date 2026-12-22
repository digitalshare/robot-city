import { graphNeighbors } from './data.js';
import { nextHop } from './jobs.js';

export const traffic = { busy: 0, diversions: 0 };
const load = new Map();
export function survey(walkers, queues = []) {
  load.clear();
  for (const w of walkers) {
    const id = w.b.id;
    if (!id.startsWith('b:')) load.set(id, (load.get(id) || 0) + (w.blocked > 0.5 ? 3 : 1));
  }
  for (const id of queues) load.set(id, (load.get(id) || 0) + 2);
  traffic.busy = [...load.values()].filter((n) => n >= 3).length;
}

// Keep every turn one hop closer to the goal, even if the survey changes mid-trip.
// Among shortest routes, prefer the one with the lowest cumulative junction load.
export function route(from, to, enabled) {
  const normal = nextHop(from, to);
  if (!enabled || !normal || from === to || !traffic.busy || graphNeighbors(from).length < 2) return normal;
  const distance = new Map([[to, 0]]),
    cost = new Map([[to, 0]]);
  const queue = [to];
  for (const id of queue) {
    if (id === from) break;
    const depth = distance.get(id) + 1;
    for (const n of graphNeighbors(id)) {
      if (!distance.has(n)) {
        distance.set(n, depth);
        queue.push(n);
      }
      if (distance.get(n) === depth)
        cost.set(n, Math.min(cost.get(n) ?? Infinity, cost.get(id) + (load.get(n) || 0)));
    }
  }
  let best = normal;
  for (const id of graphNeighbors(from)) {
    if (distance.get(id) === distance.get(from) - 1 && cost.get(id) < cost.get(best)) best = id;
  }
  if (best !== normal) traffic.diversions++;
  return best;
}
