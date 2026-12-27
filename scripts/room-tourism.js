import { buildingError, capacity, checkIn, conditions, occupied, rate, siteFor, stay, tourFor } from '../src/room-tourism.js';
import { queueLimit } from '../src/room-transit.js';
import { record } from '../src/town/economy.js';

export function tourismOrder(city, action) {
  const t = city.tourism;
  if (action.operation === 'route') {
    const route = tourFor(action.key);
    if (!t || !route || route.id === t.route || route.stops.some(id => !t.built[id])) return 'Route unavailable.';
    t.route = route.id;
    record('New itinerary · ' + route.name, 0, city);
    return;
  }
  if (action.operation === 'toggle') {
    if (!t || typeof action.enabled !== 'boolean' || action.enabled === t.enabled) return 'Invalid check-in setting.';
    t.enabled = action.enabled;
    record(t.enabled ? 'Resumed check-ins' : 'Paused check-ins', 0, city);
    return;
  }
  const site = siteFor(action.key);
  if (action.operation !== 'build' || !site) return 'Unknown waterfront site.';
  const error = buildingError(city, site);
  if (error) return error;
  city.tourism ??= { built: {}, enabled: true, route: 'rest', groups: [], served: 0, earned: 0, missed: 0 };
  city.tourism.built[site.id] = true;
  city.stock.parts -= site.parts;
  record('Opened ' + site.name, -site.cost, city);
}

function checkout(city, group) {
  const t = city.tourism;
  const rating = Math.round(group.score / group.samples);
  const route = tourFor(group.route);
  const revenue = group.count * (rate(route) + (rating >= 85 ? 2 : 0));
  t.served += group.count;
  t.earned += revenue;
  t.last = { count: group.count, route: route.id, rating, revenue, time: city.elapsed };
  record(route.name + ' · ' + group.count + ' guests checked out', revenue, city);
  if (city.transit) {
    const total = city.transit.waiting[0] + group.count;
    city.transit.lost += Math.max(0, total - queueLimit);
    city.transit.waiting[0] = Math.min(queueLimit, total);
  }
}

export function tickTourism(city) {
  const t = city.tourism;
  if (!t || city.elapsed % 10) return;
  // Free rooms before admitting new guests. Each stay has six satisfaction samples.
  while (t.groups.length && city.elapsed >= t.groups[0].start + stay) checkout(city, t.groups.shift());
  const { demand, comfort, hold } = conditions(city);
  if (city.elapsed % checkIn === 0 && t.enabled) {
    const count = hold ? 0 : Math.min(demand, capacity(t) - occupied(t), city.stock.supplies * 3);
    t.missed += demand - count;
    if (count) {
      city.stock.supplies -= Math.ceil(count / 3);
      city.power -= 0.5;
      city.production += 0.5;
      t.groups.push({ start: city.elapsed, count, route: t.route, score: 0, samples: 0 });
    }
  }
  for (const group of t.groups) {
    group.score += Math.max(0, Math.min(100, comfort + 10 * tourFor(group.route).stops.length));
    group.samples++;
  }
}
