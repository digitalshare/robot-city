import { sites } from '../room-sites.js';
import { knows, newResearch, restoreResearch } from './research.js';
import { restoreIncident, scenarios } from './emergencies.js';
// All balances are whole credits. Energy is measured in kWh and advances on
// the same simulation clock as shifts, including when the dashboard is closed.
import { goods, stockLimit, powerCapacity } from './goods.js';
import { newRegion, restoreRegion, advanceRegion } from './region.js';
export { goods, powerCapacity };
const period = 10;

export function newEconomy() {
  return {
    incident: null,
    region: newRegion(),
    research: newResearch(),
    credits: 600,
    earned: 0,
    spent: 0,
    delivered: 0,
    elapsed: 0,
    power: 84,
    generated: 0,
    charging: 0,
    production: 0,
    productionEnabled: true,
    stock: Object.fromEntries(Object.entries(goods).map(([key, item]) => [key, item.initial])),
    ledger: [],
    upgrades: [],
    firms: [],
    prices: { supplies: 0, parts: 0, medicine: 0 },
  };
}

export const economy = newEconomy();

export function restoreEconomy(saved) {
  const fresh = newEconomy();
  if (
    saved &&
    Object.keys(fresh).every(
      (key) => typeof fresh[key] !== 'number' || (Number.isFinite(saved[key]) && saved[key] >= 0),
    ) &&
    Number.isSafeInteger(saved.credits) &&
    saved.power <= powerCapacity &&
    typeof saved.productionEnabled === 'boolean' &&
    Array.isArray(saved.ledger) &&
    saved.ledger.every(
      (entry) =>
        Number.isFinite(entry?.time) && typeof entry.label === 'string' && Number.isSafeInteger(entry.amount),
    ) &&
    Object.entries(goods).every(
      ([key, item]) =>
        Number.isInteger(saved.stock?.[key]) && saved.stock[key] >= 0 && saved.stock[key] <= item.capacity,
    )
  ) {
    for (const key of Object.keys(fresh)) {
      if (key === 'research') fresh.research = restoreResearch(saved.research, saved.elapsed);
      else if (key === 'region') fresh.region = restoreRegion(saved.region, saved.elapsed);
      else if (key === 'incident') fresh.incident = restoreIncident(saved.incident);
      else if (key !== 'firms' && key !== 'prices' && key !== 'upgrades') fresh[key] = saved[key];
    }
    for (const key of Object.keys(goods)) {
      const change = saved.prices?.[key];
      if (Number.isInteger(change) && Math.abs(change) <= goods[key].buy * 0.5) fresh.prices[key] = change;
    }
    if (Array.isArray(saved.upgrades))
      fresh.upgrades = ['grid', 'factory'].filter((key) => saved.upgrades.includes(key));
    if (Array.isArray(saved.firms)) {
      for (const f of saved.firms) {
        if (
          !Object.hasOwn(goods, f?.key) ||
          !Number.isFinite(f.x) ||
          !Number.isFinite(f.z) ||
          Math.hypot(f.x, f.z) > 92 ||
          fresh.firms.some((old) => old.key === f.key)
        )
          continue;
        fresh.firms.push({
          key: f.key,
          x: f.x,
          z: f.z,
          owned: f.owned === true,
          worker: f.owned && typeof f.worker === 'string' ? f.worker : null,
          wages: Number.isSafeInteger(f.wages) ? f.wages : 0,
          sales: Number.isSafeInteger(f.sales) ? f.sales : 0,
        });
      }
    }
  }
  Object.assign(economy, fresh);
}

export function record(label, amount = 0, city = economy) {
  city.credits += amount;
  if (amount > 0) city.earned += amount;
  else city.spent -= amount;
  city.ledger.unshift({ time: Math.floor(city.elapsed), label, amount });
  city.ledger.length = Math.min(30, city.ledger.length);
}

// Quotes are fixed within a 30-second market round. The spread stays positive.
export function quote(key, side, city = economy) {
  return goods[key][side] + city.prices[key];
}

function reprice(city) {
  const round = Math.round(city.elapsed / 30);
  for (const [index, [key, item]] of Object.entries(goods).entries()) {
    const scarcity = 0.5 - city.stock[key] / item.capacity;
    const demand = Math.sin(round * 1.3 + index * 2) * 0.12;
    const change = Math.round(item.buy * (scarcity * 0.7 + demand));
    city.prices[key] = Math.max(1 - item.sell, change);
  }
}

export function trade(key, side, quantity, expectedPrice, city = economy) {
  if (
    !Object.hasOwn(goods, key) ||
    !['buy', 'sell'].includes(side) ||
    !Number.isSafeInteger(quantity) ||
    quantity <= 0
  )
    return 'Choose a positive whole quantity.';
  const item = goods[key];
  const buying = side === 'buy';
  const change = buying ? quantity : -quantity;
  const price = quote(key, side, city);
  if (expectedPrice !== undefined && price !== expectedPrice) return 'Price changed. Review the new quote.';
  const amount = -change * price;
  if (city.stock[key] + change > stockLimit(city, key)) return 'Insufficient storage space.';
  if (city.stock[key] + change < 0) return 'Insufficient stock.';
  if (city.credits + amount < 0) return 'Insufficient credits.';
  city.stock[key] += change;
  record((buying ? 'Bought ' : 'Sold ') + quantity + ' × ' + item.label, amount, city);
  return null;
}

export function startIncident(site) {
  if (economy.incident || !Object.hasOwn(scenarios, site)) return false;
  economy.incident = { site, position: null, service: 0 };
  record(scenarios[site].name + ' · damage reported');
  return true;
}

export function generationRate(city = economy) {
  if (city.incident?.site === 'power') return 0;
  return (city.upgrades.includes('grid') ? 24 : 15) +
    (knows(city, 'solar') ? 6 : 0) + (knows(city, 'fusion') ? 12 : 0);
}

export function tickEconomy(dt, city = economy) {
  if (!Number.isFinite(dt) || dt <= 0) return;
  const end = city.elapsed + dt;
  while (city.elapsed < end) {
    const boundary = (Math.floor(city.elapsed / period) + 1) * period;
    const stop = Math.min(end, boundary);
    const generated = Math.min(
      powerCapacity - city.power,
      (stop - city.elapsed) * (generationRate(city) / 60),
    );
    city.generated += generated;
    city.power += generated;
    city.elapsed = stop;
    if (stop === boundary && city.productionEnabled) produce(city);
    const round = stop === boundary && boundary % 30 === 0;
    advanceRegion(city, (label, amount) => record(label, amount, city), round);
    if (round) reprice(city);
  }
}

export function productionLimit(city, key) {
  if (city.sites && sites.some(s => s.output === key && city.sites[s.id]?.engineer)) return 2;
  if (key === 'parts') return 1 + Number(city.upgrades.includes('factory')) + Number(knows(city, 'replication'));
  if (key === 'supplies' && knows(city, 'automation')) return 2;
  return 1;
}

export const unitEnergy = city => knows(city, 'smart') ? 0.4 : 0.5;

function produce(city) {
  const energy = unitEnergy(city);
  for (const [key, item] of Object.entries(goods)) {
    const site = city.incident?.site;
    if (site === 'sports' && key === 'medicine') continue;
    if ((site === 'factory' && key === 'parts') || (site === 'warehouse' && key === 'supplies')) continue;
    const available = Math.floor((city.power - 10 + 1e-9) / energy);
    if (available < 1) break;
    const units = Math.min(productionLimit(city, key), stockLimit(city, key) - city.stock[key], available);
    city.power = Math.max(10, city.power - units * energy);
    city.production += units * energy;
    city.stock[key] += units;
  }
}

export function drawCharge(points) {
  const energy = Math.min(economy.power, points / 100);
  economy.power -= energy;
  economy.charging += energy;
  return energy * 100;
}

export function commodity(model) {
  if (model === 'medic') return 'medicine';
  if (model === 'hauler') return 'parts';
  return 'supplies';
}

export function loadCargo(job) {
  if (job.cargo) return true;
  const key = job.contract || commodity(job.model);
  if (economy.stock[key] === 0) return false;
  economy.stock[key]--;
  job.cargo = key;
  return true;
}

export function returnCargo(job) {
  if (!job?.cargo || !Object.hasOwn(goods, job.cargo)) return;
  const item = goods[job.cargo];
  if (economy.stock[job.cargo] < item.capacity) economy.stock[job.cargo]++;
  else record('Sold returned ' + item.label, quote(job.cargo, 'sell'));
  delete job.cargo;
}

export function settleJob(rec, destination) {
  const job = rec.job;
  if (!job.delivery) {
    record(rec.name + ' · ' + job.duty + ' at ' + destination, knows(economy, 'reasoning') ? 10 : 6);
    return;
  }
  // Legacy saves can contain a parcel picked up before inventory was tracked.
  const item = goods[job.cargo];
  if (!item) return;
  economy.delivered++;
  const firm = economy.firms.find((f) => f.key === job.contract && f.worker === rec.id && f.owned);
  if (firm) {
    const revenue = item.reward + quote(job.cargo, 'sell') + 4;
    const wage = 5;
    firm.sales += revenue;
    firm.wages += wage;
    rec.wages = (rec.wages || 0) + wage;
    record(destination + ' · ' + item.label, revenue);
    record('Wage · ' + rec.name, -wage);
  } else record(rec.name + ' · ' + item.label + ' → ' + destination, item.reward);
  delete job.cargo;
}

export function importEnergy(city = economy) {
  if (city.power + 10 > powerCapacity) return 'The grid needs 10 kWh of free capacity.';
  if (city.credits < 25) return 'Insufficient credits.';
  city.power += 10;
  record('Imported 10 kWh', -25, city);
  return null;
}
