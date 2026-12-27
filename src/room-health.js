export const hospital = { id: 'hospital', pos: [30, -70] };
export const visits = [
  { id: 'checkup', name: 'Checkup', kits: 1, seconds: 10, boost: 15 },
  { id: 'treatment', name: 'Treatment', kits: 3, seconds: 20, boost: 50 },
];
export const visitFor = key => visits.find(v => v.id === key);
export const health = bot => bot.health ?? 90;
export const sick = bot => health(bot) < 50;
export const averageHealth = city => Math.round(city.citizens.reduce((sum, bot) => sum + health(bot), 0) / city.citizens.length);
export const protectedFor = (city, bot) => Math.max(0, (bot.protectedUntil ?? 0) - city.elapsed);
export const beds = city => 2 + (city.healthcare?.ward ? 2 : 0) + Number(!!city.sites?.clinic?.engineer);
export const reserved = city => Number(city.incident?.site === 'sports');
export const occupied = city => city.citizens.filter(bot => bot.visit).length;
export const physician = city => city.citizens.find(bot => bot.career === 'physician' && bot.onDuty && !bot.visit && !sick(bot));

export function healthChange(city) {
  const air = city.environment?.pollution ?? 0;
  const exposure = air >= 75 ? 14 : air >= 50 ? 8 : 0;
  return exposure || city.incident ? -exposure - (city.incident ? 6 : 0) : 2;
}

export function wardError(city) {
  if (city.healthcare?.ward) return 'Expanded';
  if (city.credits < 190) return 'Keep 100 cr in reserve';
  if (city.stock.parts < 4) return 'Need 4 machine parts';
}

export function visitError(city, bot, visit) {
  if (bot.visit) return 'Already booked';
  if (bot.commute?.line) return 'Finish bus trip first';
  if (visit.id === 'checkup' && protectedFor(city, bot)) return 'Already protected';
  if (visit.id === 'treatment' && health(bot) >= 100) return 'Full health';
  if (occupied(city) + reserved(city) >= beds(city)) return 'No free beds';
  if (city.stock.medicine < visit.kits) return 'Need medical kits';
}
