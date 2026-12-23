import { restoreIncident, scenarios } from './emergencies.js';
// All balances are whole credits. Energy is measured in kWh and advances on
// the same simulation clock as shifts, including when the dashboard is closed.
export const goods = {
  supplies: {
    label: 'Supplies',
    depot: 'Warehouse & Logistics',
    capacity: 80,
    buy: 8,
    sell: 5,
    reward: 14,
    initial: 48,
  },
  parts: {
    label: 'Machine parts',
    depot: 'Factory',
    capacity: 60,
    buy: 14,
    sell: 10,
    reward: 23,
    initial: 32,
  },
  medicine: {
    label: 'Medical kits',
    depot: 'Hospital',
    capacity: 40,
    buy: 20,
    sell: 15,
    reward: 32,
    initial: 24,
  },
};
export const powerCapacity = 120;
const period = 10;

export function newEconomy() {
  return {
    incident: null,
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
      if (key === 'incident') fresh.incident = restoreIncident(saved.incident);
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

export function record(label, amount = 0) {
  economy.credits += amount;
  if (amount > 0) economy.earned += amount;
  else economy.spent -= amount;
  economy.ledger.unshift({ time: Math.floor(economy.elapsed), label, amount });
  economy.ledger.length = Math.min(30, economy.ledger.length);
}

// Quotes are fixed within a 30-second market round. The spread stays positive.
export function quote(key, side) {
  return goods[key][side] + economy.prices[key];
}

function reprice() {
  const round = Math.round(economy.elapsed / 30);
  for (const [index, [key, item]] of Object.entries(goods).entries()) {
    const scarcity = 0.5 - economy.stock[key] / item.capacity;
    const demand = Math.sin(round * 1.3 + index * 2) * 0.12;
    const change = Math.round(item.buy * (scarcity * 0.7 + demand));
    economy.prices[key] = Math.max(1 - item.sell, change);
  }
}

export function trade(key, side, quantity, expectedPrice) {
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
  const price = quote(key, side);
  if (expectedPrice !== undefined && price !== expectedPrice) return 'Price changed. Review the new quote.';
  const amount = -change * price;
  if (economy.stock[key] + change > item.capacity) return 'Insufficient storage space.';
  if (economy.stock[key] + change < 0) return 'Insufficient stock.';
  if (economy.credits + amount < 0) return 'Insufficient credits.';
  economy.stock[key] += change;
  record((buying ? 'Bought ' : 'Sold ') + quantity + ' × ' + item.label, amount);
  return null;
}

export function startIncident(site) {
  if (economy.incident || !Object.hasOwn(scenarios, site)) return false;
  economy.incident = { site, position: null, service: 0 };
  record(scenarios[site].name + ' · damage reported');
  return true;
}

export function generationRate() {
  if (economy.incident?.site === 'power') return 0;
  return economy.upgrades.includes('grid') ? 24 : 15;
}

export function tickEconomy(dt) {
  if (!Number.isFinite(dt) || dt <= 0) return;
  const end = economy.elapsed + dt;
  while (economy.elapsed < end) {
    const boundary = (Math.floor(economy.elapsed / period) + 1) * period;
    const stop = Math.min(end, boundary);
    const generated = Math.min(
      powerCapacity - economy.power,
      (stop - economy.elapsed) * (generationRate() / 60),
    );
    economy.generated += generated;
    economy.power += generated;
    economy.elapsed = stop;
    if (stop === boundary && economy.productionEnabled) produce();
    if (stop === boundary && boundary % 30 === 0) reprice();
  }
}

function produce() {
  // Keep the last 10 kWh for charging. Each depot can make one unit per cycle.
  for (const [key, item] of Object.entries(goods)) {
    const site = economy.incident?.site;
    if ((site === 'factory' && key === 'parts') || (site === 'warehouse' && key === 'supplies')) continue;
    if (economy.stock[key] >= item.capacity || economy.power < 10.5) continue;
    const limit = key === 'parts' && economy.upgrades.includes('factory') ? 2 : 1;
    const units = Math.min(limit, item.capacity - economy.stock[key], Math.floor((economy.power - 10) * 2));
    economy.power -= units * 0.5;
    economy.production += units * 0.5;
    economy.stock[key] += units;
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
    record(rec.name + ' · ' + job.duty + ' at ' + destination, 6);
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

export function importEnergy() {
  if (economy.power + 10 > powerCapacity) return 'The grid needs 10 kWh of free capacity.';
  if (economy.credits < 25) return 'Insufficient credits.';
  economy.power += 10;
  record('Imported 10 kWh', -25);
  return null;
}
