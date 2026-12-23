import { economy } from './economy.js';
import { scenarios } from './emergencies.js';
import { world } from './world.js';

export const destinations = ['university', 'cafe', 'sports', 'park'];
const count = value => Number.isSafeInteger(value) && value >= 0 ? value : 0;
function entries(value, limit) {
  return Array.isArray(value) ? value.filter(s => typeof s === 'string')
    .slice(0, limit).map(s => s.slice(0, 300)) : [];
}
export function restoreMind(saved) {
  return {
    highlights: entries(saved?.highlights, 24),
    decisions: entries(saved?.decisions, 6),
    visits: Object.fromEntries(destinations.map(id => [id, count(saved?.visits?.[id])])),
    reunions: count(saved?.reunions),
    breakReserve: Math.max(38, Math.min(70, count(saved?.breakReserve))),
  };
}
export function mind(rec) {
  rec.social ??= { links: [], notes: [], memories: [] };
  return rec.social.mind ??= restoreMind();
}
function append(list, message, limit) {
  list.unshift((Math.floor(economy.elapsed) + 's · ' + message).slice(0, 300));
  if (list.length > limit) list.pop();
}
export function highlight(rec, message) {
  append(mind(rec).highlights, message, 24);
}
export function decide(rec, message) {
  append(mind(rec).decisions, message, 6);
}
export function cityMemory(site, resolved = false) {
  for (const rec of world.robots) {
    const message = scenarios[site].name + (resolved ? ' · Service restored' : ' · Damage reported');
    highlight(rec, rec.home === site ? message + ' at my home base' : message);
  }
}

export function mood(rec) {
  if (rec.job?.battery < 38) return 'Tired';
  if (economy.incident) return 'Concerned';
  if (rec.job?.waiting) return 'Frustrated';
  if (rec.social?.links.some(link => economy.elapsed - link.at < 30)) return 'Cheerful';
  return rec.job?.contract ? 'Focused' : 'Calm';
}

function milestone(label, current, step) {
  const target = current + step - current % step;
  return { label, current, target };
}

export function goal(rec, trait) {
  const state = mind(rec);
  if (rec.job?.contract) return milestone('Earn wages (cr)', count(rec.wages), 25);
  if (rec.job?.battery < 38) return { label: 'Recharge', current: Math.floor(rec.job.battery), target: 100 };
  if (economy.incident) return milestone('Keep deliveries and services running', count(rec.job?.completed), 5);
  if (trait === 'Explorer') {
    const seen = destinations.filter(id => state.visits[id]).length;
    if (seen < destinations.length) return { label: 'Explore different venues', current: seen, target: destinations.length };
  }
  if (trait === 'Neighbor') return milestone('Visit friends', state.reunions, 3);
  if (trait === 'Naturalist') return milestone('Take pond walks', state.visits.park, 3);
  return milestone('Complete assignments', count(rec.job?.completed), 5);
}

export function intelligenceReport(rec, trait) {
  const state = mind(rec);
  return {
    mood: mood(rec),
    breakReserve: state.breakReserve,
    goal: goal(rec, trait),
    highlights: [...state.highlights],
    decisions: [...state.decisions],
  };
}
