import { knows } from './research.js';
import { goods, powerCapacity } from './goods.js';

export const partners = {
  iron: { name: 'Ironhaven', produces: ['parts'], needs: 'power', seconds: 20, fee: 4 },
  green: { name: 'Verdantia', produces: ['supplies', 'power'], needs: 'medicine', seconds: 30, fee: 6 },
  nexus: { name: 'Nexus Prime', produces: ['medicine'], needs: 'parts', seconds: 40, fee: 8 },
};
export const cargo = { ...goods, power: { label: 'Energy', capacity: powerCapacity, buy: 25, sell: 16 } };
const routes = Object.keys(partners);
const items = Object.keys(cargo);
export const lotSize = key => key === 'power' ? 10 : 5;
export const onHand = (city, key) => key === 'power' ? city.power : city.stock[key];
const kinds = ['import', 'export', 'give', 'request'];
const inbound = kind => kind === 'import' || kind === 'request';
const valid = (n, max) => Number.isSafeInteger(n) && n >= 0 && n <= max;

// Regional inventories count whole shipping lots. Robot City stores individual units.
export function newRegion() {
  const region = {};
  for (const id of routes) {
    const p = partners[id];
    const stock = {};
    for (const key of items) stock[key] = p.produces.includes(key) ? 8 : p.needs === key ? 2 : 5;
    region[id] = { stock, credits: 500, trust: 30, treaty: false, balance: 0, delivered: 0, trip: null };
  }
  return region;
}

export function restoreRegion(saved, elapsed) {
  const region = newRegion();
  for (const id of routes) {
    const src = saved?.[id];
    if (!src || !items.every(key => valid(src.stock?.[key], 12)) ||
        !valid(src.credits, 1000) || !valid(src.trust, 100) ||
        !Number.isSafeInteger(src.balance) || !valid(src.delivered, Number.MAX_SAFE_INTEGER)) continue;
    const route = region[id];
    for (const key of items) route.stock[key] = src.stock[key];
    Object.assign(route, { credits: src.credits, trust: src.trust, balance: src.balance,
      delivered: src.delivered, treaty: src.treaty === true && src.trust >= 40 });
    if (!src.trip) continue;
    const { key, kind, due, payout } = src.trip;
    const duration = [1, 0.8, 0.6].map(f => f * partners[id].seconds)
      .find(n => n === src.trip.duration) ?? partners[id].seconds;
    if (items.includes(key) && kinds.includes(kind) && Number.isFinite(due) && due >= 0 &&
        due <= elapsed + duration && valid(payout, 120) &&
        (kind === 'export' ? payout > 0 : payout === 0) &&
        (inbound(kind) || route.stock[key] < 12)) route.trip = { key, kind, duration, due, payout };
  }
  return region;
}

export function negotiate(city, id) {
  if (!routes.includes(id)) return 'Unknown city.';
  const route = city.region[id];
  if (!route.treaty && route.trust < 40) return 'Reach 40 trust through trade or aid.';
  route.treaty = !route.treaty;
  return null;
}

export function offer(city, id, key, kind) {
  if (!routes.includes(id) || !items.includes(key) || !kinds.includes(kind)) return { error: 'Invalid order.' };
  const p = partners[id], route = city.region[id], item = cargo[key];
  const qty = lotSize(key), lots = route.stock[key];
  const fee = route.treaty ? Math.ceil(p.fee / 2) : p.fee;
  const scale = key === 'power' ? 1 : qty;
  const premium = lots <= 2 ? 4 : lots >= 8 ? -4 : 0;
  const cost = item.buy * scale + premium - (p.produces.includes(key) ? 5 : 0);
  const payout = item.sell * scale + premium + (p.needs === key ? 5 : 0);
  const debit = kind === 'request' ? 0 : fee + (kind === 'import' ? cost : 0);
  let error = '';
  if (route.trip) error = 'Route occupied';
  else if (kind === 'request' && (!city.incident || !route.treaty || route.trust < 60))
    error = 'Requires an emergency and 60 trust with a treaty';
  else if (kind === 'request' && lots < 4) error = 'Partner needs its reserve';
  else if (kind === 'give' && lots > 2) error = 'Partner has sufficient stock';
  else if (inbound(kind) && !lots) error = 'Partner out of stock';
  else if (inbound(kind) && onHand(city, key) + qty > item.capacity) error = 'Insufficient local storage';
  else if (!inbound(kind) && lots >= 12) error = 'Partner storage full';
  else if (!inbound(kind) && onHand(city, key) < qty + (key === 'power' ? 10 : 0))
    error = key === 'power' ? 'Keep 10 kWh in reserve' : 'Not enough local stock';
  else if (kind === 'export' && route.credits < payout) error = 'Partner lacks credits';
  else if (city.credits < debit) error = 'Insufficient credits';
  return { error, debit, fee: kind === 'request' ? 0 : fee, payout: kind === 'export' ? payout : 0 };
}

function adjust(city, key, amount) {
  if (key === 'power') city.power += amount;
  else city.stock[key] += amount;
}

export function transitTime(city, id) {
  const factor = knows(city, 'air') ? 0.6 : knows(city, 'logistics') ? 0.8 : 1;
  return partners[id].seconds * factor;
}

export function send(city, record, id, key, kind, expected) {
  const order = offer(city, id, key, kind);
  if (order.error) return order.error;
  if (expected && (expected.debit !== order.debit || expected.payout !== order.payout))
    return 'Quote changed. Review the new price.';
  const route = city.region[id], p = partners[id];
  if (inbound(kind)) {
    route.stock[key]--;
    route.credits = Math.min(1000, route.credits + order.debit - order.fee);
  } else {
    adjust(city, key, -lotSize(key));
    route.credits -= order.payout;
  }
  if (kind === 'request') route.trust -= 10;
  route.balance -= order.debit;
  const duration = transitTime(city, id);
  route.trip = { key, kind, duration, due: city.elapsed + duration, payout: order.payout };
  record(p.name + ' · ' + kind + ' · ' + cargo[key].label, -order.debit);
  return null;
}

export function advanceRegion(city, record, round) {
  for (const id of routes) {
    const route = city.region[id], p = partners[id], trip = route.trip;
    if (round) {
      // Local industry replenishes specialties and consumes imported inputs.
      for (const key of p.produces) {
        const reserved = trip && !inbound(trip.kind) && trip.key === key ? 1 : 0;
        route.stock[key] = Math.min(12 - reserved, route.stock[key] + (route.stock[p.needs] ? 2 : 1));
      }
      if (route.stock[p.needs]) route.stock[p.needs]--;
      route.credits = Math.min(1000, route.credits + 20);
    }
    if (!trip || city.elapsed < trip.due) continue;
    const { key, kind, payout } = trip;
    if (inbound(kind)) {
      if (onHand(city, key) + lotSize(key) > cargo[key].capacity) continue;
      adjust(city, key, lotSize(key));
    } else route.stock[key]++;
    route.trust = Math.min(100, route.trust + (kind === 'give' ? 15 : kind === 'request' ? 0 : 5));
    route.delivered++;
    route.balance += payout;
    route.trip = null;
    record(p.name + ' · delivered · ' + cargo[key].label, payout);
  }
}
