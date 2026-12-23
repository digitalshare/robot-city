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
  if (!player) return 'Enter 3D city';
  if (bot.greeted === dayOf(city)) return 'Greeted today';
  if (bot.bonus) return 'Extra work queued';
  const { x, z } = location(bot.bearing);
  if (Math.hypot(x - player.x, z - player.z) > greetingRange) return 'Move closer';
}
