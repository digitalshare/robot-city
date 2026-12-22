import { economy, record, powerCapacity } from './economy.js';
import { world } from './world.js';
import { siteCheck } from './sites.js';

export const blockCost = 220,
  beds = 8,
  blockRadius = 5,
  period = 30;
const names = ['Willow Court', 'Copper Terrace', 'Orchid House', 'Skyline Flats'];
export const services = { housing: 22, grid: 18, traffic: 12 };
const defaults = () => ({
  auto: false,
  rate: 0,
  requested: [],
  active: [],
  blocks: [],
  round: Math.floor(economy.elapsed / period),
  report: 'No council decisions yet.',
});
export const council = defaults();
export function residence(site, i) {
  return {
    id: 'flats-' + i,
    name: names[i],
    type: 'residential',
    apartments: true,
    pos: [site.x, site.z],
    rot: Math.atan2(-site.x, -site.z),
    footprint: blockRadius,
    labelHeight: 11,
    desc: 'Eight apartments for new residents. Manage move-ins at City Hall.',
  };
}
export function restoreCouncil(saved, mount) {
  Object.assign(council, defaults());
  if (!saved) return;
  council.auto = saved.auto === true;
  if (Number.isInteger(saved.rate) && saved.rate >= 0 && saved.rate <= 20) council.rate = saved.rate;
  for (const k of ['active', 'requested'])
    council[k] = Object.keys(services).filter((key) => Array.isArray(saved[k]) && saved[k].includes(key));
  if (typeof saved.report === 'string') council.report = saved.report.slice(0, 240);
  if (Array.isArray(saved.blocks))
    for (const site of saved.blocks.slice(0, names.length)) {
      if (
        !validSite(site) ||
        council.blocks.some((b) => Math.hypot(b.x - site.x, b.z - site.z) < 2 * blockRadius)
      )
        break;
      council.blocks.push({ x: site.x, z: site.z });
      mount?.(residence(site, council.blocks.length - 1));
    }
}
function validSite(s) {
  return Number.isFinite(s?.x) && Number.isFinite(s.z) && Math.hypot(s.x, s.z) <= 92;
}
export function housing() {
  return council.blocks.map((site, i) => {
    const { id, name } = residence(site, i);
    return { id, name, count: world.robots.filter((r) => r.home === id).length };
  });
}
export function buildBlock(site, mount) {
  if (council.blocks.length >= names.length) return 'All four blocks are built.';
  if (economy.credits < blockCost) return 'Insufficient funds.';
  if (!validSite(site) || !siteCheck(site.x, site.z, blockRadius).ok) return 'No clear site available.';
  const def = residence(site, council.blocks.length);
  mount(def);
  council.blocks.push({ x: site.x, z: site.z });
  record('Built ' + def.name, -blockCost);
  return null;
}
export function budget() {
  const rate = council.auto ? (economy.credits < 350 ? 14 : economy.credits > 900 ? 8 : 10) : council.rate;
  const requested = council.auto ? Object.keys(services) : council.requested;
  const income = Math.floor((world.robots.length * rate) / 10);
  return { rate, requested, income, cost: requested.reduce((s, k) => s + services[k], 0) };
}
export function convene(build, welcome) {
  const round = Math.floor(economy.elapsed / period);
  if (round <= council.round) return false;
  council.round = round;
  const { rate, requested, income } = budget();
  if (income) record('City tax · ' + rate + '%', income);
  council.active = [];
  let spent = 0;
  for (const key of requested) {
    const cost = services[key];
    if (economy.credits - cost < (council.auto ? 100 : 0)) continue;
    record('Public service · ' + key, -cost);
    spent += cost;
    council.active.push(key);
  }
  if (council.active.includes('grid')) {
    const boost = Math.min(8, powerCapacity - economy.power);
    economy.power += boost;
    economy.generated += boost;
  }
  let reason = '';
  const vacancy = () => housing().find((h) => h.count < beds);
  let arrivals = 0;
  if (!council.active.includes('housing')) reason = 'Housing office offline.';
  else if (rate > 15) reason = 'Tax above 15% discourages arrivals.';
  else if (economy.power < 5) reason = 'Need 5 kWh in reserve.';
  else {
    if (!vacancy() && council.auto) {
      reason = economy.credits < blockCost + 100 ? 'Saving for construction.' : build();
    }
    const home = vacancy();
    if (home) {
      arrivals = Math.min(beds - home.count, rate <= 10 ? 2 : 1);
      for (let i = 0; i < arrivals; i++) welcome(home.id);
      reason = arrivals + ' moved into ' + home.name + '.';
    } else reason ||= 'No vacant apartments.';
  }
  council.report = 'Round ' + round + ' · Tax +' + income + ' cr · Services −' + spent + ' cr. ' + reason;
  return true;
}
