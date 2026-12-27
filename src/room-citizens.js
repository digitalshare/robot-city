import { safetyEffect } from './room-safety.js';
import { averageHealth, health, sick } from './room-health.js';
export const dayLength = 240;
export const greetingRange = 14;
export const citizens = [
  { name: 'Pip', model: 'courier', color: '#ffbe56', job: 'Stock clerk', key: 'supplies',
    workplace: 'Warehouse', work: 105, leisure: 'Park', breakAt: -60, greeting: 'I’ll pack an extra supply for the city.' },
  { name: 'Luma', model: 'medic', color: '#ff879f', job: 'Medic', key: 'medicine',
    workplace: 'Hospital', work: 157, leisure: 'Stadium', breakAt: 22, greeting: 'I’ll prepare an extra medical kit.' },
  { name: 'Bolt', model: 'hauler', color: '#83dfff', job: 'Machinist', key: 'parts',
    workplace: 'Factory', work: 124, leisure: 'Buddy Cafe', breakAt: 111, greeting: 'I’ll machine an extra part.' },
];

export const dayOf = city => 1 + Math.floor(city.elapsed / dayLength);

// Bearings run from south toward east on the outer sidewalk.
export function location(bearing) {
  const angle = bearing * Math.PI / 180;
  return { x: 64 * Math.sin(angle), z: 64 * Math.cos(angle) };
}

export function greetingError(city, bot, player) {
  if (player?.trip) return 'Finish bus trip';
  if (!player) return 'Enter 3D city';
  if (bot.visit || sick(bot)) return 'Recovering';
  if (bot.study || bot.career) return 'Busy';
  if (bot.commute?.line) return 'On the bus';
  if (bot.greeted === dayOf(city)) return 'Greeted today';
  if (bot.bonus) return 'Extra work queued';
  const { x, z } = location(bot.bearing);
  if (Math.hypot(x - player.x, z - player.z) > greetingRange) return 'Move closer';
}

export const apartments = [
  { id: 'willow', name: 'Willow Court', pos: [-20, 69], footprint: 4.5 },
  { id: 'coral', name: 'Coral House', pos: [20, 69], footprint: 4.5 },
];
export const housingPlan = { cost: 150, supplies: 8, parts: 5, duration: 12, units: 3 };
export const arrivalPeriod = 20;
export const minimumApproval = 65;
export const newcomers = [
  { name: 'Iris', color: '#cb95ff', model: 'scholar' },
  { name: 'Finn', color: '#75efc1', model: 'citizen' },
  { name: 'Nova', color: '#ffc597', model: 'courier' },
  { name: 'Sol', color: '#fff287', model: 'hauler' },
  { name: 'Cleo', color: '#f6a1db', model: 'medic' },
  { name: 'Rue', color: '#a7baff', model: 'scholar' },
];

export function profileOf(bot) {
  const identity = newcomers.find(n => n.name === bot.name);
  if (!identity) return citizens.find(c => c.name === bot.name);
  return { ...citizens.find(c => c.key === bot.job), ...identity };
}

export function conditions(city) {
  const issues = [];
  const safety = safetyEffect(city);
  let score = 90 + safety * 8;
  if (safety < 0) issues.push('Public safety');
  const tax = city.government?.policy.tax;
  if (tax) { score -= tax === 4 ? 12 : 4; issues.push('Resident taxes'); }
  if (city.government?.statement?.parks) score += 8;
  if (city.power < 25) { score -= 30; issues.push('Low power'); }
  if (city.incident) { score -= 30; issues.push('Active emergency'); }
  if (city.stock.supplies < 10 || city.stock.medicine < 5) {
    score -= 30;
    issues.push('Low supplies or medical kits');
  }
  if (!city.productionEnabled) { score -= 15; issues.push('Production paused'); }
  if (city.citizens?.length && averageHealth(city) < 60) issues.push('Low resident health');
  return { score, issues };
}

export function satisfaction(city, bot) {
  return Math.min(100, Math.max(0, conditions(city).score - Math.max(0, 90 - health(bot)) + (bot.greeted === dayOf(city) ? 10 : 0)));
}

export function population(city) {
  const open = apartments.filter(a => city.housing?.[a.id]?.open);
  const capacity = citizens.length + open.length * housingPlan.units;
  const approval = Math.round(city.citizens.reduce((v, b) => v + satisfaction(city, b), 0) / city.citizens.length);
  return { capacity, approval };
}

export function housingError(city, id) {
  if (city.housing?.[id]) return 'Already funded';
  if (city.credits < housingPlan.cost + 100) return 'Keep 100 cr in reserve';
  if (city.stock.parts < housingPlan.parts || city.stock.supplies < housingPlan.supplies) return 'Need materials';
}
