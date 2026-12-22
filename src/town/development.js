import { economy, record, goods, powerCapacity } from './economy.js';
import { EXPANSIONS } from './data.js';
import { beds, housing } from './governance.js';
import { world } from './world.js';
import { personality } from './society.js';

export const plans = {
  district: {
    name: 'Neighborhood',
    credits: 275,
    supplies: 10,
    parts: 6,
    duration: 24,
    benefit: 'Connect four buildings and their crews.',
  },
  grid: {
    name: 'Turbine retrofit',
    credits: 185,
    supplies: 4,
    parts: 8,
    duration: 16,
    benefit: 'Raise grid generation from 0.25 to 0.40 kWh/s.',
  },
  factory: {
    name: 'Assembly annex',
    credits: 210,
    supplies: 6,
    parts: 5,
    duration: 18,
    benefit: 'Produce up to two parts per cycle at 0.5 kWh each.',
  },
};
const defaults = () => ({ auto: false, project: null, report: 'No development vote held yet.' });
export const development = defaults();
export const nextSector = () => EXPANSIONS[world.expansionIndex];
export const buildingDistrict = () => development.project?.key === 'district';
export function title(key) {
  return key === 'district' ? nextSector()?.name || 'All neighborhoods connected' : plans[key].name;
}
export function restoreDevelopment(saved, mountSector) {
  Object.assign(development, defaults());
  if (!saved) return;
  if (Number.isInteger(saved.sectors) && saved.sectors >= 0 && saved.sectors <= EXPANSIONS.length) {
    for (let i = world.expansionIndex; i < saved.sectors; i++) mountSector?.();
  }
  development.auto = saved.auto === true;
  if (typeof saved.report === 'string') development.report = saved.report.slice(0, 200);
  const p = saved.project;
  if (
    !p ||
    !Object.hasOwn(plans, p.key) ||
    !Number.isFinite(p.start) ||
    p.start < 0 ||
    p.start > economy.elapsed
  )
    return;
  if (p.key === 'district' ? !nextSector() || nextSector().id !== p.sector : economy.upgrades.includes(p.key))
    return;
  development.project = { key: p.key, start: p.start, sector: nextSector()?.id };
}
function blocked(key) {
  if (key === 'district' ? !nextSector() : economy.upgrades.includes(key)) return 'Complete';
  const plan = plans[key];
  if (economy.credits < plan.credits + 100)
    return 'Needs ' + (plan.credits + 100 - economy.credits) + ' more credits';
  for (const item of ['supplies', 'parts']) {
    const missing = plan[item] - economy.stock[item];
    if (missing > 0) return 'Needs ' + missing + ' more ' + item;
  }
  return '';
}
// Utility-based agents score feasible projects from live shortages and their
// personal priorities. A tied vote favors the less expensive project.
export function ballot() {
  const rows = Object.keys(plans).map((key) => ({ key, name: title(key), votes: 0, blocked: blocked(key) }));
  const options = rows.filter((row) => !row.blocked);
  const vacancy = housing().reduce((n, h) => n + Math.max(0, beds - h.count), 0);
  const pressure = {
    district: vacancy < 3 ? 3 : 0,
    grid: Math.max(0, 1 - economy.power / powerCapacity) * 6,
    factory: Math.max(0, 1 - economy.stock.parts / goods.parts.capacity) * 5,
  };
  for (const r of world.robots) {
    const trait = personality(r);
    const score = {
      district:
        pressure.district +
        (['Neighbor', 'Athlete'].includes(trait) ? 4 : 0) +
        (r.source === 'resident' ? 1 : 0),
      grid: pressure.grid + (trait === 'Naturalist' ? 4 : 0) + (r.job?.battery < 35 ? 5 : 0),
      factory:
        pressure.factory +
        (trait === 'Explorer' ? 4 : 0) +
        (['hauler', 'courier'].includes(r.modelId) ? 2 : 0),
    };
    const best = options.reduce((a, b) => (!a || score[b.key] > score[a.key] ? b : a), null);
    if (best) best.votes++;
  }
  const winner = options.sort((a, b) => b.votes - a.votes || plans[a.key].credits - plans[b.key].credits)[0];
  return { rows, winner: winner?.votes ? winner : null };
}
export function fundWinner() {
  if (development.project) return 'Construction is already underway.';
  const { winner } = ballot();
  if (!winner) return 'No eligible project has votes.';
  const { key, name, votes } = winner;
  const plan = plans[key];
  economy.stock.supplies -= plan.supplies;
  economy.stock.parts -= plan.parts;
  record('Construction · ' + name, -plan.credits);
  development.project = { key, start: economy.elapsed, sector: nextSector()?.id };
  development.report = name + ' won ' + votes + ' of ' + world.robots.length + ' votes.';
  return null;
}
export function progress() {
  const p = development.project;
  return p ? Math.min(1, Math.max(0, (economy.elapsed - p.start) / plans[p.key].duration)) : 0;
}
export function finishProject(openSector) {
  const p = development.project;
  if (!p || progress() < 1) return false;
  const name = title(p.key);
  if (p.key === 'district') {
    if (nextSector()?.id !== p.sector || !openSector()) return false;
  } else economy.upgrades.push(p.key);
  development.project = null;
  development.report += ' ' + name + ' opened.';
  record('Opened · ' + name);
  return true;
}
