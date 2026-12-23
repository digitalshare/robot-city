import { chronicle } from './research.js';
import { cityMemory } from './intelligence.js';
import { economy, startIncident, record } from './economy.js';
import { budget, council } from './governance.js';
import { scenarios } from './emergencies.js';
import { dispatchRepair, repairBlocker, transit } from './transit.js';
import { weatherState } from './weather.js';

export const facilities = { power: 'Power plant', factory: 'Factory', warehouse: 'Warehouse' };
// Ties go to the grid, then the parts supplier that supports every repair.
const sites = Object.keys(facilities);
const defaults = () => ({
  hazards: false, maintenance: false, dispatch: false,
  condition: { power: 100, factory: 100, warehouse: 100 },
  history: [], events: [],
});
export const management = defaults();
const score = n => Number.isInteger(n) && n >= 0 && n <= 100;
export function restoreManagement(saved) {
  const next = defaults();
  for (const key of ['hazards', 'maintenance', 'dispatch']) next[key] = saved?.[key] === true;
  for (const site of sites) {
    const value = saved?.condition?.[site];
    if (score(value)) next.condition[site] = value;
  }
  if (Array.isArray(saved?.history)) next.history = saved.history.filter(row =>
    Number.isSafeInteger(row?.round) && row.round >= 0 &&
    ['health', 'resilience', 'happiness', 'prosperity'].every(k => score(row[k]))).slice(0, 12);
  if (Array.isArray(saved?.events)) next.events = saved.events.filter(s =>
    typeof s === 'string' && s.length < 160).slice(0, 12);
  Object.assign(management, next);
}

function log(message) {
  management.events.unshift(Math.floor(economy.elapsed) + 's · ' + message);
  management.events.splice(12);
}

export function reportDamage(site) {
  if (!startIncident(site)) return false;
  chronicle(economy, scenarios[site].name);
  cityMemory(site);
  log(scenarios[site].name);
  return true;
}

export function restored(site) {
  chronicle(economy, facilities[site] + ' restored');
  cityMemory(site, true);
  management.condition[site] = 100;
  log(facilities[site] + ' restored');
}

export function cityScores() {
  const workers = economy.firms.filter(f => f.owned && f.worker).length;
  const health = Math.round(sites.reduce((sum, site) => sum +
    (economy.incident?.site === site ? 0 : management.condition[site]), 0) / sites.length);
  const happiness = Math.min(100, 78 - budget().rate + council.active.length * 5 + workers * 3
    - (economy.incident ? 20 : 0) - (economy.power < 10 ? 10 : 0));
  const prosperity = Math.round(Math.min(70, economy.credits / 10) + Math.min(30, workers * 10));
  const resilience = Math.round(health * 0.6 + Math.min(20, economy.power / 2)
    + Math.min(10, economy.stock.parts * 2) + Math.min(10, economy.credits / 16));
  return { health, happiness, prosperity, resilience };
}

export function maintenanceBlocker(site) {
  if (!Object.hasOwn(facilities, site)) return 'Unknown site';
  if (economy.incident?.site === site) return 'Repair required';
  if (management.condition[site] === 100) return 'Good condition';
  if (economy.credits < 20) return 'Need 20 cr';
  if (economy.stock.parts < 1) return 'Need 1 part';
  return '';
}

export function maintain(site) {
  if (maintenanceBlocker(site)) return false;
  economy.stock.parts--;
  management.condition[site] = 100;
  const message = facilities[site] + ' maintenance';
  record(message + ' · 1 part', -20);
  log(message);
  return true;
}

function weakest() {
  return sites.reduce((a, b) => management.condition[b] < management.condition[a] ? b : a);
}

export function advice(state = transit) {
  const job = economy.incident;
  if (job) {
    if (job.position !== null) return 'Crew dispatched. Monitor progress in Emergencies.';
    const blocker = repairBlocker(state);
    if (blocker) return blocker;
    if (economy.credits < 100 + scenarios[job.site].credits)
      return 'Automatic dispatch would breach the 100 cr reserve. Dispatch manually or raise funds.';
    return 'Dispatch the rescue van from Emergencies.';
  }
  if (economy.power < 20) return 'Import energy or fund grid support to protect charging.';
  const site = weakest();
  if (management.condition[site] <= 50) return maintenanceBlocker(site) ||
    (economy.credits < 120 ? 'Save 120 cr for automatic maintenance.' : 'Service the ' + facilities[site].toLowerCase() + '.');
  if (budget().rate > 15) return 'Lower taxes to encourage arrivals.';
  if (economy.stock.parts < 3) return 'Stock at least three parts for emergency repairs.';
  return 'No urgent action. Keep 160 cr available for a grid repair and reserve.';
}

// Retry each outdoor frame so a busy van can take a waiting job as soon as it returns.
export function autoDispatch(state = transit) {
  const job = economy.incident;
  if (!management.dispatch || !job || job.position !== null ||
      economy.credits < 100 + scenarios[job.site].credits || !dispatchRepair(state)) return false;
  log('Crew dispatched to ' + facilities[job.site]);
  return true;
}

export function inspectCity(weather = weatherState) {
  const { condition } = management;
  const storm = weather.condition === 'storm';
  const wear = {
    power: 5 + (economy.power < 20 ? 15 : 0) + (storm ? 5 : 0),
    factory: economy.productionEnabled ? 8 : 3,
    warehouse: storm ? 25 : weather.condition === 'rain' ? 12 : 4,
  };
  if (management.hazards) {
    for (const site of sites) {
      if (economy.incident?.site !== site) condition[site] = Math.max(0, condition[site] - wear[site]);
    }
    const failed = sites.find(site => !condition[site]);
    if (failed && !economy.incident) reportDamage(failed);
    // Only one outage is supported. Other facilities remain online at critical condition.
    for (const site of sites) {
      if (site !== economy.incident?.site) condition[site] = Math.max(1, condition[site]);
    }
  }
  const site = weakest();
  if (!economy.incident && management.maintenance && condition[site] <= 50 && economy.credits >= 120)
    maintain(site);
  management.history.unshift({ round: council.round, ...cityScores() });
  management.history.splice(12);
}
