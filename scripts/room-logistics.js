import { goods, record, trade, quote } from '../src/town/economy.js';
import { allowance, keys, outlook, reviewPeriod } from '../src/room-logistics.js';

// Track withdrawals and production separately. Purchases and arrivals are already in stock.
export function measure(city, before, production = false) {
  const flows = city.flows ?? [];
  while (flows.length && flows[0].time <= city.elapsed - 60) flows.shift();
  for (const key of keys) {
    const change = city.stock[key] - before.stock[key];
    if (!change || (change > 0 && !production)) continue;
    if (flows.at(-1)?.time !== city.elapsed) flows.push({ time: city.elapsed, used: {}, made: {} });
    const bucket = change > 0 ? flows.at(-1).made : flows.at(-1).used;
    bucket[key] = (bucket[key] ?? 0) + Math.abs(change);
  }
  if (flows.length) city.flows = flows;
}

export function configure(city, action) {
  const { enabled, targets, limit } = action;
  if (typeof enabled !== 'boolean' || !Number.isInteger(limit) || limit < 1 || limit > 500 ||
      !keys.every(k => Number.isInteger(targets?.[k]) && targets[k] >= 0 && targets[k] <= goods[k].capacity))
    return 'Invalid stock targets or spending limit.';
  const { minute = -1, spent = 0 } = city.logistics ?? {};
  city.logistics = { enabled, limit, minute, spent, targets: Object.fromEntries(keys.map(k => [k, targets[k]])) };
  record(enabled ? 'Automatic purchasing enabled' : 'Automatic purchasing paused', 0, city);
}

export function charge(city, total) {
  const plan = city.logistics;
  const minute = Math.floor(city.elapsed / 60);
  if (minute !== plan.minute) {
    plan.minute = minute;
    plan.spent = 0;
  }
  plan.spent += total;
}

export function buyingContracts(city, key) {
  return (city.links ?? []).filter(l => l.contract?.key === key && l.contract.from === l.peer);
}

export function marketReview(city) {
  if (!city.logistics?.enabled || city.elapsed % reviewPeriod) return;
  // Prioritize the largest proportional shortages. Contracted goods use their agreed supplier.
  const demand = keys.map(key => ({ key, ...outlook(city, key) }))
    .filter(d => d.need > 0 && !buyingContracts(city, d.key).length)
    .sort((a, b) => b.need / b.target - a.need / a.target);
  for (const { key, need } of demand) {
    const price = quote(key, 'buy', city);
    const max = Math.min(need, Math.floor(allowance(city) / price));
    const units = [10, 5, 1].find(n => n <= max);
    if (!units || trade(key, 'buy', units, price, city)) continue;
    charge(city, price * units);
    city.ledger[0].actor = 'Auto buyer';
  }
}
