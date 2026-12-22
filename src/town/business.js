import { economy, goods, record } from './economy.js';
import { world } from './world.js';
import { siteCheck } from './sites.js';

export const plans = {
  supplies: { name: 'Harbor Market', cost: 160, color: '#16b99e' },
  parts: { name: 'Forge Works', cost: 210, color: '#ef893e' },
  medicine: { name: 'Nova Clinic', cost: 260, color: '#568aff' },
};
export const firmId = (key) => 'enterprise-' + key;
export const employer = (id) => economy.firms.find((f) => f.owned && f.worker === id);
export const footprint = 5;

export function construct(key, site) {
  if (!Object.hasOwn(plans, key)) return 'Unknown business.';
  const plan = plans[key];
  if (economy.firms.some((f) => f.key === key)) return 'This business already exists.';
  if (
    !site ||
    !Number.isFinite(site.x) ||
    !Number.isFinite(site.z) ||
    Math.hypot(site.x, site.z) > 92 ||
    !siteCheck(site.x, site.z, footprint).ok
  )
    return 'No clear site available.';
  if (economy.credits < plan.cost) return 'Insufficient credits.';
  economy.firms.push({ key, x: site.x, z: site.z, owned: true, worker: null, wages: 0, sales: 0 });
  record('Built ' + plan.name, -plan.cost);
  return null;
}

export function staff(firm, id) {
  if (!economy.firms.includes(firm) || !firm.owned) return 'The city does not own this business.';
  const previous = world.robots.find((r) => r.id === firm.worker);
  if (previous?.job?.cargo) return 'Wait for the current shipment to arrive.';
  if (id) {
    const rec = world.robots.find((r) => r.id === id);
    if (!rec || rec.home === firmId(firm.key) || rec.job?.cargo || employer(id))
      return 'Choose an available robot.';
  }
  firm.worker = id || null;
  return null;
}

export function transfer(firm) {
  if (!economy.firms.includes(firm)) return 'Unknown business.';
  if (firm.worker) return 'Release the employee before selling.';
  const plan = plans[firm.key];
  if (!firm.owned && economy.credits < plan.cost) return 'Insufficient credits.';
  record((firm.owned ? 'Sold ' : 'Purchased ') + plan.name, firm.owned ? plan.cost * 0.6 : -plan.cost);
  firm.owned = !firm.owned;
  return null;
}

export function businessDef(firm) {
  const plan = plans[firm.key];
  return {
    id: firmId(firm.key),
    name: plan.name,
    type: 'custom',
    pos: [firm.x, firm.z],
    rot: 0,
    desc: 'Local business specializing in ' + goods[firm.key].label.toLowerCase() + '. Manage it in Economy.',
    footprint,
    labelHeight: 6,
  };
}
