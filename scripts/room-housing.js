import { sick } from '../src/room-health.js';
import { apartments, arrivalPeriod, citizens, housingError, housingPlan, minimumApproval,
  newcomers, population, profileOf } from '../src/room-citizens.js';
import { goods, record } from '../src/town/economy.js';

export function buildHousing(city, id) {
  const lot = apartments.find(a => a.id === id);
  if (!lot) return 'Unknown apartment block.';
  const error = housingError(city, id);
  if (error) return error;
  city.housing ??= {};
  city.housing[id] = { due: city.elapsed + housingPlan.duration, open: false };
  city.stock.supplies -= housingPlan.supplies;
  city.stock.parts -= housingPlan.parts;
  record('Funded ' + lot.name, -housingPlan.cost, city);
}

export function assign(city, name, key) {
  const bot = city.citizens.find(b => b.name === name && b.home);
  const job = citizens.find(c => c.key === key);
  if (!bot || bot.visit || sick(bot) || bot.career || bot.study || !job || bot.job === key) return 'Invalid job change.';
  bot.job = key;
  bot.activity = 'Assigned to ' + job.workplace;
  record(name + ' assigned to ' + job.workplace, 0, city);
}

// Prefer the least staffed workplace, then the least stocked product.
function vacancy(city) {
  const workers = city.citizens.filter(b => !b.career && !b.study).map(b => profileOf(b).key);
  const rank = key => workers.filter(k => k === key).length * 2 + city.stock[key] / goods[key].capacity;
  return [...citizens].sort((a, b) => rank(a.key) - rank(b.key))[0];
}

export function tickHousing(city) {
  if (!city.housing) return false;
  let changed = false;
  for (const lot of apartments) {
    const block = city.housing[lot.id];
    if (block && !block.open && city.elapsed >= block.due) {
      block.open = true;
      record(lot.name + ' opened', 0, city);
      changed = true;
    }
  }
  if (city.elapsed % arrivalPeriod) return changed;
  const { capacity, approval } = population(city);
  if (city.citizens.length >= capacity || approval < minimumApproval) return changed;
  const lot = apartments.find(a => city.housing[a.id]?.open &&
    city.citizens.filter(b => b.home === a.id).length < housingPlan.units);
  const newcomer = newcomers[city.citizens.length - citizens.length];
  const job = vacancy(city);
  city.citizens.push({ name: newcomer.name, home: lot.id, job: job.key,
    bearing: Math.sign(lot.pos[0]) * 16, activity: 'Moving in', produced: 0, bonus: false });
  record(newcomer.name + ' moved into ' + lot.name + ' · ' + job.job, 0, city);
  return true;
}
