import { health, healthChange, physician, protectedFor, sick, visitError, visitFor, wardError } from '../src/room-health.js';
import { record } from '../src/town/economy.js';

export function healthOrder(city, action) {
  if (action.key === 'ward') {
    const error = wardError(city);
    if (error) return error;
    city.healthcare ??= {};
    city.healthcare.ward = true;
    city.stock.parts -= 4;
    record('Opened two hospital beds', -90, city);
    return;
  }
  const visit = visitFor(action.key);
  const bot = city.citizens.find(b => b.name === action.target);
  if (!visit || !bot) return 'Unknown visit or resident.';
  const error = visitError(city, bot, visit);
  if (error) return error;
  city.stock.medicine -= visit.kits;
  delete bot.commute;
  if (bot.career) bot.onDuty = false;
  bot.visit = { key: visit.id, remaining: visit.seconds };
  bot.activity = 'Heading to hospital';
  record(bot.name + ' booked ' + visit.name, 0, city);
}

// Sample health before the shift so all patients receive the same staffing rate.
export function updateHealth(city) {
  if (city.elapsed % 30 === 0) {
    const change = healthChange(city);
    for (const bot of city.citizens) {
      if (change < 0 && (bot.visit || protectedFor(city, bot))) continue;
      bot.health = Math.max(0, Math.min(100, health(bot) + change));
    }
  }
  return !city.incident && city.power >= 10.5 && physician(city) ? 2 : 1;
}

export function tickPatient(city, bot, rate) {
  if (!bot.visit && !sick(bot)) return false;
  if (bot.career) bot.onDuty = false;
  if (!bot.visit) {
    // Leave the bus at the last served station, as on a suspended commute.
    delete bot.commute;
    bot.activity = 'Sick leave';
    return true;
  }
  const delta = ((157 - bot.bearing + 540) % 360) - 180;
  if (Math.abs(delta) > 4) {
    bot.activity = 'Heading to hospital';
    bot.bearing = (bot.bearing + Math.sign(delta) * 4 + 360) % 360;
    return true;
  }
  bot.bearing = 157;
  const visit = visitFor(bot.visit.key);
  bot.activity = city.power < 10.5 ? 'Hospital · Waiting for power' : 'Hospital · ' + visit.name;
  if (city.power < 10.5) return true;
  bot.visit.remaining -= rate;
  if (bot.visit.remaining <= 0) {
    bot.health = Math.min(100, health(bot) + visit.boost);
    if (visit.id === 'checkup') bot.protectedUntil = city.elapsed + 120;
    delete bot.visit;
    bot.activity = 'Discharged';
    city.healthcare ??= {};
    city.healthcare.completed = (city.healthcare.completed ?? 0) + 1;
    record(bot.name + ' completed ' + visit.name, 0, city);
  }
  return true;
}
